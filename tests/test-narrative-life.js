// Сюжет первой жизни, память одного перерождения и постоянная запись о вознесении.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function reload(saved) {
    const ctx = createContext(saved);
    ctx.run('_validateImportedSave(loadGame())');
    assert.equal(ctx.run('applyLoadedState(loadGame())'), true);
    return ctx;
}

test('У свитка есть одна первая встреча, у каждого нового тела своё вступление', () => {
    const ctx = createContext();
    assert.match(ctx.run('lifeOpeningLines(game).join(" ")'), /красной нитью.*четыре точки.*впервые ощутили ци/);
    const bodies = ctx.run(`
        game.prestige.totalRebirths = 1;
        game.prestige.previousLife = { year: 120, trace: "quiet" };
        game.years = game.birthYear = 141;
        REBIRTH_BODIES.map(body => {
            game.prestige.lastBody = body.id;
            game.realmIndex = body.startRealm || 0;
            const lines = lifeOpeningLines(game);
            return { lines, realm: game.realmIndex && REALMS[game.realmIndex].name, name: body.name };
        })
    `);
    assert.equal(new Set(bodies.map(b => b.lines[1])).size, bodies.length);
    for (const { lines, realm, name } of bodies) {
        assert.ok(lines[0].includes(name));
        assert.match(lines[0], /21 год\./);
        assert.doesNotMatch(lines.join(' '), /впервые ощутили ци|без учителя|undefined/);
        if (realm) assert.ok(lines.at(-1).includes(realm));
    }
});

test('Пять исходов у водопада оставляют разные следы у дерева, даже после загрузки', () => {
    const dreams = new Set(), memories = new Set();
    for (const trace of ['true_name', 'gift', 'fight', 'escaped', 'waited']) {
        let ctx = createContext();
        ctx.run(`
            game.selectSpiritualRoot('common');
            game.flags.fox_caravan_outcome = '${trace}';
            game.years = 180; game.realmIndex = game._maxRealmThisLife = 4;
            game.rebirth('peasant', false);
        `);
        assert.deepEqual(ctx.saved().prestige.previousLife, { year: 180, trace });
        ctx = reload(ctx.saved());
        dreams.add(ctx.run('lifeOpeningLines(game)[2]'));
        assert.equal(ctx.run("const tree = EVENTS.find(e => e.id === 'rebirth_dejavu'); tree.condition(game)"), true);
        memories.add(ctx.run('tree.effect(game)'));
        assert.equal(ctx.run('tree.condition(game)'), false);
        ctx.run("game.selectSpiritualRoot('common'); game.realmIndex = game._maxRealmThisLife = 4; game.rebirth('peasant', false)");
        assert.equal(ctx.saved().prestige.previousLife.trace, 'quiet');
    }
    assert.equal(dreams.size, 5);
    assert.equal(memories.size, 5);
});

test('Прорывы до конца демо дают по одной сцене. Первый финал переживает новое рождение', () => {
    let ctx = createContext();
    ctx.run(`
        const lines = [];
        addLog = t => lines.push(t);
        game.selectSpiritualRoot('common');
        game.years = 60;
        game.prestige.totalRebirths = game.prestige.qualifiedRebirths = 1;
        game.prestige.karma = 50;
        game.getBreakthroughChance = () => 1;
        game.flags.discipleLetterAuthorName = 'Ли Юнь';
        function advance() {
            lines.length = 0;
            game.daoLevel = game.getRequiredDaoLevel();
            game.qi = game.qiNeeded();
            const result = game.breakthrough().result;
            const scene = v2GetBreakthroughLore(game.realmIndex, game.subLevel);
            return { result, scene, matches: lines.filter(line => line.includes(scene.title)).length };
        }
    `);
    const scenes = new Set();
    for (let i = 1; i <= 40; i++) {
        if (i === 5) ctx.run('game.joinSect("jade_purity")');
        if (i === 40) {
            assert.equal(ctx.run('game.getRequiredDaoLevel()'), 28);
            assert.equal(ctx.run('game.qi = game.qiNeeded(); game.breakthrough().result'), 'blocked');
            assert.equal(ctx.saved().prestige.firstAscension, null);
        }
        const { result, scene, matches } = ctx.run('advance()');
        assert.equal(result, scene.kind);
        assert.equal(matches, 1, scene.title);
        scenes.add(scene.text);
    }
    assert.equal(scenes.size, 40);
    const first = ctx.saved().prestige.firstAscension;
    assert.equal(first.life, 2);
    assert.equal(first.year, 60);
    assert.match(first.keepsake, /Ли Юнь/);
    ctx = reload(ctx.saved());
    ctx.run(`
        game.flags.discipleLetterAuthorName = 'Другое имя';
        game.years++;
        const later = [];
        addLog = t => later.push(t);
        recordBreakthroughScene(game);
    `);
    assert.equal(ctx.run('later.length'), 1);
    assert.match(ctx.run('later[0]'), /знакомый счёт/);
    ctx.run("game.rebirth('peasant', false)");
    assert.deepEqual(ctx.saved().prestige.firstAscension, first);
    ctx.run('game.reset()');
    assert.equal(ctx.run('game.prestige.firstAscension'), null);
    assert.equal(ctx.run('game.prestige.previousLife'), null);
});

test('Пять сект оставляют разные воспоминания. Для старого профиля предусмотрена нейтральная сцена', () => {
    const ctx = createContext();
    assert.equal(ctx.run('new Set(SECTS.map(sect => ascensionKeepsake({flags: {}, sect}))).size'), 5);
    ctx.run("game.selectSpiritualRoot('common'); game.prestige.totalRebirths = 2; saveGame()");
    const saved = ctx.saved();
    for (const key of ['previousLife', 'firstAscension', 'lastNineSunsYear']) delete saved.prestige[key];
    const restored = reload(saved);
    assert.doesNotMatch(restored.run('lifeOpeningLines(game).join(" ")'), /впервые ощутили ци|undefined|Между жизнями/);
    assert.equal(restored.run('game.prestige.firstAscension'), null);
    saved.prestige.previousLife = { year: 0, trace: 'unknown' };
    assert.throws(() => reload(saved), /previousLife/);
    delete saved.prestige.previousLife;
    saved.prestige.firstAscension = { year: 0, life: 1, keepsake: [] };
    assert.throws(() => reload(saved), /firstAscension/);
});

test('Счётные награды согласованы с числом и знаком', () => {
    const ctx = createContext();
    assert.equal(ctx.run('formatCountedReward(-21, "stones")'), '−21 камень');
    assert.equal(ctx.run('formatCountedReward(12, "pills")'), '+12 пилюль');
    assert.equal(ctx.run('formatCountedReward(2, "scrolls")'), '+2 свитка');
    assert.equal(ctx.run('countedResource(111, "years")'), '111 лет');
});
