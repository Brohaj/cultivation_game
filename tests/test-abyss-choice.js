const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function hero(setup = '') {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        Object.assign(game, { realmIndex:7, subLevel:1, years:800, birthYear:600,
            strength:22, spirit:18, luck:12 });
        game.prestige.totalRebirths=game.prestige.qualifiedRebirths=3;
        game.joinSect('abyss_cult'); game.daoLevel=17;
        game.flags.demonFailsafeUsed=true; game.daoProgress=33;
        game.qi=game.qiNeeded();
        ${setup}
    `);
    return ctx;
}

function read(ctx, expression) {
    return JSON.parse(ctx.run('JSON.stringify(' + expression + ')'));
}

function encounter(ctx) {
    return ctx.run(`{
        const rolls=[.999999,0];
        Math.random=()=>rolls.shift()??0;
        game.qi=game.qiNeeded();
        game.breakthrough().result;
    }`);
}

test('Первая встреча в Культе расходует защиту, а решение появляется только при угрозе реального отката', () => {
    const ctx = hero('delete game.flags.demonFailsafeUsed;');
    assert.equal(encounter(ctx), 'fail');
    assert.equal(ctx.run('game.flags.demonFailsafeUsed'), true);
    assert.equal(ctx.run('game.flags.abyssDemonChoice'), undefined);
    assert.equal(encounter(ctx), 'abyssChoice');
    assert.deepEqual(read(ctx,'[game.flags.abyssDemonChoice,game.flags.breakthroughFails[7],game._paused]'),
        ['pending',2,true]);
    assert.equal(ctx.run('game.resolveAbyssChoice("unknown")'), false);
    assert.equal(ctx.run('game.flags.abyssDemonChoice'), 'pending');
    assert.equal(ctx.run('game.resolveAbyssChoice("accepted")'), true);
    assert.equal(ctx.run('game.resolveAbyssChoice("suppressed")'), false);
    assert.equal(encounter(ctx), 'demon');
    assert.equal(ctx.run('game.realmIndex'), 5);
});

test('Принятие отменяет потери от демона, обычный провал и расход духовной пилюли сохраняются', () => {
    const ctx = hero("game.prestige.lastBody='demon_heir';game.flags._pillBreakthroughBonus=.25;");
    assert.equal(encounter(ctx), 'abyssChoice');
    const before = ctx.run("game.getEffectiveDemonChance()");
    assert.ok(before > 0);
    assert.equal(ctx.run("game.resolveAbyssChoice('accepted')"), true);
    assert.equal(ctx.run('game.getEffectiveDemonChance()'), before * .60);
    assert.deepEqual(read(ctx,'[game.realmIndex,game.subLevel,game.qi,game.daoLevel,game.daoProgress,game.strength,game.spirit,game.luck]'),
        [7,1,0,17,0,21,17,12]);
    assert.equal(ctx.run('game.flags._pillBreakthroughBonus'), undefined);
    assert.equal(ctx.run('game.flags.survivedDemon'), undefined);
    assert.equal(encounter(ctx), 'demon');
    assert.deepEqual(read(ctx, '[game.strength,game.spirit,game.luck]'), [10,8,6]);
});

test('Подавление применяет откат один раз, сохраняя купленные места и технику долголетия', () => {
    // Удержание ци в этом комплекте спасает от снижения характеристик за сам провал.
    for (const [body,strength] of [['peasant',18],['demon_heir',11]]) {
        const ctx = hero(`
            game.prestige.lastBody='${body}';game.birthYear=0;game.years=1800;
            game.prestige.karmaUpgrades.techSlots=4;
            game.equippedTechniques=['basic_breathing','iron_body','thunder_fist','void_perception','stone_meditation','wood_rejuvenation'];
            game.techniques=[...game.equippedTechniques];game.techLevels.wood_rejuvenation=10;
        `);
        assert.equal(encounter(ctx), 'abyssChoice');
        const preview = read(ctx,'game.getDemonSetback()');
        assert.equal(preview.strength, strength);
        // На 5.1 предел без техники — 1575 лет, а с ней герой переживает откат.
        assert.equal(preview.maxAge, Math.floor(1575 * 1.45));
        assert.equal(ctx.run('game.resolveAbyssChoice("suppressed")'), true);
        assert.deepEqual(read(ctx, '[game.realmIndex,game.subLevel,game.qi,game.daoLevel,game.strength,game.spirit,game.luck,game.maxAge(),game.equippedTechniques.length]'),
            [5,1,0,16,preview.strength,preview.spirit,preview.luck,preview.maxAge,6]);
        assert.equal(ctx.run('game.flags.survivedDemon'), true);
        assert.ok(ctx.run('game.maxAge(0) <= game.characterAge()'));
        assert.equal(ctx.run('game.resolveAbyssChoice("accepted")'), false);
        ctx.run('game.passYear()');
        assert.equal(ctx.run('game.gameOver'), false);
    }
});

test('Снижение риска всегда идёт после плоской защиты, выход из Культа не отменяет цену и не даёт нового выбора', () => {
    const ctx = hero('game.selectedFormations=["wardCircle"]; game.formations.wardCircle=2;');
    assert.equal(encounter(ctx), 'abyssChoice');
    assert.equal(ctx.run('game.resolveAbyssChoice("accepted")'), true);
    assert.equal(ctx.run('game.getEffectiveDemonChance()'), ctx.run('(game.getDemonChance()-.025)*.60'));
    const raw = ctx.run('game.getDemonChance()');
    ctx.run('game.bodyLegacy={combatPower:10}');
    assert.equal(ctx.run('game.getDemonChance()'), raw + .05);
    assert.equal(ctx.run('game.getEffectiveDemonChance()'), (raw + .05 - .025) * .60);
    ctx.run('game.bodyLegacy=null');
    assert.equal(ctx.run('game.getEffectiveDemonChance(1)'), 0);
    assert.equal(ctx.run('game.leaveSect()'), true);
    assert.equal(ctx.run('game.getEffectiveDemonChance()'), ctx.run('Math.max(0,game.getDemonChance()-game.getDemonProtection())*.60'));
    const price = ctx.run('game.calculateKarma(false)');
    assert.equal(ctx.run('game.flags.abyssDemonChoice'), 'accepted');
    assert.equal(price, ctx.run('delete game.flags.abyssDemonChoice;Math.floor(game.calculateKarma(false)*3/5)'));
    assert.equal(ctx.run('game.flags.abyssDemonChoice="accepted";game.joinSect("abyss_cult")'),false);
    assert.ok(ctx.run("game.joinSect('jade_purity')"));
    ctx.run('game.daoLevel=17');
    assert.equal(encounter(ctx), 'demon');
});

test('Цена применяется к итоговой карме после семени и естественной смерти, повторная загрузка не берёт её дважды', () => {
    for (const natural of [false,true]) {
        const ctx = hero('game.prestige.lastBody="demon_heir";game.flags.ancient_tree_seed=true;game.flags.dao_tree_seed=true;');
        assert.equal(encounter(ctx), 'abyssChoice');
        ctx.run('game.checkMilestones()');
        const full = ctx.run(`game.calculateKarma(${natural})`);
        assert.ok(full>0);
        const price = Math.floor(full*3/5);
        ctx.run('game.resolveAbyssChoice("accepted"); game.prestige.karma=100;');
        assert.ok(ctx.run('game.willTaintSoul()'));
        assert.equal(ctx.run('game.isSoulTainted()'), false);
        assert.equal(ctx.run(`game.beginRebirth(${natural}).karmaEarned`), price);
        assert.equal(ctx.saved().prestige.soulTainted, true);
        const reloaded = createContext(ctx.saved());
        reloaded.run('applyLoadedState(loadGame())');
        assert.equal(reloaded.run(`game.beginRebirth(${!natural}).karmaEarned`), price);
        assert.equal(reloaded.run('game.prestige.karma'), 100+price);
        assert.equal(reloaded.run('game.rebirth("peasant",false)'), true);
        assert.equal(reloaded.run('game.flags.abyssDemonChoice'), undefined);
        assert.equal(reloaded.run('game.flags.abyssResume'), undefined);
        assert.equal(reloaded.run('game.isSoulTainted()'), true);
    }
});

test('Импорт закрытой жизни восстанавливает скверну за сделку даже из старой записи без метки', () => {
    const ctx = hero();
    assert.equal(encounter(ctx), 'abyssChoice');
    assert.ok(ctx.run("game.resolveAbyssChoice('accepted')"));
    ctx.run('game.beginRebirth(false)');
    const closed = ctx.saved();
    const old = structuredClone(closed);
    delete old.prestige.soulTainted;
    for (const saved of [closed,old]) {
        const target = hero();
        assert.ok(target.run(`importSave(${JSON.stringify(JSON.stringify(saved))})`));
        assert.ok(target.run("game.isSoulTainted() && game.flags.abyssDemonChoice === 'accepted'"));
        assert.ok(target.run("game.rebirth('peasant', false)"));
        assert.ok(target.run('game.isSoulTainted()'));
        assert.equal(target.run('game.prestige.karma'), closed.prestige.karma);
    }
});

test('Сделка оскверняет душу после ухода из Культа. Повторное рассеивание не снимает скверну', () => {
    const ctx = hero();
    assert.equal(encounter(ctx), 'abyssChoice');
    assert.ok(ctx.run("game.resolveAbyssChoice('accepted') && game.leaveSect()"));
    assert.ok(ctx.run("game.joinSect('jade_purity') && game.willTaintSoul()"));
    assert.ok(ctx.run("game.rebirth('peasant', false)"));
    assert.ok(ctx.run('game.isSoulTainted()'));
    assert.ok(ctx.run(`game.selectSpiritualRoot('common'); game.realmIndex=4; game.years+=180;
        game.rebirth('peasant', false)`));
    assert.ok(ctx.run('game.isSoulTainted()'));
    assert.equal(ctx.run('game.getMaxTechSlots()'), 1);
    ctx.run('game.reset()');
    assert.equal(ctx.run('game.isSoulTainted()'), false);
});

test('Откат после достижения 10.1 не возвращает долг. Поглощение и подавление не создают долг', () => {
    for (const action of ['accepted', 'suppressed', 'devoured']) {
        const ctx = hero();
        assert.equal(encounter(ctx), 'abyssChoice');
        assert.ok(ctx.run(`game.resolveAbyssChoice('${action}')`));
        if (action === 'accepted') {
            assert.equal(ctx.run('game.realmIndex=10;game.willTaintSoul()'), false);
            assert.equal(ctx.run('game._maxRealmThisLife=10;game.realmIndex=7;game.willTaintSoul()'), false);
        }
        assert.equal(ctx.run('game.willTaintSoul()'), false);
        assert.ok(ctx.run("game.rebirth('peasant', true)"));
        assert.equal(ctx.run('game.isSoulTainted()'), false);
    }
});

test('При скверне первая защита срабатывает. Следующая встреча ведёт к откату, после ритуала снова доступна сделка', () => {
    const ctx = hero('game.prestige.soulTainted=true;delete game.flags.demonFailsafeUsed;');
    assert.equal(encounter(ctx), 'fail');
    assert.equal(ctx.run('game.flags.demonFailsafeUsed'), true);
    assert.equal(encounter(ctx), 'demon');
    assert.equal(ctx.run('game.realmIndex'), 5);
    assert.ok(ctx.run("game.prestige.karma=game.getSoulCleansing().karma.cost;game.cleanseSoul('karma')"));
    assert.equal(encounter(ctx), 'abyssChoice');
    assert.ok(ctx.run("game.resolveAbyssChoice('accepted')"));
    assert.ok(ctx.run('game.willTaintSoul()'));
});

test('Ожидание решения переживает сохранение и блокирует повторные действия. Исходная ручная пауза сохраняется', () => {
    for (const paused of [false,true]) {
        const ctx = hero(paused ? 'game.pause()' : 'game.start()');
        assert.equal(encounter(ctx), 'abyssChoice');
        const reloaded = createContext(ctx.saved());
        reloaded.run('applyLoadedState(loadGame()); resumeLoadedGame()');
        assert.deepEqual(read(reloaded,'[game.flags.abyssDemonChoice,game.flags.abyssResume,game._paused,game.yearTimer]'),
            ['pending',!paused,true,null]);
        assert.equal(reloaded.run('game.leaveSect()'), false);
        assert.equal(reloaded.run('game.beginRebirth(false)'), null);
        assert.equal(reloaded.run('game.rebirth("peasant",false)'), false);
        assert.equal(reloaded.run('game.qi=game.qiNeeded();game.breakthrough().result'), 'none');
        reloaded.run('game.start();game.tick();game.passYear()');
        assert.deepEqual(read(reloaded,'[game.years,game.flags.breakthroughFails[7],game._paused,game.yearTimer]'),
            [800,1,true,null]);
        assert.equal(reloaded.run('game.resolveAbyssChoice("accepted")'), true);
        assert.equal(reloaded.run('game._paused'), paused);
        assert.equal(reloaded.run('!!game.yearTimer'), !paused);
        assert.equal(reloaded.run('game.flags.abyssResume'), undefined);
    }
});

test('Вне Культа, в закрытой жизни и при полной защите нет сделки с демоном', () => {
    const ordinary = hero("game.leaveSect();game.joinSect('jade_purity');game.daoLevel=17;");
    assert.equal(encounter(ordinary), 'demon');
    assert.equal(ordinary.run('game.flags.abyssDemonChoice'), undefined);
    const safe = hero('game.formations.wardCircle=16;game.selectedFormations=["wardCircle"];game.getDemonChance=()=>.25;');
    assert.equal(encounter(safe), 'fail');
    assert.equal(safe.run('game.flags.abyssDemonChoice'), undefined);
    for (const closed of ['game.gameOver=true;','game.pendingRebirth={};']) {
        const ctx = hero();
        assert.equal(encounter(ctx),'abyssChoice');
        ctx.run(closed);
        for (const choice of ['accepted','suppressed']) {
            assert.equal(ctx.run(`game.resolveAbyssChoice("${choice}")`),false);
        }
        assert.equal(ctx.run('game.flags.abyssDemonChoice'),'pending');
    }
});

test('Некорректное решение или невозможная незавершённая встреча отклоняются до смены профиля', () => {
    const ctx = hero();
    assert.equal(encounter(ctx),'abyssChoice');
    const current = ctx.saved();
    const target = hero('game.stones=987;game.start();saveGame()');
    for (const corrupt of [
        d=>d.flags.abyssDemonChoice='unknown', d=>d.flags.abyssDemonChoice='accepted',
        d=>d.prestige.soulTainted=true, d=>d.prestige.soulTainted='false',
        d=>delete d.flags.abyssResume, d=>d.flags.abyssResume=1, d=>d.flags.demonFailsafeUsed=false,
        d=>d.paused=false, d=>d.gameOver=true, d=>d.pendingRebirth={},
        d=>d.sect.id='jade_purity', d=>d.spiritualRoot=null, d=>d.realmIndex=2
    ]) {
        const bad = structuredClone(current);
        corrupt(bad);
        assert.equal(target.run(`importSave(${JSON.stringify(JSON.stringify(bad))})`),false);
        assert.equal(target.run('game.stones'),987);
        assert.equal(target.run('!!game.tickTimer && !game._paused'),true);
    }
    assert.equal(target.run(`importSave(${JSON.stringify(JSON.stringify(current))})`),true);
    assert.equal(target.run('game._paused && !game.yearTimer'),true);
    assert.equal(target.run('game.resolveAbyssChoice("suppressed")'),true);
    assert.equal(target.run('game.leaveSect()'),true);
    target.run('saveGame()');
    const reloaded = createContext(target.saved());
    assert.equal(reloaded.run('applyLoadedState(loadGame()); game.flags.abyssDemonChoice'),'suppressed');
    assert.equal(reloaded.run('game.resolveAbyssChoice("accepted")'),false);
    assert.equal(reloaded.run('game.joinSect("abyss_cult")'),false);
    assert.ok(reloaded.run("game.joinSect('jade_purity')"));
    reloaded.run('game.daoLevel=17');
    assert.equal(encounter(reloaded),'demon');
});
