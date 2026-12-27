const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function forest() {
    const ctx = createContext();
    ctx.run(`
        Object.assign(game, { realmIndex:5, spirit:100, stones:1000, artifactDust:100, daoEssence:1000 });
        game.expeditionCompletions.spirit_forest = 10;
        game.syncEarnedDepths();
        Math.random = () => 0;
    `);
    assert.equal(ctx.run("game.acceptAdventure('ascend_spirit_forest')"), true);
    assert.equal(ctx.run('game.chooseAdventureOption(0, 0)'), true);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    assert.equal(loaded.run('applyLoadedState(loadGame())'), true);
    loaded.run('Math.random = () => 0');
    return loaded;
}

function finish(ctx, choice = 0) {
    assert.equal(ctx.run(`game.chooseAdventureOption(0, ${choice})`), true);
    ctx.run('game.years += 25; game.tickAdventures()');
    assert.equal(ctx.run('game.ascendedLocations.spirit_forest'), 1);
}

test('Древо учит медитации III уровня через 25 лет, даже если оба места заняты', () => {
    let ctx = forest();
    ctx.run("game.learnTechnique('basic_breathing'); game.learnTechnique('iron_body')");
    assert.equal(ctx.run('game.chooseAdventureOption(0, 0)'), true);
    ctx.run('game.years += 24; game.tickAdventures()');
    assert.equal(ctx.run("game.hasTechnique('stone_meditation')"), false);
    ctx = reload(ctx);
    ctx.run('game.years++; game.tickAdventures(); game.tickAdventures()');
    assert.equal(ctx.run('game.techLevels.stone_meditation'), 3);
    assert.equal(ctx.run('game.techXP.stone_meditation'), 0);
    assert.deepEqual([...ctx.run('game.equippedTechniques')], ['basic_breathing', 'iron_body']);
    assert.equal(ctx.run('game.spirit'), 102);
    assert.equal(ctx.run('game.artifactDust'), 70);
    assert.equal(ctx.run('game.daoEssence'), 970);
    assert.match(ctx.run('game.lastAdventureReward.ending'), /отпечаток ладони/);
    assert.match(ctx.run('game.lastAdventureReward.rewards.join(" ")'), /Медитация Каменного Будды.*уровень 3/);
});

test('Можно взять технику Ядра до или после награды Древа', () => {
    for (const before of [true, false]) {
        const ctx = forest();
        ctx.run("game.selectSpiritualRoot('common')");
        if (before) {
            assert.equal(ctx.run("game.learnCoreTechnique('stone_meditation')"), true);
            ctx.run('game.techLevels.stone_meditation = 4; game.techXP.stone_meditation = 124');
        } else {
            ctx.run("game.bodyLegacy = { familiarId: 'stone_meditation' }");
        }
        finish(ctx);
        assert.equal(ctx.run('game.techLevels.stone_meditation'), before ? 6 : 3);
        assert.equal(ctx.run('game.techXP.stone_meditation'), before ? 124 : 0);
        assert.equal(ctx.run('game.bodyLegacy?.familiarId'), undefined);
        const offer = ctx.run('game.getCoreTechniqueOffer()');
        assert.deepEqual([...offer.ids], ['iron_body']);
        assert.equal(offer.cost, before ? offer.price : 0);
    }
});

test('Древо прибавляет два уровня текущему качеству, сохраняя опыт и имя после вознесения', () => {
    let ctx = forest();
    ctx.run("game.learnTechnique('stone_meditation'); game.techLevels.stone_meditation = 8");
    assert.equal(ctx.run("game.ascendTechnique('stone_meditation')"), true);
    ctx.run('game.techXP.stone_meditation = 37.5');
    finish(ctx);
    ctx = reload(ctx);
    assert.equal(ctx.run('game.techLevels.stone_meditation'), 3);
    assert.equal(ctx.run('game.techXP.stone_meditation'), 37.5);
    assert.equal(ctx.run("TECHNIQUES.find(t => t.id === 'stone_meditation').tier"), 'rare');
    assert.match(ctx.run('game.lastAdventureReward.ending'), /корешок/);
    assert.doesNotMatch(ctx.run('game.lastAdventureReward.ending'), /отпечаток ладони/);
    assert.match(ctx.run("TECHNIQUES.find(t => t.id === 'stone_meditation').description"), /шаги на тропе/);
    assert.match(ctx.run('game.lastAdventureReward.rewards.join(" ")'), /Медитация Горного Владыки.*1 → 3/);
});

test('Древо учитывает оплаченное Озарение до подсчёта лишних уровней', () => {
    for (const [level, extra] of [[5, 0], [6, 15], [7, 30]]) {
        const ctx = forest();
        ctx.run(`
            game.learnTechnique('stone_meditation');
            game.techLevels.stone_meditation = ${level};
            game.techXP.stone_meditation = game.techXpNeeded('stone_meditation') - 1;
            game._pendingInsightXP = { stone_meditation: 2.5 };
            game._insightTicksLeft = 10;
        `);
        finish(ctx);
        assert.equal(ctx.run('game.techLevels.stone_meditation'), 8);
        assert.equal(ctx.run('game.techXP.stone_meditation'), 1.5);
        assert.equal(ctx.run('game._pendingInsightXP'), null);
        assert.equal(ctx.run('game._insightTicksLeft'), 0);
        assert.equal(ctx.run('game.daoEssence'), 970 + extra);
        const text = ctx.run('game.lastAdventureReward.rewards.join(" ")');
        if (extra) assert.ok(text.includes(`+${extra} эссенции сверх предела`));
        else assert.doesNotMatch(text, /сверх предела/);
    }
});

test('Семя сохраняет собственную награду и не улучшает знакомую медитацию', () => {
    const ctx = forest();
    ctx.run("game.learnTechnique('stone_meditation'); game.techLevels.stone_meditation = 7");
    finish(ctx, 1);
    assert.equal(ctx.run('game.flags.ancient_tree_seed'), true);
    assert.doesNotMatch(ctx.run('game.lastAdventureReward.ending || ""'), /отпечаток ладони|корешок/);
    assert.equal(ctx.run('game.techLevels.stone_meditation'), 7);
    assert.equal(ctx.run('game.daoEssence'), 965);
    assert.equal(ctx.run('game.artifactDust'), 65);
});

test('Ученик Бродячего Мастера получает Железное Тело II и Наследие I только при рождении', () => {
    let ctx = createContext();
    ctx.run(`
        game.realmIndex = 5;
        game.prestige.qualifiedRebirths = game.prestige.totalRebirths = 1;
        game.prestige.permanentMilestones = ['win_combat', 'realm_5'];
    `);
    assert.equal(ctx.run("game.rebirth('wanderer_disciple', false)"), true);
    ctx = reload(ctx);
    assert.deepEqual([...ctx.run('game.equippedTechniques')], ['iron_body', 'body_masters_legacy']);
    assert.equal(ctx.run('game.techLevels.iron_body'), 2);
    assert.equal(ctx.run('game.techXP.iron_body'), 0);
    assert.equal(ctx.run('game.techLevels.body_masters_legacy'), 1);
    assert.equal(ctx.run("game.rebirth('peasant', false)"), true);
    assert.equal(ctx.run("game.learnTechnique('iron_body')"), true);
    assert.equal(ctx.run('game.techLevels.iron_body'), 1);
});
