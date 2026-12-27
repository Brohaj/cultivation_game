const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function player(count = 4) {
    const ctx = createContext();
    const g = ctx.run(`
        game.reset();
        game.selectSpiritualRoot('common');
        game.stop();
        Object.assign(game, {realmIndex:9, subLevel:4, years:300, birthYear:0,
            strength:22, spirit:18, luck:12});
        game.prestige.totalRebirths = game.prestige.qualifiedRebirths = 3;
        game.prestige.karmaUpgrades.techSlots = 3;
        game.joinSect('hidden_hermit');
        for (const id of ['basic_breathing', 'stone_meditation', 'iron_body', 'thunder_fist'])
            game.learnTechnique(id);
        for (const id of game.equippedTechniques)
            game.techLevels[id] = TECHNIQUES.find(t => t.id === id).maxLevel;
        game.daoLevel = 28;
        game;
    `);
    if (count < 5) assert.ok(g.unequipTechnique('thunder_fist'));
    if (count < 4) assert.ok(g.unequipTechnique('iron_body'));
    assert.equal(g.getHiddenMastery(), count);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    const next = createContext(ctx.saved());
    next.run('applyLoadedState(loadGame()); game.stop()');
    return next;
}

function recover(ctx) {
    const g = ctx.run('game');
    assert.ok(g.getHiddenRecovery());
    ctx.run('game.realmIndex=9; game.subLevel=3; game.qi=game.qiNeeded(); Math.random=()=>0');
    assert.equal(g.breakthrough().result, 'success');
    assert.equal(g.flags.hiddenRecovery, undefined);
    assert.equal(g.getHiddenAgeFloor(), 0);
}

test('Четыре техники удерживают срок перед повторным откатом до исходной цели, в том числе после загрузки', () => {
    let ctx = player();
    let g = ctx.run('game');
    const original = g.maxAge();
    assert.ok(!g.getDemonSetback().hiddenGuard);
    g._applyDemonSetback();
    const age = g.maxAge();
    assert.ok(age < original);
    assert.equal(g.getHiddenAgeFloor(), 0);
    assert.ok(!g.flags.hiddenGuardUsed);

    ctx = reload(ctx);
    g = ctx.run('game');
    assert.equal(g.getHiddenMastery(), 4);
    g.daoProgress = 123;
    const preview = g.getDemonSetback();
    assert.equal(preview.hiddenGuard, true);
    assert.equal(preview.hiddenGuardMastery, 4);
    assert.equal(preview.maxAge, age);
    assert.equal(preview.hiddenAge, age);
    assert.equal(g.getHiddenAgeFloor(), 0);
    assert.ok(!g.flags.hiddenGuardUsed);
    assert.equal(g.daoProgress, 123);
    g._applyDemonSetback();
    assert.equal(g.daoLevel, 28);
    assert.equal(g.daoProgress, 0);
    assert.ok(g.naturalMaxAge() < age);
    assert.equal(g.maxAge(), age);

    ctx = reload(ctx);
    g = ctx.run('game');
    assert.equal(g.flags.hiddenGuardUsed, true);
    assert.equal(g.getHiddenAgeFloor(), age);
    assert.equal(g.getHiddenRecovery().realm, 9);
    assert.equal(g.getHiddenRecovery().sub, 4);
    assert.ok(g.equipTechnique('thunder_fist'));
    assert.ok(!g.getDemonSetback().hiddenGuard);
    g._applyDemonSetback();
    assert.equal(g.maxAge(), age);
    recover(ctx);
    assert.ok(!g.getDemonSetback().hiddenGuard);
    assert.ok(g.getDemonSetback().maxAge < original);
});

test('Откаты 7.3 → 6.1 → 5.1 переживает герой с четырьмя освоенными техниками, с тремя умирает', () => {
    for (const count of [3, 4]) {
        const ctx = player(count);
        const g = ctx.run('game');
        Object.assign(g, {realmIndex:7, subLevel:3, daoLevel:19, years:2600});
        g._applyDemonSetback();
        assert.equal(g.realmIndex, 6);
        const limit = g.maxAge();
        assert.ok(limit > g.characterAge() + 1);
        g._applyDemonSetback();
        assert.equal(g.realmIndex, 5);
        assert.ok(g.naturalMaxAge() < g.characterAge());
        assert.equal(g.maxAge(), count === 4 ? limit : g.naturalMaxAge());
        ctx.run('Math.random=()=>.99; game.passYear()');
        assert.equal(g.characterAge(), 2601);
        assert.equal(g.gameOver, count === 3);
    }
});

test('Если герой вернулся на исходный подуровень, следующий откат с четырьмя техниками снова первый', () => {
    const ctx = player();
    const g = ctx.run('game');
    g._applyDemonSetback();
    recover(ctx);
    assert.ok(!g.getDemonSetback().hiddenGuard);
    g._applyDemonSetback();
    assert.equal(g.getHiddenAgeFloor(), 0);
    assert.ok(!g.flags.hiddenGuardUsed);
    assert.equal(g.getDemonSetback().hiddenGuard, true);
});

test('На повторном откате учитывается текущее мастерство и точный подуровень цели', () => {
    const ctx = player(3);
    const g = ctx.run('game');
    g._applyDemonSetback();
    assert.equal(g.daoLevel, 27);
    g.realmIndex = 9;
    g.subLevel = 3;
    assert.ok(!g.getDemonSetback().hiddenGuard);
    assert.ok(g.equipTechnique('iron_body'));
    assert.equal(g.getDemonSetback().hiddenGuard, true);
    const age = g.maxAge();
    g._applyDemonSetback();
    assert.equal(g.getHiddenAgeFloor(), age);
    assert.equal(g.getHiddenRecovery().sub, 4);
    assert.equal(g.daoLevel, 27);
});

test('Пять техник могут сработать на первом и на повторном откате, заряд общий с четырьмя', () => {
    for (const count of [4, 5]) {
        const ctx = player(count);
        const g = ctx.run('game');
        if (count === 4) {
            g._applyDemonSetback();
            assert.ok(g.equipTechnique('thunder_fist'));
        }
        const age = g.maxAge();
        assert.equal(g.getDemonSetback().hiddenGuard, true);
        assert.equal(g.getDemonSetback().hiddenGuardMastery, 5);
        g._applyDemonSetback();
        assert.equal(g.getHiddenAgeFloor(), age);
        assert.ok(g.unequipTechnique('thunder_fist'));
        assert.ok(!g.getDemonSetback().hiddenGuard);
        assert.equal(g.getHiddenAgeFloor(), age);
        recover(ctx);
        g._applyDemonSetback();
        assert.ok(!g.getDemonSetback().hiddenGuard);
        assert.equal(g.getHiddenAgeFloor(), 0);
    }
});

test('Уход из Скрытой снимает удержание, а перерождение возвращает право на защиту', () => {
    const ctx = player();
    const g = ctx.run('game');
    g._applyDemonSetback();
    g._applyDemonSetback();
    const age = g.maxAge();
    assert.equal(g.getHiddenAgeFloor(), age);
    assert.ok(g.leaveSect());
    assert.ok(g.maxAge() < age);
    assert.equal(g.flags.hiddenRecovery, undefined);
    assert.equal(g.flags.hiddenGuardUsed, true);
    assert.ok(g.rebirth('peasant', false));
    assert.equal(g.flags.hiddenGuardUsed, undefined);
    assert.equal(g.flags.hiddenRecovery, undefined);
});

test('Весна IV сохраняет собственную защиту при повторном откате с четырьмя и пятью техниками', () => {
    const ctx = player();
    const g = ctx.run('game');
    ctx.run("for (const id of ['home','lake','gift','herd','memory','open','breath']) game._markSpring(id)");
    assert.equal(g.getSpringLevel(), 4);
    for (const count of [4, 4, 5]) {
        if (count === 5) assert.ok(g.equipTechnique('thunder_fist'));
        assert.ok(!g.getDemonSetback().hiddenGuard);
        g._applyDemonSetback();
        assert.ok(g.getHiddenRecovery());
        assert.equal(g.realmIndex, 9);
        assert.equal(g.getHiddenAgeFloor(), 0);
        assert.ok(!g.flags.hiddenGuardUsed);
    }
});

test('Прогноз и подсказка Скрытой отличают второе падение с четырьмя от первой защиты пяти', () => {
    const ctx = player();
    const g = ctx.run('game');
    g.flags.demonFailsafeUsed = true;
    g._applyDemonSetback();
    const labels = () => ctx.run("breakthroughTipRows('tip-failure').map(r=>r.label)");
    assert.ok(labels().includes('Четыре освоенные техники'));
    assert.ok(!labels().includes('Пять освоенных техник'));
    assert.match(ctx.run('_hiddenSectPanel()'), /при новом откате/);
    assert.equal(g.flags.hiddenGuardUsed,undefined);
    g._applyDemonSetback();
    const panel = ctx.run('_hiddenSectPanel()');
    assert.match(panel,/Защита предела жизни уже сработала/);
    assert.ok(panel.includes('предел жизни от '+g.getHiddenAgeFloor()));
    recover(ctx);
    const after=ctx.run('_hiddenSectPanel()');
    assert.doesNotMatch(after,/предел жизни от /);
    assert.match(after,/Защита предела жизни уже сработала/);
});
