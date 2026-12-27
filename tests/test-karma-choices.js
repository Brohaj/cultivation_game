const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function fixture() {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {realmIndex:6, subLevel:1, years:310, birthYear:0, totalBreakthroughs:10});
    Object.assign(g.prestige, {karma:1500, daoLevels:{jade_purity:19, crimson_flame:12}});
    g.prestige.permanentMilestones.push('realm_4', 'three_techniques', 'first_formation');
    return {ctx,g};
}

function reload(ctx) {
    ctx.run('saveGame()');
    const next = createContext(ctx.saved());
    next.run('_validateImportedSave(loadGame()); applyLoadedState(loadGame()); game.stop()');
    return {ctx:next, g:next.run('game')};
}

test('Варианты кармы зависят от покупок и открываются только при перерождении', () => {
    const {g} = fixture();
    assert.equal(g.setKarmaChoice('flow','dao'), false);
    g.beginRebirth(false);
    assert.equal(g.setKarmaChoice('flow','dao'), false);
    assert.equal(g.setKarmaChoice('school','jade_purity'), false);
    assert.equal(g.buyKarmaUpgrade('memory'), true);
    assert.equal(g.setKarmaChoice('focus','spirit'), false);
    for (const id of ['memory','daoCall','enlightenment']) assert.equal(g.buyKarmaUpgrade(id), true);
    for (const [k,v] of [['focus','qi'],['flow','always'],['school','hidden_hermit'],['points',100]]) {
        assert.equal(g.setKarmaChoice(k,v), false);
    }
    assert.equal(g.setKarmaChoice('school',''), true);
    assert.equal(g.getPendingKarmaChoices().school, '');
    assert.equal(g.buyKarmaUpgrade('ancestorLegacy'), false);
    assert.deepEqual({...g.getKarmaMemoryGains('even')}, {strength:4,spirit:4,luck:4});
});

test('Выборы кармы переживают загрузку меню и самой жизни, рекорд Дао фиксируется один раз', () => {
    let {ctx,g} = fixture();
    g.beginRebirth(false);
    for (const id of ['memory','memory','daoCall','daoCall','enlightenment']) assert.equal(g.buyKarmaUpgrade(id), true);
    const choices = {focus:'spirit',flow:'dao',school:'jade_purity'};
    for (const [key,value] of Object.entries(choices)) assert.equal(g.setKarmaChoice(key,value), true);
    ({ctx,g} = reload(ctx));
    assert.deepEqual({...g.getPendingKarmaChoices()}, choices);
    g.rebirth('peasant', false);
    assert.equal(g.daoLevel, 0);
    assert.deepEqual({...g.getKarmaMemoryGains(g.flags.karmaChoices.focus)}, {strength:2,spirit:8,luck:2});
    assert.equal(g.getDaoMemoryLimit('jade_purity'), 16);
    assert.equal(g.getDaoMemoryLimit('crimson_flame'), 6);
    assert.equal(g.setKarmaChoice('school','crimson_flame'), false);
    g.selectSpiritualRoot('common');
    ({ctx,g} = reload(ctx));
    assert.deepEqual({...g.flags.karmaChoices}, choices);
    g.prestige.daoLevels.jade_purity = 30;
    g.prestige.karmaUpgrades.daoCall = 3;
    assert.equal(g.getDaoMemoryLimit('jade_purity'), 19);
    assert.equal(g.getDaoMemoryLimit('crimson_flame'), 6);
    g.reset();
    assert.equal(g.flags.karmaChoices, undefined);
});

test('Течение ци в режиме «По Дао» проверяет текущий прорыв и не повышает разовые награды', () => {
    const {g} = fixture();
    g.prestige.karmaUpgrades.enlightenment = 5;
    g.flags.karmaChoices = {flow:'dao'};
    Object.assign(g, {realmIndex:2, subLevel:1, daoLevel:0});
    assert.equal(g.getQiUpgradeMultiplier(), 1.35);
    g.realmIndex = 3;
    assert.equal(g.getQiUpgradeMultiplier(), 1);
    g.daoLevel = g.getRequiredDaoLevel();
    assert.equal(g.getQiUpgradeMultiplier(), 1.7);
    const reward = g.getMeditationQiPerSec(false);
    const meditation = g.getMeditationQiPerSec();
    const multiplier = g.getQiMultiplier();
    g.prestige.karmaUpgrades.enlightenment = 0;
    assert.equal(g.getMeditationQiPerSec(false), reward);
    // Медитация округляется вниз уже после применения множителя.
    assert.ok(Math.abs(multiplier / g.getQiMultiplier() - 1.7) < 1e-8);
    assert.ok(meditation > g.getMeditationQiPerSec());
    g.prestige.karmaUpgrades.enlightenment = 5;
    g.subLevel++;
    assert.equal(g.getQiUpgradeMultiplier(), 1);
});

test('Импорт отклоняет несуществующие варианты кармы и школу без рекорда', () => {
    const {ctx,g} = fixture();
    g.beginRebirth(false);
    g.buyKarmaUpgrade('daoCall');
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    for (const choice of [{focus:'qi'}, {flow:'boost'}, {school:'hidden_hermit'}]) {
        assert.throws(() => ctx.run(`{
            const data = loadGame();
            data.pendingRebirth.karmaChoices = ${JSON.stringify(choice)};
            _validateImportedSave(data);
        }`), /pendingRebirth\.karmaChoices/);
    }
});
