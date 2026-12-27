const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    loaded.run('applyLoadedState(loadGame())');
    return loaded;
}

function hermit(stars, roll = 0) {
    const ctx = createContext();
    ctx.run(`game.realmIndex = 7;
        game.prestige.qualifiedRebirths = game.prestige.totalRebirths = 4;
        game.prestige.permanentMilestones = ['five_techniques', 'realm_7'];
        game.prestige.bodyAscensions.dao_hermit = ${stars};
        Math.random = () => ${roll};`);
    return ctx;
}

test('Отшельник ★2 и ★3 получает свиток обещанного ранга даже на низкой ступени', () => {
    for (const [stars, tier] of [[2, 'rare'], [3, 'epic']]) {
        for (const roll of [0, 0.999]) {
            const ctx = hermit(stars, roll);
            assert.equal(ctx.run('game.rebirth("dao_hermit", false)'), true);
            ctx.run('game.learnStartingTechnique()');
            assert.equal(ctx.run('game.hasTechnique("body_dao_insight") && game.hasTechnique("basic_breathing")'), true);
            assert.equal(ctx.run('game.techniques.length'), 3);
            const bonus = ctx.run(`TECHNIQUES.find(t => game.hasTechnique(t.id) && t.source === 'event')`);
            assert.equal(bonus.tier, tier);
            assert.ok(bonus.requirement.realm > ctx.run('game.realmIndex'));
            assert.equal(ctx.run(`game.getRewardTechniquePool().some(t => t.tier === '${tier}')`), false);
        }
    }
    const first = hermit(1);
    first.run('game.rebirth("dao_hermit", false);game.learnStartingTechnique()');
    assert.equal(first.run('game.techniques.length'), 2);
});

test('Отшельник сохраняет выбор Книги и отдельный свиток после загрузки до выбора корня', () => {
    const ctx = hermit(2, 0.999);
    ctx.run(`game.prestige.karmaUpgrades = {pastLifeBook: 1, pathMemory: 3};
        game.learnTechnique('wood_rejuvenation');
        game.beginRebirth(false);`);
    assert.equal(ctx.run('game.chooseInheritedTechnique("wood_rejuvenation", "dao_hermit")'), true);
    assert.equal(ctx.run('game.rebirth("dao_hermit", false)'), true);
    const loaded = reload(ctx);
    loaded.run('game.learnStartingTechnique()');
    assert.equal(loaded.run('game.hasTechnique("wood_rejuvenation") && game.hasTechnique("thunder_fist")'), true);
    assert.equal(loaded.run('game.hasTechnique("basic_breathing")'), false);
    assert.equal(loaded.run('new Set(game.techniques).size'), 3);
});

test('Для тела проверяется текущая ступень и учитываются достижения завершающейся жизни', () => {
    const ctx = createContext();
    ctx.run(`game.realmIndex=9;game.prestige.qualifiedRebirths=7;
        game.prestige.permanentMilestones=['immortal'];game.milestones=['age_1000'];`);
    const requirements = id => ctx.run(`game.getBodyMilestoneRequirements(REBIRTH_BODIES.find(b=>b.id==='${id}'))`);
    assert.equal(requirements('ancient_smith').find(r => r.requiredRealm != null).label, 'Махаяна');
    assert.equal(requirements('heavens_child').find(r => r.requiredRealm != null).label, 'Земной Бессмертный');
    assert.equal(ctx.run('game.isBodyUnlocked("ancient_smith")'), true);
    assert.equal(ctx.run('game.isBodyUnlocked("heavens_child")'), false);
    assert.equal(ctx.run('game.realmIndex=10;game.isBodyUnlocked("heavens_child")'), true);
});

test('Прорывы за все жизни суммируются, а достижения одной жизни и её зачёт считаются отдельно', () => {
    const ctx = createContext();
    ctx.run('for (let i=0; i<12; i++) { game.qi=game.qiNeeded();game.breakthrough(); }');
    assert.equal(ctx.run('game.breakthrough().result'), 'none');
    assert.equal(ctx.run('game.qi=game.qiNeeded();game.breakthrough().result'), 'blocked');
    assert.equal(ctx.run('game.prestige.lifetimeBreakthroughs'), 12);
    assert.equal(ctx.run('game.rebirth("peasant", false)'), true);
    const loaded = reload(ctx);
    assert.equal(loaded.run('game.totalBreakthroughs'), 0);
    assert.equal(loaded.run('game.prestige.lifetimeBreakthroughs'), 12);
    loaded.run('for (let i=0; i<8; i++) { game.qi=game.qiNeeded();game.breakthrough(); }');
    assert.equal(loaded.run('game.totalBreakthroughs'), 8);
    assert.equal(loaded.run('game.prestige.lifetimeBreakthroughs'), 20);
    assert.equal(loaded.run('game.milestones.includes("breakthroughs_20")'), true);
    assert.equal(loaded.run('MILESTONES.find(m => m.id === "ten_breakthroughs").check(game)'), false);
    assert.equal(loaded.run('game.getQualifiedRebirths(true)'), 1);
    for (const goal of [50, 100]) {
        loaded.run(`game.prestige.lifetimeBreakthroughs = ${goal - 1};game.qi=game.qiNeeded();game.breakthrough();`);
        assert.equal(loaded.run(`game.milestones.includes("breakthroughs_${goal}")`), true);
    }
    loaded.run('game.reset(false)');
    assert.equal(loaded.run('game.prestige.lifetimeBreakthroughs'), 0);
});

test('Духовная пилюля и хроника учитывают только фактически зачисленные ци и Дао', () => {
    const ctx = createContext();
    ctx.run(`var messages = [];addLog = text => messages.push(text);
        game.realmIndex=3;game.sect={id:"jade_purity",rank:0,contribution:0};
        game.daoLevel=game.getDaoLevelCap();game.daoProgress=game.daoNeeded()-3;
        game.qi=game.qiNeeded()-7;game.flags._pillBreakthroughBonus=.25;game.spiritualPills=10;`);
    const effect = ctx.run('game.getSpiritualPillEffect()');
    assert.equal(effect.qi, 7);
    assert.equal(effect.dao, 2);
    assert.equal(effect.breakthroughBonus, 0);
    ctx.run('game.usePillMulti(3,10)');
    assert.equal(ctx.run('game.spiritualPills'), 9);
    assert.equal(ctx.run('game.daoProgress'), ctx.run('game.daoNeeded()-1'));
    assert.equal(ctx.run('game.qi'), ctx.run('game.qiNeeded()'));
    assert.deepEqual([...ctx.run('messages')], ['★ "Первая Пилюля"', 'Духовная пилюля: +7 ци, +2 Дао']);
    assert.equal(ctx.run('game.getSpiritualPillEffect().useful'), false);
    assert.equal(ctx.run('game.useSpiritualPill()'), false);
    assert.equal(ctx.run('game.spiritualPills'), 9);
    assert.equal(ctx.run('game.flags.pillsUsedTotal'), 1);
});

test('При полных ци и недоступном Дао духовные пилюли расходуются только до +25% к прорыву', () => {
    const ctx = createContext();
    ctx.run('game.qi=game.qiNeeded();game.spiritualPills=10;game.usePillMulti(3,10)');
    assert.equal(ctx.run('game.spiritualPills'), 5);
    assert.equal(ctx.run('game.flags._pillBreakthroughBonus'), .25);
    assert.equal(ctx.run('game.daoProgress'), 0);
});

test('До прорыва совпадает с поштучным приёмом при росте Дао и изменении силы пилюль', () => {
    for (const [index, field] of ['pills','refinedPills','spiritualPills','heavenlyPills'].entries()) {
        const tier = index + 1;
        const hero = () => createContext().run(`
            game.realmIndex=7;game.subLevel=3;game.qi=127.5;
            game.sect={id:'moon_lake',rank:0,contribution:0};game.daoLevel=0;game.daoProgress=79;
            game.strength=2;game.spirit=4;game.luck=2;game.${field}=50000;
            game.flags._pillBreakthroughBonus=.1;game;`);
        const expected = hero(), actual = hero();
        const state = g => [g[field],g.qi,g.daoLevel,g.daoProgress,g.flags._pillBreakthroughBonus,
            g.strength,g.spirit,g.luck,g.flags.pillsUsedTotal,g.prestige.daoLevels?.moon_lake];
        const before = state(actual);
        const dose = actual.getPillDose(tier);
        assert.deepEqual(state(actual),before);
        expected.usePillMulti(tier,dose.count-1);
        assert.ok(expected.qi<expected.qiNeeded());
        expected.usePillMulti(tier,1);
        assert.equal(expected.qi,expected.qiNeeded());
        assert.equal(actual.usePillsToBreakthrough(tier),dose.count);
        assert.deepEqual(state(actual),state(expected),field);
        assert.equal(actual.usePillsToBreakthrough(tier),0);
    }
});

test('До прорыва ограничивает расход запасом и показанным количеством, учитывает вершину пути', () => {
    const ctx = createContext();
    const g = ctx.run('game.realmIndex=7;game.pills=150;game.qi=0;game;');
    assert.equal(g.getPillDose(1).count,150);
    assert.equal(g.usePillsToBreakthrough(1,4),4);
    assert.equal(g.pills,146);
    g.qi=g.qiNeeded()-0.25;
    assert.equal(g.usePillsToBreakthrough(1,146),1);
    assert.equal(g.qi,g.qiNeeded());
    g.qi=0;
    g.gameOver=true;
    assert.equal(g.usePillsToBreakthrough(1),0);
    g.gameOver=false;
    g.realmIndex=ctx.run('REALMS.length-1');
    assert.equal(g.usePillsToBreakthrough(1),0);
    assert.equal(g.pills,145);
});

test('Для достижения «Первая Пилюля» подходит любой из четырёх видов', () => {
    for (const [idx, field] of ['pills','refinedPills','spiritualPills','heavenlyPills'].entries()) {
        const ctx = createContext();
        ctx.run(`game.${field}=1;game.usePillMulti(${idx+1},1);game.checkMilestones();`);
        assert.equal(ctx.run('game.milestones.includes("first_pill")'), true, field);
    }
});

test('Порог Дао растёт с каждым подуровнем с Золотого Ядра, давление меняется на 9/17/25', () => {
    const ctx = createContext();
    for (const [realm, sub, level] of [[2, 4, 0], [3, 1, 1], [3, 4, 4], [4, 1, 5], [7, 3, 19]]) {
        assert.equal(ctx.run(`game.realmIndex=${realm};game.subLevel=${sub};game.getRequiredDaoLevel()`), level);
    }
    for (const [level, chance] of [[8,.65], [9,.70], [16,.70], [17,.75], [24,.75], [25,.80]]) {
        assert.equal(ctx.run(`game.daoLevel=${level};game.getDemonThreshold()`), chance);
    }
});
