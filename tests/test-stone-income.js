// Личный годовой доход и независимые источники камней.
const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function hero(saved) {
    const ctx = createContext(saved);
    if (saved) ctx.run('const data = loadGame(); _validateImportedSave(data); applyLoadedState(data);');
    else ctx.run(`
        game.selectSpiritualRoot('common');
        Object.assign(game, {realmIndex:7, subLevel:1, years:100, birthYear:0, stones:60_000, currentActivity:'meditation'});
        game.flags.wonCombat = true;
    `);
    const g = ctx.run('game.stop(); game._paused=false; game');
    g.checkWorldEvent = g.tickAdventureRumors = g.checkMilestones = () => {};
    return {ctx, g};
}

test('Личный доход меняется плавно со Слияния Тела и только сверх запаса 20 000', () => {
    const {g} = hero();
    for (let realm=0; realm<7; realm++) {
        g.realmIndex = realm;
        assert.equal(g._calcStoneIncome(), Math.floor(1.3 ** realm) + 1);
    }
    for (const [stones, share] of [[0, 1], [20_000, 1], [20_001, .99998], [30_000, .8],
        [40_000, .6], [50_000, .4], [59_999, .20002], [60_000, .2], [1_000_000, .2]]) {
        for (const realm of [7, 8, 9]) assert.equal(g.getStoneIncomeMult('year', realm, stones), share);
    }
    assert.equal(g.getStoneIncomeMult('expedition', 9, 60_000), 1);
});

test('Стипендия, артефакт, Торговец, эпоха и событие учитываются до расчёта доли', () => {
    const {g} = hero();
    g.sect = {id:'jade_purity', rank:4, contribution:100_000};
    g.prestige.lastBody = 'merchant_son';
    g.getArtifactBonus = key => key === 'stoneIncome' ? 50 : 0;
    g.getEraStoneIncomeBonus = () => 1;
    g.worldEvent = {modifiers:{stoneIncome:1.5}};
    // (6 + 15 + 1) × 1,5 = 33. Торговец даёт 42, эпоха 43, событие 64.
    g.stones = 20_000;
    assert.equal(g._calcStoneIncome(), 64);
    g.stones = 40_000;
    assert.equal(g._calcStoneIncome(), 64 * .6);
    g.getStoneIncomeMult = () => 1;
    assert.equal(g._calcStoneIncome(), 64);
});

test('Дроби не теряются при малых выплатах и загрузке, в новую жизнь не переходят', () => {
    const {ctx, g} = hero();
    g.passYear();
    assert.equal(g.stones, 60_001);
    assert.equal(g.flags.stoneIncomeCarry, 20_000);
    ctx.run('saveGame()');
    const {g:loaded} = hero(ctx.saved());
    for (let i=0; i<4; i++) loaded.passYear();
    assert.equal(loaded.stones, 60_007);
    assert.equal(loaded.flags.stoneIncomeCarry, undefined);
    loaded.passYear();
    assert.equal(loaded.flags.stoneIncomeCarry, 20_000);
    loaded.rebirth('peasant', false);
    assert.equal(loaded.flags.stoneIncomeCarry, undefined);
});

test('Импорт отклоняет неверный остаток и принимает сохранение без остатка', () => {
    const {ctx} = hero();
    ctx.run('saveGame()');
    const data = ctx.saved();
    const validate = ctx.run('_validateImportedSave');
    validate(data);
    for (const carry of [-1, 0.1, 50_000, '1']) {
        data.flags.stoneIncomeCarry = carry;
        assert.throws(() => validate(data), /stoneIncomeCarry/);
    }
});

test('Доход от хозяйства учеников и награда за поход не зависят от запаса', () => {
    const {ctx, g} = hero();
    g.sect = {id:'jade_purity', rank:4, contribution:100_000};
    const loc = ctx.run('LOCATIONS.find(l => l.id === "demon_abyss")');
    const reward = g.getExpeditionRewardMultipliers(loc).stones;
    assert.ok(reward > 0);
    assert.equal(g.getDiscipleHouseholdCap(), 6);
    g.stones = 0;
    assert.equal(g.getExpeditionRewardMultipliers(loc).stones, reward);
    assert.equal(g.getDiscipleHouseholdCap(), 6);
});

test('Восемь защит при заточке до +10 укладываются в запас без снижения дохода', () => {
    const {ctx, g} = hero();
    const item = {id:'test', tier:'divine', enhance:9, effects:{}};
    g.artifacts = [item];
    g.stones = 20_000;
    g.artifactDust = g.daoEssence = 8 * 350;
    ctx.run('Math.random = () => .99');
    for (let i=0; i<8; i++) {
        assert.equal(g._calcStoneIncome(), 7);
        assert.equal(g.enhanceArtifact(item.id, true).success, false);
        assert.equal(item.enhance, 9);
    }
    assert.equal(g.stones, 0);
});

test('Подсказка отражает долю и результат после трат, не начисляет остаток', () => {
    const {ctx, g} = hero();
    const rows = () => ctx.run('practiceTipRows("tip-stones")');
    assert.ok(rows().some(row => row.value === '20% дохода'));
    assert.ok(rows().some(row => row.label === 'Личный доход' && row.value === '+1,4/год'));
    g.stones -= 20_000;
    assert.ok(rows().some(row => row.value === '60% дохода'));
    g.stones = 20_001;
    assert.ok(rows().some(row => row.value === '99,998% дохода'));
    g.stones--;
    assert.ok(rows().every(row => !row.label.startsWith('Запас')));
    assert.equal(g.flags.stoneIncomeCarry, undefined);
});
