const assert = require('node:assert/strict');
const test = require('node:test');
const { simulateSectRoutes } = require('../tools/simulate-sect-routes');

const routes = simulateSectRoutes();
const set = { uncommon: 6, rare: 4, equipped: 0 };
const empty = { uncommon: 0, rare: 0, equipped: 0 };

test('Пещера выдаёт контрольную партию после углубления, до него редких нет', () => {
    const { warrior, alchemistHunt } = routes;
    assert.deepEqual(warrior.trophies, set);
    assert.deepEqual(alchemistHunt.trophies, set);
    assert.equal(warrior.years, 140);
    assert.equal(alchemistHunt.years, 160);
    assert.deepEqual(warrior.odds.before, { rare: 0, in10: 0, in20: 0, atLeastFour: 0 });
    const base = alchemistHunt.odds.after;
    assert.equal(base.rare, .25);
    assert.equal(base.in10, 210 * .25 ** 4 * .75 ** 6);
    assert.ok(base.in20 > .77 && base.in20 < .78);
    assert.equal(warrior.odds.after.rare, .4375);
    assert.ok(base.atLeastFour > .22 && base.atLeastFour < .23);
    assert.ok(warrior.odds.after.atLeastFour > .70 && warrior.odds.after.atLeastFour < .71);
});

test('Воин ★1 передаёт десять вещей. Алхимик получает 84 опыта Дао и передаёт половину материалов', () => {
    const { lake, hermit } = routes;
    assert.deepEqual(lake.inherited, { dust: 0, essence: 0, realm: 3, trophies: set });
    assert.deepEqual(lake.reward, { dust: 114, essence: 72, dao: 84, level: 1, progress: 4, remaining: empty });
    assert.equal(lake.cultivation.realm, 6);
    assert.deepEqual(hermit.inherited, { dust: 57, essence: 36, realm: 3, trophies: empty });
    assert.equal(hermit.cultivation.realm, 7);
    assert.equal(hermit.change.rememberedDao, 16);
    assert.deepEqual(hermit.insight, { cost: 31, left: 5, xp: 30 });
    assert.deepEqual(hermit.ascension, { cost: 35, left: 1, level: 1, tier: 'uncommon' });
});

test('Ранний разбор пропускает Дао, экипированные предметы сохраняются при массовом разборе', () => {
    const { lake, salvageBeforeJoining: early, keepTwo } = routes;
    assert.equal(early.reward.dao, 0);
    assert.equal(early.reward.dust, lake.reward.dust);
    assert.equal(early.reward.essence, lake.reward.essence);
    assert.ok(early.cultivation.first > lake.cultivation.first);
    assert.deepEqual(keepTwo.reward.remaining, { uncommon: 1, rare: 1, equipped: 2 });
    assert.equal(keepTwo.reward.dao, 66);
    assert.equal(keepTwo.cultivation.realm, 6);
});

test('Смена секты сохраняет предметы, рекорд пути и доступ к формациям. Потери задерживают прорыв', () => {
    // За десять походов Воин набирает 9 уровней Дао, в более длинных походах Алхимика успевает набраться десятый.
    for (const [stay, move, dao] of [[routes.stayWarrior, routes.switchWarrior, 9], [routes.stayAlchemist, routes.switchAlchemist, 10]]) {
        assert.deepEqual(move.change, {
            before: { rank: 2, contribution: 750, dao, disciples: 2, items: 10 },
            rank: 0, contribution: 0, dao: 0, disciples: 0, items: 10,
            lostTechniques: ['blazing_fist', 'flame_tempering'], rememberedDao: dao,
            retainedFormations: true, waitForMissions: 5,
        });
        assert.equal(stay.reward.dao, 0);
        assert.equal(move.reward.dao, 84);
        assert.equal(move.reward.dust, stay.reward.dust);
        assert.equal(move.reward.essence, stay.reward.essence);
        assert.equal(stay.cultivation.first, 0);
        assert.ok(move.cultivation.first > 0);
        assert.deepEqual(move.inherited, stay.inherited);
    }
    const { alchemistHunt, stayAlchemist } = routes;
    for (const material of ['dust', 'essence']) {
        const total = alchemistHunt.materials[material] + stayAlchemist.reward[material];
        assert.equal(stayAlchemist.inherited[material], Math.floor(total / 2));
        assert.equal(routes.stayWarrior.inherited[material], 0);
    }
});
