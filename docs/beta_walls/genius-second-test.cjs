'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('../../tests/test-support');
const {createSoulPlan} = require('../../tools/playtest-soul');
const {install, prepareSecond} = require('./genius-model.cjs');
const karma = require('./karma-model.cjs');

const id = 'sect_genius';
function player({second = true, stars = 1, lives = 1, realm = 5, body = id} = {}) {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    const soul = createSoulPlan(g, {soulPath:'fast', demonPolicy:'adaptive'});
    const trial = karma.install(ctx, {policy:{karma:[]}, soul}, {}, 'mirror', 'mirrorGenius');
    install(ctx, second ? {mode:'second', prioritySecond:true} : {mode:'normal'});
    Object.assign(g, {realmIndex:realm, subLevel:1, years:210, birthYear:0, totalBreakthroughs:10});
    Object.assign(g.prestige, {karma:0, totalRebirths:7, qualifiedRebirths:7, lastBody:body,
        bodyLives:{[id]:lives}, bodyAscensions:{[id]:stars}});
    g.prestige.permanentMilestones.push('joined_sect');
    return {ctx, g, soul, trial};
}

test('В режиме second действуют цены игры 40/60/100, контроль normal списывает 40/80/160', () => {
    const next = player({stars:0, lives:3, realm:7});
    const normal = player({second:false, stars:0, lives:3, realm:7});
    for (const [{g}, prices] of [[normal,[40,80,160]], [next,[40,60,100]]]) {
        g.beginRebirth(false);
        for (const cost of prices) {
            assert.equal(g.getBodyAscendCost(id), cost);
            g.prestige.karma = cost - 1;
            assert.equal(g.ascendBody(id), false);
            assert.equal(g.prestige.karma, cost - 1);
            g.prestige.karma++;
            assert.ok(g.ascendBody(id));
            assert.equal(g.prestige.karma, 0);
        }
        assert.equal(g.getBodyAscendCost(id), Infinity);
    }
    const prices = createContext().run('BODY_ASCENSIONS.sect_genius.map(x => x.cost)');
    assert.deepEqual(Array.from(prices), [40,60,100]);
});

test('При закрытии на 5.1 вторая зачётная жизнь сразу позволяет купить II и вернуться Гением', () => {
    const {g,soul} = player();
    g.prestige.karma = 60;
    assert.equal(g.getBodyLives(id), 1);
    assert.equal(g.canAscendBody(id), false);
    const result = prepareSecond(g,soul);
    assert.equal(g.getBodyLives(id), 2);
    assert.equal(result.spent, 60);
    assert.equal(g.prestige.karma, result.before - 60);
    assert.equal(g.getBodyAscensionLevel(id), 2);
    assert.equal(g.getBodyAscendCost(id), 100);
    assert.ok(g.rebirth(id,false));
    assert.equal(g.getBodyLives(id), 2);
    assert.equal(g.getSectMissionCooldown(), 14);
});

test('После отката на 4.4 пик 9.1 не даёт купить II, даже если денег достаточно', () => {
    const {g,soul} = player({realm:4});
    g.subLevel = 4;
    g._maxRealmThisLife = 9;
    g.prestige.karma = 200;
    const result = prepareSecond(g,soul);
    assert.equal(result.eligible, false);
    assert.equal(result.spent, 0);
    assert.equal(g.prestige.karma, result.before);
    assert.equal(g.getBodyAscensionLevel(id), 1);
    assert.equal(g.isBodyUnlocked(id), false);
});

test('Жизнь в промежуточном теле не заменяет вторую зачётную жизнь Гением', () => {
    const {g,soul} = player({body:'merchant_son'});
    g.prestige.karma = 200;
    const result = prepareSecond(g,soul);
    assert.equal(g.isBodyUnlocked(id), true);
    assert.equal(g.getBodyLives(id), 1);
    assert.equal(result.spent, 0);
    assert.equal(g.prestige.karma, result.before);
});

test('При 59 кармы сумма сохраняется, при 60 списывается ровно цена II', () => {
    for (const budget of [59,60]) {
        const {g,soul} = player();
        const pending = g.beginRebirth(false);
        g.prestige.karma = budget;
        const result = prepareSecond(g,soul);
        assert.equal(g.pendingRebirth, pending);
        assert.equal(g.getBodyLives(id), 2);
        assert.equal(result.before, budget);
        assert.equal(result.spent, budget === 60 ? 60 : 0);
        assert.equal(g.prestige.karma, budget - result.spent);
    }
});

test('Сделка оскверняет душу при закрытии. Покупка II сохраняет резерв очищения', () => {
    for (const free of [59,60]) {
        const {g,soul} = player();
        g.flags.abyssDemonChoice = 'accepted';
        assert.ok(g.beginRebirth(false));
        assert.equal(g.isSoulTainted(), true);
        const reserve = g.getSoulCleansing().karma.cost;
        assert.ok(reserve > 0);
        g.prestige.karma = free + reserve;
        const result = prepareSecond(g,soul);
        assert.equal(result.reserve, reserve);
        assert.equal(result.eligible, true);
        assert.equal(result.spent, free === 60 ? 60 : 0);
        assert.equal(g.prestige.karma, free === 60 ? reserve : reserve + 59);
    }
});

test('Остаток после покупки II доступен обычной очереди в этом же меню', () => {
    const {g,soul,trial} = player();
    const pending = g.beginRebirth(false);
    const price = g.getUpgradeCost('wealth');
    g.prestige.karma = 60 + price;
    const result = prepareSecond(g,soul);
    const extra = [];
    assert.equal(result.spent, 60);
    trial.prepare(!result.spent, extra);
    assert.equal(g.pendingRebirth, pending);
    assert.deepEqual(extra, [{id:'wealth',level:1,cost:price}]);
    assert.equal(g.prestige.karma, 0);
    assert.equal(g.getBodyAscensionLevel(id), 2);
    assert.equal(g.getBodyLives(id), 2);
});
