const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function player(level = 2) {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {realmIndex: 6, daoLevel: 20, stones: 50000, years: 200, birthYear: 0});
    g.prestige.karmaUpgrades.formationRespec = level;
    g.prestige.unlockedFormations = ['bodyPagoda', 'qiPillar', 'wardCircle', 'absorptionAltar'];
    return {ctx, g};
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    loaded.run('_validateImportedSave(loadGame()); applyLoadedState(loadGame()); game.stop()');
    return {ctx: loaded, g: loaded.run('game')};
}

test('Пересмотр II засчитывает половину реально уплаченного, округляя вниз', () => {
    const {ctx, g} = player();
    assert.ok(g.selectFormation('absorptionAltar'));
    for (let i = 0; i < 3; i++) assert.ok(g.buyFormation('absorptionAltar'));
    assert.equal(g.stones, 50000 - 495);
    const {g: hero} = reload(ctx);
    assert.equal(hero.getFormationRespecAllowance('absorptionAltar'), 247);
    assert.ok(hero.replaceFormation('absorptionAltar', 'wardCircle'));
    assert.equal(hero.stones, 50000 - 495);
    assert.equal(hero.getFormationRespecCredit('wardCircle'), 247);
    assert.equal(hero.getFormationRespecCredit('qiPillar'), 0);
    assert.equal(hero.getFormationUpgradeCost('qiPillar'), 40);
    assert.equal(hero.getFormationUpgradeCost('wardCircle'), 0);
    assert.ok(!hero.replaceFormation('wardCircle', 'qiPillar'));
});

test('Остаток скидки переживает откат Дао и загрузку, списывается только при оплате нужной формации', () => {
    const {ctx, g} = player();
    assert.ok(g.selectFormation('bodyPagoda'));
    assert.ok(g.selectFormation('qiPillar'));
    for (let i = 0; i < 3; i++) assert.ok(g.buyFormation('bodyPagoda'));
    assert.ok(g.replaceFormation('bodyPagoda', 'wardCircle'));
    assert.equal(g.getFormationRespecCredit('wardCircle'), 195);
    g.stones = 40;
    assert.ok(g.buyFormation('qiPillar'));
    assert.equal(g.stones, 0);
    assert.equal(g.getFormationRespecCredit('wardCircle'), 195);
    assert.ok(g.buyFormation('wardCircle'));
    assert.equal(g.stones, 0);
    assert.equal(g.getFormationRespecCredit('wardCircle'), 115);
    const {g: hero} = reload(ctx);
    assert.equal(hero.getFormationUpgradeCost('wardCircle'), 15);
    assert.ok(!hero.buyFormation('wardCircle'));
    hero.stones = 15;
    hero.daoLevel = 0;
    assert.ok(!hero.buyFormation('wardCircle'));
    assert.equal(hero.getFormationRespecCredit('wardCircle'), 115);
    assert.equal(hero.stones, 15);
    hero.daoLevel = 2;
    assert.ok(hero.buyFormation('wardCircle'));
    assert.equal(hero.stones, 0);
    assert.equal(hero.flags.formationCredit, undefined);
    assert.equal(hero.flags.formationSpent.wardCircle, 15);
    assert.equal(hero.getFormationUpgradeCost('wardCircle'), 180);
});

test('Бесплатные уровни не дают скидки, цены Торговца и дорогие уровни учитываются по факту', () => {
    const {g} = player();
    g.prestige.lastBody = 'merchant_son';
    g.bodyLegacy = {firstFormation: true};
    assert.ok(g.selectFormation('qiPillar'));
    assert.equal(g.formations.qiPillar, 1);
    assert.equal(g.getFormationRespecAllowance('qiPillar'), 0);
    const start = g.stones;
    for (let i = 1; i < 20; i++) assert.ok(g.buyFormation('qiPillar'));
    assert.ok(!g.buyFormation('qiPillar'));
    const paid = start - g.stones;
    assert.equal(g.getFormationRespecAllowance('qiPillar'), Math.floor(paid / 2));
    assert.ok(g.replaceFormation('qiPillar', 'wardCircle'));
    const before = g.stones;
    for (let i = 0; i < 16; i++) assert.ok(g.buyFormation('wardCircle'));
    assert.ok(!g.buyFormation('wardCircle'));
    assert.equal(before - g.stones + Math.floor(paid / 2), 8790 * .8);
    assert.equal(g.getFormationRespecCredit('wardCircle'), 0);
});

test('Пересмотр I теряет уровни без скидки, новая жизнь сбрасывает незаконченный Пересмотр II', () => {
    for (const level of [0, 1, 2]) {
        const {g} = player(level);
        assert.ok(g.selectFormation('qiPillar'));
        assert.ok(g.buyFormation('qiPillar'));
        assert.equal(g.replaceFormation('qiPillar', 'wardCircle'), level > 0);
        assert.equal(g.getFormationUpgradeCost('wardCircle'), level === 2 ? 60 : 80);
        assert.equal(g.stones, 50000 - 40);
        g.reset(true);
        assert.equal(g.getFormationUpgradeCost('wardCircle'), 80);
        assert.equal(g.getFormationRespecAllowance('qiPillar'), 0);
        assert.equal(g.flags.formationRespecUsed, undefined);
    }
});

test('Закрытая жизнь и нерешённая встреча с демоном блокируют обмен и расход скидки', () => {
    for (const state of ['gameOver', 'pendingRebirth', 'demon']) {
        const {ctx, g} = player();
        assert.ok(g.selectFormation('qiPillar'));
        assert.ok(g.buyFormation('qiPillar'));
        assert.ok(!g.replaceFormation('qiPillar', 'bladeArena'));
        const closed = on => {
            if (state === 'demon') g.flags.abyssDemonChoice = on ? 'pending' : '';
            else g[state] = state === 'gameOver' ? on : on ? {} : null;
        };
        closed(true);
        const snap = () => ctx.run('JSON.stringify(getSaveableState())');
        const before = snap();
        assert.ok(!g.canReplaceFormation('qiPillar', 'wardCircle'));
        assert.ok(!g.replaceFormation('qiPillar', 'wardCircle'));
        assert.ok(!g.selectFormation('bodyPagoda'));
        assert.equal(snap(), before);
        closed(false);
        assert.ok(g.replaceFormation('qiPillar', 'wardCircle'));
        closed(true);
        const after = snap();
        assert.ok(!g.buyFormation('wardCircle'));
        assert.equal(snap(), after);
    }
});
