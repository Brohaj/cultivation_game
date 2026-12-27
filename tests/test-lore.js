// Находки проверяем через настоящее завершение походов и приключений.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

const forest = 'spirit_forest';
const cave = 'beast_cave';

function player(saved) {
    const ctx = createContext(saved);
    if (saved) ctx.run('applyLoadedState(loadGame())');
    else ctx.run(`Object.assign(game, { years: 100, birthYear: 0, realmIndex: 7,
        strength: 100, spirit: 100, stones: 20000, artifactDust: 3000, daoEssence: 3000 })`);
    ctx.run(`Math.random = () => .5;
        const log = [];
        addLog = (text, type) => log.push({ text, type });`);
    return { g: ctx.run('game'), log: ctx.run('log'), ctx };
}

function travel(g, id, times = 1, mode = 'regular') {
    for (let i = 0; i < times; i++) {
        assert.ok(g.startExpedition(id, mode), id);
        g.years += g.getAdjustedExpeditionDuration();
        g.tickExpedition();
        assert.equal(g.expedition, null);
    }
}

function trial(g, id, first, last, pending = false) {
    g.syncEarnedDepths();
    assert.ok(g.acceptAdventure(id), id);
    for (const index of [first, last]) {
        assert.ok(g.chooseAdventureOption(0, index), id);
        const a = g.activeAdventures[0];
        if (a && !a.awaitingChoice) {
            if (pending && a.currentStep === 1) return;
            g.years += a.stepDuration;
            g.tickAdventures();
        }
    }
    assert.ok(g.completedAdventures.includes(id), id);
}

test('Лес выдаёт одну запись за возвращение, наблюдения только на каждом третьем свободном', () => {
    const { g, log } = player();
    const history = [];
    for (let i = 1; i <= 16; i++) {
        const before = log.length;
        travel(g, forest);
        for (const { type } of log.slice(before)) {
            if (type?.startsWith('lore-')) history.push([i, type.replace(/^lore-(forest-)?/, '')]);
        }
    }
    assert.deepEqual(history, [
        [1,'leaf'], [3,'hat'], [5,'hat_work'], [6,'observation'], [7,'thread'],
        [8,'hat_fit'], [11,'hat_legacy'], [12,'branch'], [13,'observation'], [16,'jade']
    ]);
    const state = g.prestige.lore.forest;
    assert.equal(state.visits, 16);
    assert.equal(state.free, 8);
    assert.equal(state.found.hat.year, 130);
    assert.equal(state.additions.hat_fit.year, 180);
    assert.equal(Object.keys(state.found).length, 5);
});

test('Лунное Озеро сначала получает табличку, за срезом можно вернуться после ухода', () => {
    const { g } = player();
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect('moon_lake'));
    travel(g, forest, 12);
    const { found } = g.prestige.lore.forest;
    assert.ok(found.jade && !found.branch);
    assert.ok(g.leaveSect());
    travel(g, forest, 4);
    assert.ok(found.branch && found.branch.year > found.jade.year);
});

test('А-Лань помнит календарь мира. Перерождение не повторяет детство и не подменяет пропущенные встречи', () => {
    const { g, ctx } = player();
    travel(g, forest, 3);
    ctx.run('saveGame()');
    for (const [gap, expected] of [[14], [15,'hat_work'], [49,'hat_work'], [50,'hat_fit'],
        [71,'hat_fit'], [72,'hat_legacy'], [150,'hat_legacy']]) {
        const current = player(ctx.saved()).g;
        const state = current.prestige.lore.forest;
        current.years = state.found.hat.year + gap - 10;
        travel(current, forest);
        assert.deepEqual(Object.keys(state.additions), expected ? [expected] : []);
    }
    g.prestige.totalRebirths++;
    g.years += 50;
    travel(g, forest, 3);
    assert.deepEqual(Object.keys(g.prestige.lore.forest.additions), ['hat_legacy']);
    assert.equal(g.prestige.lore.forest.found.hat.life, 1);
});

test('Возвращение к колодцу в 336-м году датирует находку записки, встреча со старой А-Лань пропущена', () => {
    const { g, log, ctx } = player();
    g.prestige.totalRebirths = 1;
    for (const year of [186, 196, 206, 234, 336]) {
        g.years = year - 10;
        travel(g, forest);
    }
    const { found, additions } = g.prestige.lore.forest;
    assert.equal(found.hat.year, 206);
    assert.equal(additions.hat_work.year, 234);
    assert.equal(additions.hat_fit, undefined);
    assert.equal(additions.hat_legacy.year, 336);
    assert.equal(additions.hat_legacy.life, 2);
    assert.match(log.find(m => m.type === 'lore-forest-hat_legacy').text, /другая смотрительница.*А-Лань похоронили/);
    assert.match(ctx.run('FOREST_LORE.additions.hat_legacy.entry'), /выцветшая записка.*Вёдра починить/);
});

test('Семь находок Леса доступны после медитации и после прямого повышения. У путника своё семя', () => {
    for (const direct of [false, true]) {
        const { g } = player();
        travel(g, forest, 10);
        if (direct) assert.ok(g.ascendLocation(forest));
        else trial(g, 'ascend_spirit_forest', 0, 0);
        const state = g.prestige.lore.forest;
        assert.equal(state.visits, 10);
        assert.equal(state.found.seed, undefined);
        travel(g, forest, 10);
        assert.ok(state.found.seed && !state.found.tablet);
        assert.equal(g.canPlantSpringSeed(), false);
        trial(g, 'ascend2_spirit_forest', 1, 0);
        travel(g, forest);
        assert.equal(Object.keys(state.found).length, 7);
        assert.ok(state.found.tablet && !state.additions.home && !state.additions.seed_held);
    }
});

test('После 24 лет ожидания Семени записи ещё нет. Посадка и первая ива сохраняют свои даты и письмо', () => {
    const initial = player();
    travel(initial.g, forest, 10);
    trial(initial.g, 'ascend_spirit_forest', 0, 1, true);
    initial.g.years += 24;
    initial.g.tickAdventures();
    assert.equal(initial.g.prestige.lore.forest.additions.seed_held, undefined);
    initial.ctx.run('saveGame(); _validateImportedSave(loadGame())');
    const { g, log } = player(initial.ctx.saved());
    g.years++;
    g.tickAdventures();
    const { additions } = g.prestige.lore.forest;
    assert.equal(additions.seed_held.year, g.years);
    assert.equal(log.filter(row => row.text.includes('Между двумя ударами')).length, 1);
    assert.match(log.find(row => row.type === 'lore-forest-seed_held').text, /30% кармы/);
    const karma = g.calculateKarma();
    assert.ok(g.plantSpringSeed() && !g.plantSpringSeed());
    assert.equal(g.calculateKarma(), karma);
    assert.equal(additions.entrusted.knewLan, true);
    assert.equal(log.filter(row => row.type === 'lore-forest-entrusted').length, 1);
    assert.ok(g.rebirth('peasant'));
    g.stones += 1000;
    g.flags.betrayedSect = true;
    travel(g, forest);
    const first = g.prestige.lore.forest;
    const interval = g.prestige.spring.interval;
    const home = first.additions.home;
    assert.equal(home.life, 2);
    assert.equal(first.found.tablet, undefined);
    assert.equal(first.additions.hat_legacy, undefined);
    assert.equal(g.getSpringLevel(true), 0);
    assert.ok(g.rebirth('peasant'));
    g.stones += 1000;
    travel(g, forest);
    assert.equal(g.getSpringLevel(true), 1);
    assert.equal(g.prestige.lore.forest.additions.home.year, home.year);
    assert.equal(g.prestige.lore.forest.additions.home.life, 2);
    const willows = log.filter(row => row.type === 'lore-forest-home');
    assert.equal(willows.length, 1);
    assert.ok(willows[0].text.includes('Число колец — ' + (interval.birth - interval.end)));
});

test('Семя Сада не открывает запись, а встреча с А-Лань после посадки не даёт письмо задним числом', () => {
    const { g } = player();
    g.flags.dao_tree_seed = true;
    assert.equal(g.canPlantSpringSeed(), false);
    g.expeditionCompletions[forest] = 10;
    trial(g, 'ascend_spirit_forest', 0, 1);
    assert.ok(g.plantSpringSeed());
    travel(g, forest, 3);
    const state = g.prestige.lore.forest;
    assert.ok(state.found.hat && !state.found.seed);
    assert.equal(state.additions.entrusted.knewLan, false);
    assert.ok(g.rebirth('peasant') && g.rebirth('peasant'));
    g.stones += 100;
    travel(g, forest);
    assert.equal(g.prestige.lore.forest.additions.home.life, 3);
});

test('В Пещере верхние находки остаются при быстром углублении. Нож связывает семь предметов', () => {
    const { g } = player();
    g.ascendedLocations[cave] = 2;
    const { found } = g.prestige.lore.cave;
    travel(g, cave, 7);
    assert.deepEqual(Object.keys(found), ['tally','whistle','map']);
    travel(g, cave, 5);
    assert.deepEqual(Object.keys(found), ['tally','whistle','map','bracer','arrow','lamp']);
    travel(g, cave);
    assert.ok(found.knife);
    assert.equal(g.prestige.lore.cave.visits, 13);
});

test('Охота использует оплаченную глубину и уже известную стрелу, даже после ухода из Ордена', () => {
    const { g } = player();
    g.milestones.push('win_combat');
    assert.ok(g.joinSect('crimson_flame'));
    travel(g, cave, 7);
    g.ascendedLocations[cave] = 1;
    travel(g, cave, 1, 'hunt');
    const { found, additions } = g.prestige.lore.cave;
    assert.ok(found.arrow && !found.bracer && !additions.pursuit);
    travel(g, cave);
    assert.ok(!found.bracer && !additions.pursuit);
    assert.ok(g.startExpedition(cave, 'hunt'));
    assert.ok(g.leaveSect());
    g.ascendedLocations[cave] = 0;
    g.years += g.getAdjustedExpeditionDuration();
    g.tickExpedition();
    assert.ok(additions.pursuit && !found.bracer);
    travel(g, cave);
    assert.equal(found.bracer, undefined);
    g.ascendedLocations[cave] = 1;
    travel(g, cave);
    assert.ok(found.bracer);
});

test('Пять улик испытаний требуют предмет и правильный исход завершённого приключения', () => {
    const early = player().g;
    early.expeditionCompletions[cave] = 20;
    trial(early, 'ascend_beast_cave', 1, 0);
    trial(early, 'ascend2_beast_cave', 1, 0);
    travel(early, cave, 13);
    assert.deepEqual(Object.keys(early.prestige.lore.cave.additions), []);

    const { g, ctx } = player();
    travel(g, cave, 10);
    trial(g, 'ascend_beast_cave', 1, 0);
    assert.ok(g.prestige.lore.cave.additions.offering);
    travel(g, cave, 10);
    assert.equal(g.prestige.lore.cave.found.knife, undefined);
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    for (const [choice, success, key] of [[0,true,'hunted'], [0,false,'scar'], [1,true,'listening'], [1,false,'paths']]) {
        const current = player(ctx.saved()).g;
        if (!success) {
            current.spirit = 1;
            current.getCombatPower = () => 1;
        }
        trial(current, 'ascend2_beast_cave', choice, 0);
        assert.deepEqual(Object.keys(current.prestige.lore.cave.additions), ['offering',key]);
    }
});

test('Провал, отмена и чужая локация не дают находок. Чтение условий не сдвигает генератор добычи', () => {
    const { g, ctx } = player();
    assert.ok(g.startExpedition(cave));
    g._failExpedition();
    assert.ok(g.startExpedition(forest));
    g._endExpedition();
    travel(g, 'forgotten_ruins');
    assert.equal(g.prestige.lore.cave.visits, 0);
    assert.equal(g.prestige.lore.forest.visits, 0);
    ctx.run("Math.random = () => { throw Error('Лишний бросок') }");
    for (let i = 0; i < 250; i++) g.recordExpeditionLore(forest, 2, 'regular');
    const before = g.prestige.lore.forest.free;
    g.recordExpeditionLore(forest, 2, 'regular');
    assert.equal(g.prestige.lore.forest.free, before);
});

test('Автоповтор Воина записывает каждое возвращение своим годом и продолжает путь', () => {
    const { g, log } = player();
    g.prestige.lastBody = 'wandering_warrior';
    g.prestige.bodyAscensions.wandering_warrior = 3;
    assert.ok(g.startExpedition(forest));
    for (let i = 0; i < 80; i++) g.passYear();
    const state = g.prestige.lore.forest;
    assert.equal(state.visits, 8);
    assert.equal(state.found.leaf.year, 110);
    assert.equal(state.found.hat.year, 130);
    assert.equal(state.additions.hat_work.year, 150);
    assert.equal(state.additions.hat_fit.year, 180);
    assert.equal(g.expedition.startYear, 180);
    assert.equal(log.filter(row => row.type === 'lore-forest-hat').length, 1);
});

test('Западная тропа в Пещере упоминается лишь после лесного дозора, а следы охотников требуют режима охоты', () => {
    const { g } = player();
    g.milestones.push('win_combat');
    assert.ok(g.joinSect('crimson_flame'));
    travel(g, cave, 9);
    const { seen } = g.prestige.lore.cave;
    assert.ok(seen.ember && !seen.west && !seen.tracks);
    travel(g, forest, 6);
    assert.ok(g.prestige.lore.forest.seen.crimson_watch);
    travel(g, cave, 3);
    assert.ok(seen.west && !seen.tracks);
    travel(g, cave, 3, 'hunt');
    assert.ok(seen.tracks && !seen.whisper);
});

test('Наблюдения проверяют и знание техники, и действующую формацию в год возвращения', () => {
    const { g } = player();
    g.selectedFormations.push('bodyPagoda');
    g.formations.bodyPagoda = 1;
    travel(g, cave, 5);
    const { seen } = g.prestige.lore.cave;
    assert.ok(seen.peace_gate && !seen.hands);
    assert.ok(g.learnTechnique('stone_meditation'));
    g.formations.bodyPagoda = 0;
    travel(g, cave, 4);
    assert.equal(seen.hands, undefined);
    g.formations.bodyPagoda = 1;
    g.selectedFormations = [];
    travel(g, cave, 3);
    assert.equal(seen.hands, undefined);
    g.selectedFormations.push('bodyPagoda');
    travel(g, cave, 3);
    assert.equal(seen.hands.year, g.years);
});
