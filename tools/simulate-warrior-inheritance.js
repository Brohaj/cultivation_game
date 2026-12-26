// Одинаковый запас лет в Ордене. В следующей жизни оба героя становятся
// Алхимиками в Озере. Отдельно считаем вещи, материалы и прогресс нового пути.
const assert = require('node:assert/strict');
const { createContext } = require('../tests/test-support');

const WARRIOR = 'wandering_warrior', ALCHEMIST = 'alchemist_heir';
const routes = [
    { location: 'beast_cave', mode: 'hunt', realm: 5, budget: 160 },
    { location: 'immortal_palace', mode: 'regular', realm: 7, budget: 240 },
];

// У каждой пары свой поток на каждый выезд. Два эффекта небесной вещи
// меняют число бросков при генерации, но не броски следующего похода.
function stream(seed) {
    let value = seed;
    return () => {
        value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
        return value / 4294967296;
    };
}

function createLab({previousQuality = false} = {}) {
    const ctx = createContext();
    ctx.run('saveGame = renderSects = renderTechniques = renderDisciples = () => {}');
    // В отдельной копии убираем только выбор лучшего качества. Кольцо,
    // скорость походов, цены звёзд и прочие параметры остаются прежними.
    if (previousQuality) ctx.run(`
        for (const step of BODY_ASCENSIONS.wandering_warrior) delete step.perkUpgrade.artifactQualityRolls;
    `);
    const g = ctx.run('game'), math = ctx.run('Math');
    const locations = ctx.run('LOCATIONS');
    const tiers = ctx.run('ARTIFACT_TIER_ORDER');

    function prepare(route, body, stars) {
        g.reset();
        Object.assign(g.prestige, {
            lastBody: body, karma: 1500, totalRebirths: 8, qualifiedRebirths: 8,
            bodyLives: { [WARRIOR]: 3, [ALCHEMIST]: 3 },
            permanentMilestones: ['realm_3', 'ten_breakthroughs', 'win_combat'],
        });
        Object.assign(g, {
            realmIndex: route.realm, years: 6100, birthYear: 5850, totalBreakthroughs: 20,
            strength: 700, spirit: 60, luck: 24, stones: 11000, _autoExpeditionEnabled: false,
        });
        g.flags.wonCombat = true;
        g.checkMilestones();
        for (const [upgrade, levels] of [['pathMemory', 3], ['artifactMemory', 2], ['memory', 10]]) {
            for (let i = 0; i < levels; i++) assert.ok(g.buyKarmaUpgrade(upgrade));
        }
        const karma = g.prestige.karma;
        for (let i = 0; i < stars; i++) assert.ok(g.ascendBody(body));
        assert.ok(g.selectSpiritualRoot('common'));
        assert.ok(g.joinSect('crimson_flame'));
        g.ascendedLocations[route.location] = 1;
        return karma - g.prestige.karma;
    }

    // В каждом слоте сначала ценим прибавку лет, затем ци в секунду.
    // При равенстве оставляем более дорогую в разборе вещь. Первая жизнь
    // заполняет Память Артефактов даже запасными вещами ради Дао в Озере.
    function equip(limit, keepSpares = false) {
        for (const slot of Object.keys(g.equippedArtifacts)) g.unequipArtifact(slot);
        const age = g.maxAge(), qi = g.getMeditationQiPerSec();
        const choices = g.artifacts.map(art => {
            assert.ok(g.equipArtifact(art.id));
            const life = g.maxAge() - age, speed = g.getMeditationQiPerSec() - qi;
            g.unequipArtifact(art.slot);
            return { art, life, speed };
        });
        choices.sort((a,b) => b.life - a.life || b.speed - a.speed ||
            tiers.indexOf(b.art.tier) - tiers.indexOf(a.art.tier));
        let worn = 0;
        for (const { art, life, speed } of choices) {
            if (worn >= limit || g.equippedArtifacts[art.slot]) continue;
            if (!keepSpares && !life && !speed) continue;
            assert.ok(g.equipArtifact(art.id));
            worn++;
        }
        return { worn, lifeYears: g.maxAge() - age, qiPercent: 100 * (g.getMeditationQiPerSec() / qi - 1) };
    }

    return function run(route, body, stars, seed) {
        const offsets = stream(Math.imul(seed, 0x9e3779b1));
        math.random = stream(seed);
        const karma = prepare(route, body, stars);
        const loc = locations.find(l => l.id === route.location);
        assert.equal(g.getExpeditionFailChance(loc), 0);
        const reward = g.getExpeditionArtifactReward(loc, route.mode);
        const end = g.years + route.budget;
        const duration = g.getExpeditionDuration(loc, route.mode);
        assert.ok(duration > 0 && g.characterAge() + route.budget < g.maxAge());
        let trips = 0;
        while (g.years + duration <= end) {
            math.random = stream(Math.floor(offsets() * 4294967296));
            assert.ok(g.startExpedition(loc.id, route.mode));
            for (let year = 0; year < duration; year++) {
                g.years++;
                g.tickExpedition();
            }
            assert.equal(g.expedition, null);
            trips++;
        }
        assert.equal(g.expeditionCompletions[loc.id], trips);
        const top = g.artifacts.filter(a => a.tier === reward.maxTier).length;
        const farm = { karma, trips, unusedYears: end - g.years, items: g.artifacts.length,
            topChance: 100 * reward.topTierChance, top,
            directDust: g.artifactDust, directEssence: g.daoEssence };
        // Остаток лет не превращаем в неполный поход или дополнительные награды.
        g.years = end;
        equip(g.prestige.karmaUpgrades.artifactMemory, true);
        if (body === ALCHEMIST) g.disassembleArtifacts('legendary');
        math.random = stream(seed + 100000);
        assert.ok(g.rebirth(ALCHEMIST, false));
        assert.ok(g.selectSpiritualRoot('common'));
        g.learnStartingTechnique();
        assert.ok(g.joinSect('moon_lake'));
        const inherited = { carried: g.artifacts.length, carriedEssence: g.daoEssence };
        // Память и кольцо могут выбрать одни и те же вещи. Один ID учитываем один раз.
        assert.equal(new Set(g.artifacts.map(a => a.id)).size, inherited.carried);
        for (const slot of Object.keys(g.equippedArtifacts)) g.unequipArtifact(slot);
        const allDao = g.getBulkDisassemblePreview('legendary').dao;
        const gear = equip(Object.keys(g.equippedArtifacts).length);
        const room = g.getDaoProgressRoom();
        g.disassembleArtifacts('legendary');
        return { ...farm, ...inherited, ...gear, dao: room - g.getDaoProgressRoom(), allDao,
            firstLevelPct: g.daoLevel >= 1 ? 100 : 0,
            dust: g.artifactDust, essence: g.daoEssence };
    };
}

function compare(samples = 64) {
    const run = createLab();
    const control = createLab({previousQuality: true});
    for (const route of routes) {
        const table = [];
        for (let stars = 0; stars <= 3; stars++) {
            const variants = [[ALCHEMIST, run, 'Алхимик'], [WARRIOR, run, 'Воин']];
            if (stars === 1) variants.push([WARRIOR, control, 'Прежний Воин']);
            for (const [body, scenario, label] of variants) {
                const rows = Array.from({ length: samples }, (_, i) => scenario(route, body, stars, i + 1));
                const mean = key => Number((rows.reduce((s, row) => s + row[key], 0) / samples).toFixed(2));
                table.push({ body: label + ' ★' + stars,
                    ...Object.fromEntries(Object.keys(rows[0]).map(k => [k, mean(k)])) });
            }
        }
        console.log(route.location, '· глубина 1 · лет в запасе', route.budget, '· серий', samples);
        console.log('Добыча в Ордене. Шанс высшего качества для одного предмета задан формулой игры.');
        console.table(table.map(row => ({
            Тело: row.body, Карма: row.karma, Походы: row.trips, ОстатокЛет: row.unusedYears,
            Предметы: row.items, 'Шанс, %': row.topChance, Высшие: row.top,
            Пыль: row.directDust, Эссенция: row.directEssence,
        })));
        console.log('Следующая жизнь Алхимика в Озере. Материалы включают разбор ненадетых вещей.');
        console.table(table.map(row => ({
            Тело: row.body, Перенесено: row.carried, Надето: row.worn, 'Ци, +%': row.qiPercent,
            'Лет, +': row.lifeYears, Дао: row.dao, 'Ур. 1, %': row.firstLevelPct, 'Дао за всё': row.allDao,
            Пыль: row.dust, Эссенция: row.essence,
        })));
    }
}

if (require.main === module) compare();
module.exports = { createLab, routes, WARRIOR, ALCHEMIST };
