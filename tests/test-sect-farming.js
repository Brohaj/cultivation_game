const test = require('node:test');
const assert = require('node:assert/strict');
const { createLab, routes } = require('../tools/simulate-sect-farming');

const run = createLab();
const hunt = routes.find(r => r.hunt && !r.change);
const lake = routes.find(r => r.change);
const auction = routes.find(r => r.location === 'heavenly_auction' && r.school === 'moon_lake');

test('За 120 лет Орден может совместить три охоты и шесть походов до порога углубления', () => {
    const cave = routes.find(r => r.location === 'beast_cave' && r.school === 'moon_lake');
    const mixed = run(hunt, 1, {firstDepth: true, hunts: 3});
    assert.equal(run(hunt, 1, {firstDepth: true}).years, 108);
    assert.equal(run(hunt, 1, {firstDepth: true, hunts: 9}).years, 144);
    assert.equal(mixed.years, 120);
    assert.ok(mixed.items >= 3);
    assert.equal(mixed.years, run(cave, 1, {firstDepth: true}).years);
});

test('Маршруты воспроизводимы независимо от порядка, школа не меняет уже добытые трофеи', () => {
    const first = run(hunt, 1);
    const change = run(lake, 1);
    assert.deepEqual(run(hunt, 1), first);
    assert.equal(first.years, 160);
    assert.equal(first.items, 10);
    assert.equal(first.rare, 0);
    assert.equal(first.dao, 0);
    assert.ok(first.worn > 0 && first.worn < first.items);
    assert.ok(change.dao >= 3 * (first.items - first.worn));
    for (const k of ['items','worn','stones','years']) assert.equal(change[k], first[k]);
});

test('Вход, срок и границы качества Аукциона учитываются на обеих глубинах', () => {
    const normal = run(auction, 4), deep = run(auction, 4, {depth: 1});
    assert.equal(normal.years, 150);
    assert.equal(normal.stones, -1000);
    assert.equal(deep.stones, -2000);
    assert.equal(normal.rare, 0);
    assert.ok(deep.rare > 0);
    assert.ok(normal.items >= 10 && normal.items <= 20);
});

test('Прорыв проверяется после возвращения и набора Дао, есть контроль без похода', () => {
    const home = run(routes.find(r => !r.location), 1, {progress: true});
    const result = run(hunt, 1, {progress: true});
    assert.equal(home.years, 0);
    assert.ok(home.ready > 0 && home.success >= home.ready);
    assert.ok(result.ready >= 16 && result.success >= result.ready);
    assert.deepEqual(run(hunt, 1, {progress: true}), result);
});
