const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function player(save) {
    const ctx = createContext(save);
    if (save) assert.equal(ctx.run('applyLoadedState(loadGame())'), true);
    const game = ctx.run('game');
    const events = ctx.run('EVENTS');
    const scene = id => events.find(e => e.id === id);
    const weight = id => {
        const e = scene(id);
        return e.condition(game) ? (e.weight?.(game) ?? 1) : 0;
    };
    return { ctx, game, scene, weight };
}

test('В первой жизни Чжоу Вэй доступен до 100-го года, слух без развязки не открывает продолжение', () => {
    const { game, scene, weight } = player();
    Object.assign(game, { realmIndex: 2, years: 40 });
    assert.equal(weight('zhou_wei_caravan'), 1);
    assert.ok(game.addAdventureRumor('lost_caravan'));
    Object.assign(game, { realmIndex: 3, years: 60 });
    assert.equal(weight('fox_demon_echo'), 0);
    assert.equal(weight('merchant_caravan_news'), 1);
    game.executeEvent(scene('zhou_wei_caravan'));
    assert.equal(weight('zhou_wei_caravan'), 0);
    game.years += 100;
    game.tickAdventures();
    assert.equal(game.adventureRumors.length, 0);
    assert.equal(weight('fox_demon_echo'), 0);
    assert.equal(weight('merchant_caravan_news'), 1);
    assert.equal(game.flags.zhou_wei_returned, undefined);
});

test('После спасения каравана приоритет получает ровно один путь к Чжоу Вэю и один к лису', () => {
    for (const [realm, seen, direct, merchants, fox] of [
        [2, false, 3, 1, 0], [3, false, 3, 1, 3], [3, true, 0, 3, 3],
        [4, false, 0, 3, 3], [6, true, 0, 3, 3], [7, false, 0, 0, 3], [8, false, 0, 0, 0]
    ]) {
        const { game, weight } = player();
        Object.assign(game, { realmIndex: realm, years: 75 });
        game.flags.zhou_wei_seen = seen;
        game.completedAdventures.push('lost_caravan');
        assert.equal(weight('zhou_wei_caravan'), direct);
        assert.equal(weight('merchant_caravan_news'), merchants);
        assert.equal(weight('fox_demon_echo'), fox);
    }
});

test('После встречи и загрузки купцы снова торгуют с обычным весом, лис и приветствие не повторяются', () => {
    for (const first of ['zhou_wei_caravan', 'merchant_caravan_news']) {
        const { game, scene, ctx } = player();
        Object.assign(game, { realmIndex: first === 'zhou_wei_caravan' ? 3 : 5, years: 80 });
        game.completedAdventures.push('lost_caravan');
        game.flags.fox_caravan_outcome = 'gift';
        game.executeEvent(scene(first));
        game.executeEvent(scene('fox_demon_echo'));
        ctx.run('saveGame()');
        const loaded = player(ctx.saved());
        assert.ok(loaded.game.flags.zhou_wei_returned);
        assert.equal(loaded.weight('merchant_caravan_news'), 1);
        assert.equal(loaded.weight('zhou_wei_caravan'), 0);
        assert.equal(loaded.weight('fox_demon_echo'), 0);
        loaded.game.rebirth('peasant', false);
        loaded.game.realmIndex = 3;
        assert.equal(loaded.weight('fox_demon_echo'), 0);
        assert.equal(loaded.weight('zhou_wei_caravan'), 1);
        assert.equal(loaded.game.prestige.previousLife.trace, 'gift');
    }
});

test('Рынок занимает одно место в пуле до и после похорон, в том числе в ожидании потомка', () => {
    const { game, scene, weight } = player();
    const marketWeight = () => weight('mortal_funeral') + weight('apothecary_return');
    for (let realm = 0; realm <= 10; realm++) {
        game.realmIndex = realm;
        const expected = realm >= 2 && realm <= 7 ? 1 : 0;
        delete game.flags.mortal_funeral_year;
        assert.equal(marketWeight(), expected);
        if (expected) game.executeEvent(scene('mortal_funeral'));
        assert.equal(marketWeight(), expected);
        game.years += 10;
        if (expected) game.executeEvent(scene('apothecary_return'));
        assert.equal(marketWeight(), expected);
    }
});

test('Обычный розыгрыш использует вес встречи без дополнительного броска и пропускает закрытые сцены', () => {
    const { game, scene, ctx } = player();
    Object.assign(game, { realmIndex: 3, years: 75 });
    game.completedAdventures.push('lost_caravan');
    const events = ctx.run('EVENTS');
    events.splice(0, events.length, scene('fox_demon_echo'), scene('merchant_caravan_news'));
    const rolls = [0.8, 0.8, 0.65, 0.8, 0.8, 0.1];
    ctx.run('Math').random = () => {
        assert.ok(rolls.length);
        return rolls.shift();
    };
    game.getChainEvent = () => null;
    const visited = [];
    game.executeEvent = event => {
        visited.push(event.id);
        event.effect(game);
    };
    game.triggerEvent();
    game.triggerEvent();
    assert.deepEqual(visited, ['fox_demon_echo', 'merchant_caravan_news']);
    assert.equal(rolls.length, 0);
});
