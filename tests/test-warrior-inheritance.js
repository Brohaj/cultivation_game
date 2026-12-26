const test = require('node:test');
const assert = require('node:assert/strict');
const { createLab, routes, WARRIOR, ALCHEMIST } = require('../tools/simulate-warrior-inheritance');

const run = createLab();
const [cave, palace] = routes;

test('Контрольный Воин ★1 сохраняет кольцо и скорость. Только качество меняет состав трофеев Пещеры', () => {
    const before = createLab({previousQuality: true});
    let extra = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const old = before(cave, WARRIOR, 1, seed);
        const current = run(cave, WARRIOR, 1, seed);
        assert.equal(old.topChance, 25);
        assert.equal(current.topChance, 43.75);
        for (const k of ['trips','items','unusedYears','directDust','directEssence','karma']) {
            assert.equal(current[k], old[k], k);
        }
        assert.ok(current.top >= old.top && old.carried >= 10);
        extra += current.top - old.top;
    }
    assert.ok(extra > 0);
});

test('Одинаковые бюджет и цена звёзд. Отдельно учитываются неполные годы до следующего похода', () => {
    for (const [stars, karma] of [0, 40, 120, 270].entries()) {
        const warrior = run(cave, WARRIOR, stars, 1);
        const alchemist = run(cave, ALCHEMIST, stars, 1);
        assert.equal(warrior.karma, karma);
        assert.equal(alchemist.karma, karma);
        assert.equal(warrior.trips * [15,14,13,12][stars] + warrior.unusedYears, cave.budget);
        assert.equal(alchemist.trips * 16 + alchemist.unusedYears, cave.budget);
        assert.equal(warrior.trips, warrior.items);
        assert.equal(alchemist.trips, alchemist.items);
        assert.equal(alchemist.topChance, 25);
        assert.equal(warrior.topChance, 100 * (1 - 0.75 ** (stars + 1)));
        assert.ok(alchemist.carried <= 2);
        assert.ok(warrior.carried <= warrior.items);
        assert.ok(warrior.dao <= warrior.allDao);
    }
});

test('Повторяемость после смены тела и локации. Без звёзд одинаковы добыча и унаследованная экипировка', () => {
    const first = run(cave, WARRIOR, 0, 4);
    run(palace, WARRIOR, 3, 10);
    const control = run(cave, ALCHEMIST, 0, 4);
    assert.deepEqual(run(cave, WARRIOR, 0, 4), first);
    for (const key of ['trips','items','top','directDust','directEssence','carried','worn','lifeYears','qiPercent']) {
        assert.equal(first[key], control[key], key);
    }
    assert.equal(first.carriedEssence, 0);
    assert.ok(control.carriedEssence >= Math.floor(control.directEssence / 2));
});

test('Пещера и Дворец дают разные верхние качества. Воин ★1 передаёт больше вещей, Алхимик ★1 — материалов', () => {
    for (const route of routes) {
        const sum = { warriorTop: 0, alchemistTop: 0, warriorDao: 0, alchemistDao: 0 };
        for (let seed = 1; seed <= 12; seed++) {
            const w = run(route, WARRIOR, 1, seed), a = run(route, ALCHEMIST, 1, seed);
            assert.ok(w.carried > a.carried);
            assert.ok(w.essence < a.essence);
            assert.ok(a.carriedEssence >= Math.floor(a.directEssence * .75));
            if (route === palace) {
                assert.equal(w.trips, a.trips);
                assert.equal(w.directEssence, a.directEssence);
                assert.equal(w.directDust, a.directDust);
                assert.equal(Math.round(w.topChance), 19);
            }
            sum.warriorTop += w.top;
            sum.alchemistTop += a.top;
            sum.warriorDao += w.dao;
            sum.alchemistDao += a.dao;
        }
        assert.ok(sum.warriorTop > sum.alchemistTop);
        assert.ok(sum.warriorDao > sum.alchemistDao);
    }
});
