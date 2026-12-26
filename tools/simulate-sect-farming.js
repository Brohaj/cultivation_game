// За одинаковой добычей и за следующим прорывом герой может идти разными дорогами.
// Сценарии изолируют походы от жалованья, поручений, случайных событий и дохода сект.
const { createContext } = require('../tests/test-support');

const ORDER = 'crimson_flame', LAKE = 'moon_lake';
const CAVE = 'beast_cave', RUINS = 'forgotten_ruins', AUCTION = 'heavenly_auction';
const routes = [
    { name: 'Орден · дома', school: ORDER },
    { name: 'Орден · Пещера', school: ORDER, location: CAVE },
    { name: 'Орден · Охота', school: ORDER, location: CAVE, hunt: true },
    { name: 'Охота → Озеро', school: ORDER, location: CAVE, hunt: true, change: true },
    { name: 'Орден · Руины', school: ORDER, location: RUINS },
    { name: 'Орден · Аукцион', school: ORDER, location: AUCTION },
    { name: 'Озеро · дома', school: LAKE },
    { name: 'Озеро · Пещера', school: LAKE, location: CAVE },
    { name: 'Озеро · Руины', school: LAKE, location: RUINS },
    { name: 'Озеро · Аукцион', school: LAKE, location: AUCTION },
];

function randomStream(seed) {
    // Mulberry32. Первый бросок прорыва тоже должен перемешивать соседние seed.
    let n = seed >>> 0;
    return () => {
        n = (n + 0x6d2b79f5) >>> 0;
        let t = Math.imul(n ^ (n >>> 15), n | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createLab() {
    const ctx = createContext();
    ctx.run(`
        saveGame = renderSects = renderExpeditions = renderAdventures = renderArtifacts = () => {};
        game._rollExpeditionRumor = () => {};
    `);
    const game = ctx.run('game'), math = ctx.run('Math');
    const ticksPerYear = ctx.run('TICK_RATE * 5');

    function prepare(route, seed, depth) {
        math.random = randomStream(seed);
        game.reset();
        game.selectSpiritualRoot('common');
        game.stop();
        Object.assign(game, { years: 50, birthYear: 0, realmIndex: 3, subLevel: 1,
            strength: depth ? 150 : 45, spirit: 16, luck: 8, stones: 3000, totalBreakthroughs: 12 });
        game.prestige.lastBody = 'peasant';
        game.prestige.lifetimeBreakthroughs = 12;
        game.flags.wonCombat = true;
        game.milestones.push('win_combat', 'ten_breakthroughs');
        game.learnTechnique('basic_breathing');
        if (!game.joinSect(route.school)) throw Error('Вступление недоступно — ' + route.name);
        if (route.location) game.ascendedLocations[route.location] = depth;
        math.random = randomStream(seed);
    }

    // Держим лучший предмет для каждого слота. Сравниваем относительные прибавки
    // к наблюдаемым параметрам героя, без отдельной премии за цвет предмета.
    function equipUseful() {
        const stats = () => [game.getMeditationQiPerSec(), game.maxAge(), game.getCombatPower(),
            game.getBreakthroughChance(false), game.getDaoSpeedMultiplier(), game.getTotalLuck()];
        let worn = 0;
        for (const slot of Object.keys(game.equippedArtifacts)) {
            const base = stats();
            let best, gain = 0;
            for (const art of game.artifacts.filter(a => a.slot === slot)) {
                game.equipArtifact(art.id);
                const score = stats().reduce((s, v, i) => s + (v - base[i]) / (base[i] || 1), 0);
                if (score > gain) { gain = score; best = art; }
            }
            if (best) { game.equipArtifact(best.id); worn++; }
            else if (game.equippedArtifacts[slot]) game.unequipArtifact(slot);
        }
        return worn;
    }

    function advanceYear(train) {
        if (train) for (let t = 0; t < ticksPerYear; t++) game.tick();
        game.years++;
        game.tickExpedition();
    }

    function run(route, seed, { depth = 0, progress = false, firstDepth = false, hunts = 0 } = {}) {
        prepare(route, seed, depth);
        const start = game.years, stones = game.stones;
        const trips = firstDepth ? game.getLocationAscensionRequirement(route.location, 1)
            : route.location ? (progress ? 1 : 10) : 0;
        const alive = () => game.characterAge() < game.maxAge() && !game.gameOver && !game.pendingRebirth;
        for (let t = 0; t < trips; t++) {
            const hunt = firstDepth ? t < hunts : route.hunt;
            if (!game.startExpedition(route.location, hunt ? 'hunt' : 'regular')) {
                throw Error('Недоступная дорога — ' + route.name);
            }
            game.currentActivity = game.getSectPracticeActivity();
            while (game.expedition && alive()) advanceYear(progress);
            if (!alive()) throw Error('Не хватило лет на дорогу — ' + route.name);
        }
        if (trips && game.expeditionCompletions[route.location] !== trips) {
            throw Error('Мощи не хватает для безопасного сравнения — ' + route.name);
        }
        const items = game.artifacts.length;
        const rare = game.artifacts.filter(a => a.tier === 'rare').length;
        if (route.change && !(game.leaveSect() && game.joinSect(LAKE))) throw Error('Смена секты недоступна');
        const worn = equipUseful();
        const room = game.getDaoProgressRoom();
        game.disassembleArtifacts('rare');
        const result = { years: game.years - start, items, rare, worn, stones: game.stones - stones,
            dust: game.artifactDust, essence: game.daoEssence, dao: room - game.getDaoProgressRoom() };
        if (!progress) return result;

        // Один и тот же поток бросков для попыток прорыва, независимо от количества рулеток добычи.
        math.random = randomStream(seed + 100000);
        result.ready = result.success = null;
        while (alive()) {
            if (game.canBreakthrough() && game.daoLevel >= game.getRequiredDaoLevel()) {
                result.ready ??= game.years - start;
                const { result: status } = game.breakthrough();
                if (status === 'blocked' || status === 'none') throw Error('Ошибка условий прорыва');
                if (status === 'great' || status === 'success') {
                    result.success = game.years - start;
                    break;
                }
            }
            game.currentActivity = game.daoLevel < game.getRequiredDaoLevel()
                ? game.getSectPracticeActivity() : 'meditation';
            advanceYear(true);
        }
        return result;
    }
    return run;
}

function report(samples = 64, attempts = 64) {
    const run = createLab();
    const mean = values => values.length ? Number((values.reduce((a,b) => a+b, 0) / values.length).toFixed(2)) : null;
    const series = (route, count, opts) => Array.from({length: count}, (_, i) => run(route, i+1, opts));
    console.log('До порога побед для первой глубины. Без затрат на само углубление.');
    const cave = routes.filter(r => r.location === CAVE && !r.hunt);
    console.table(cave.flatMap(route => (route.school === ORDER ? [0, 3, 9] : [0]).map(hunts => {
        const rows = series(route, samples, {firstDepth: true, hunts});
        return {route: route.name, hunts, years: rows[0].years,
            items: mean(rows.map(s => s.items)), worn: mean(rows.map(s => s.worn))};
    })));
    for (const depth of [0, 1]) {
        console.log('10 походов, глубина ' + depth + ', серий — ' + samples + '. Средние значения. Дао только от разбора.');
        console.table(routes.filter(r => r.location).map(route => {
            const rows = series(route, samples, {depth});
            return { route: route.name, ...Object.fromEntries(Object.keys(rows[0]).map(k => [k, mean(rows.map(s => s[k]))])) };
        }));
    }
    console.log('Годы от 3.1 до первой попытки и успешного прорыва. Один поход на глубине 0 или практика дома.');
    console.table(routes.map(route => {
        const rows = series(route, attempts, {progress: true});
        const times = k => rows.map(s => s[k]).filter(Number.isFinite);
        return { route: route.name, ready: mean(times('ready')), success: mean(times('success')),
            survived: times('success').length + '/' + attempts };
    }));
}

if (require.main === module) report();
module.exports = { createLab, routes };
