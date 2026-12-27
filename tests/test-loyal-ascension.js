const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

const schools = ['jade_purity', 'crimson_flame', 'moon_lake', 'abyss_cult', 'hidden_hermit'];
const id = school => 'loyal_immortal_' + school;

function player() {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g.prestige, {totalRebirths:4, qualifiedRebirths:4, karma:100});
    Object.assign(g, {realmIndex:3, subLevel:1, years:200, birthYear:0, totalBreakthroughs:12});
    g.flags.wonCombat = true;
    g.checkMilestones();
    return {ctx,g};
}

function reload(ctx) {
    const copy = createContext(ctx.saved());
    const g = copy.run('_validateImportedSave(loadGame()); applyLoadedState(loadGame()); game');
    return {ctx:copy,g};
}

function expectAwards(g, ...schools) {
    for (const list of [g.milestones, g.prestige.permanentMilestones]) {
        const awards = Array.from(list).filter(m => m.startsWith('loyal_immortal_'));
        assert.deepEqual(awards.sort(), schools.map(id).sort());
    }
}

function attempt({ctx,g}, subLevel = 4, roll = 0) {
    g.realmIndex = 9;
    g.subLevel = subLevel;
    g.daoLevel = g.getRequiredDaoLevel();
    g.qi = g.qiNeeded();
    const original = ctx.run('Math.random');
    const random = ctx.run('Math');
    random.random = () => roll;
    try { return g.breakthrough().result; }
    finally { random.random = original; }
}

for (const school of schools) {
    test('Верность школе до первого бессмертия · ' + school, () => {
        const p = player();
        const {ctx,g} = p;
        const secret = ctx.run('MILESTONES').find(m => m.id === id(school));
        assert.equal(secret?.tier, 'secret');
        assert.equal(secret.category, 'secret');
        if (school === 'abyss_cult' || school === 'hidden_hermit') {
            // Обычному герою нужно пройти Ядро с Дао другой школы.
            // Гений может вступить в позднюю школу сразу после рождения.
            assert.equal(g.canJoinSect(school), false);
            assert.ok(g.joinSect('jade_purity'));
            g.realmIndex = 7;
            g.checkMilestones();
            assert.ok(g.rebirth('sect_genius', false));
            assert.ok(g.selectSpiritualRoot('common'));
            assert.ok(g.realmIndex < 3);
            assert.equal(g.sect, null);
        }
        assert.ok(g.joinSect(school));
        assert.equal(attempt(p, 3), 'success');
        expectAwards(g);
        assert.equal(attempt(p), 'ascension');
        assert.deepEqual([g.realmIndex, g.subLevel], [10, 1]);
        expectAwards(g, school);
        const loaded = reload(ctx).g;
        loaded.checkMilestones();
        assert.ok(loaded.rebirth('peasant', false));
        expectAwards(loaded, school);
    });
}

test('Загрузка уже бессмертного героя без свидетельства прорыва не выдаёт награду задним числом', () => {
    const {ctx,g} = player();
    assert.ok(g.joinSect('jade_purity'));
    g.realmIndex = 10;
    g.subLevel = 1;
    g.daoLevel = 28;
    ctx.run('saveGame()');
    const loaded = reload(ctx).g;
    loaded.checkMilestones();
    expectAwards(loaded);
});

test('Остановка у Небесного Барьера и провал попытки не дают награды за верность', () => {
    const p = player();
    const {g} = p;
    assert.ok(g.joinSect('jade_purity'));
    g.prestige.karma = 0;
    assert.equal(attempt(p), 'blocked');
    g.prestige.karma = 100;
    assert.equal(attempt(p, 4, .99999), 'fail');
    g.checkMilestones();
    expectAwards(g);
    assert.equal(attempt(p), 'ascension');
    expectAwards(g, 'jade_purity');
});

test('Переход лишает награды обеих школ до перерождения, включая продолжение сохранения', () => {
    const {ctx,g} = player();
    assert.ok(g.joinSect('jade_purity'));
    assert.ok(g.leaveSect());
    assert.ok(g.joinSect('moon_lake'));
    const p = reload(ctx);
    assert.equal(attempt(p), 'ascension');
    expectAwards(p.g);
    assert.ok(p.g.rebirth('peasant', false));
    assert.ok(p.g.selectSpiritualRoot('common'));
    p.g.realmIndex = 3;
    assert.ok(p.g.joinSect('moon_lake'));
    assert.equal(attempt(p), 'ascension');
    expectAwards(p.g, 'moon_lake');
});

test('Смена школы после вознесения не переносит награду. Следующая жизнь позволяет получить вторую', () => {
    const p = player();
    const {g} = p;
    assert.ok(g.joinSect('crimson_flame'));
    assert.equal(attempt(p), 'ascension');
    assert.ok(g.leaveSect());
    assert.ok(g.joinSect('jade_purity'));
    g.checkMilestones();
    expectAwards(g, 'crimson_flame');
    assert.ok(g.rebirth('peasant', false));
    assert.ok(g.selectSpiritualRoot('common'));
    g.realmIndex = 1;
    assert.ok(g.joinSect('jade_purity'));
    assert.equal(attempt(p), 'ascension');
    expectAwards(g, 'crimson_flame', 'jade_purity');
});
