const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function ready(sect = null, wins = 50) {
    const ctx = createContext();
    ctx.run(`game.reset(); game.selectSpiritualRoot('common'); game.stones=10000;
        game.realmIndex=7; game.years=100; game.birthYear=0; game.qi=0;
        game.prestige.totalRebirths=3; game.milestones.push('win_combat','ten_breakthroughs');
        Math.random=()=>.75; game.getCombatPower=()=>10000;`);
    if (wins) ctx.run(`game.prestige.expeditionsCompleted=${wins}; game.checkMilestones();`);
    if (sect) assert.equal(ctx.run(`game.joinSect('${sect}')`), true);
    return ctx;
}

function reload(data) {
    const ctx = createContext(data);
    assert.equal(ctx.run('applyLoadedState(loadGame())'), true);
    return ctx;
}

function depart(ctx) {
    assert.equal(ctx.run("game.startExpedition('spirit_forest')"), true);
}

test('До 50 побед медитация в пути приостановлена, а ручная тренировка доступна с первого похода', () => {
    const ctx = ready('jade_purity', 0);
    assert.equal(ctx.run('game.prestige.expeditionsCompleted'), 0);
    assert.equal(ctx.run('game.hasExpeditionPractice()'), false);
    depart(ctx);
    assert.equal(ctx.run('game.expedition.autoPractice'), false);
    ctx.run('game.tick(); saveGame()');
    const loaded = reload(ctx.saved());
    assert.equal(loaded.run('game.currentActivity'), 'meditation');
    assert.equal(loaded.run('game.expedition.autoPractice'), false);
    assert.equal(loaded.run('game.qi'), 0);
    assert.equal(loaded.run('game.daoProgress'), 0);
    assert.equal(loaded.run('game.prestige.expeditionsCompleted'), 0);
    loaded.run("game.setActivity('dao'); game.tick()");
    assert.ok(loaded.run('game.daoProgress') > 0);
    assert.equal(loaded.run('game._completeExpedition(); game.currentActivity'), 'dao');
    assert.equal(loaded.run('game.prestige.expeditionsCompleted'), 1);
});

test('Успехи суммируются между жизнями, провал и загрузка не добавляют побед. Награда остаётся до новой игры', () => {
    const ctx = ready(null, 48);
    depart(ctx);
    ctx.run('game._completeExpedition()');
    assert.equal(ctx.run('game.prestige.expeditionsCompleted'), 49);
    assert.equal(ctx.run('game.rebirth("peasant", false)'), true);
    const next = reload(ctx.saved());
    assert.equal(next.run('Object.keys(game.expeditionCompletions).length'), 0);
    assert.equal(next.run('game.prestige.expeditionsCompleted'), 49);
    next.run("game.selectSpiritualRoot('common'); game.stones=100; Math.random=()=>.75");
    depart(next);
    next.run('game._failExpedition()');
    assert.equal(next.run('game.prestige.expeditionsCompleted'), 49);
    assert.equal(next.run('game.hasExpeditionPractice()'), false);
    assert.equal(next.run('game.prestige.permanentMilestones.includes("seasoned_traveler")'), false);
    depart(next);
    assert.equal(next.run('game.currentActivity'), 'meditation');
    next.run('game.years+=game.getAdjustedExpeditionDuration(); game.tickExpedition(); game.tickExpedition(); saveGame()');
    assert.equal(next.run('game.milestones.includes("seasoned_traveler")'), true);
    const loaded = reload(next.saved());
    assert.equal(loaded.run('game.prestige.expeditionsCompleted'), 50);
    assert.equal(loaded.run('game.prestige.permanentMilestones.filter(id=>id==="seasoned_traveler").length'), 1);
    assert.equal(loaded.run('game.hasExpeditionPractice()'), true);
    assert.equal(loaded.run('game.currentActivity'), 'meditation');
    assert.equal(loaded.run('game.rebirth("peasant", true)'), true);
    loaded.run("game.selectSpiritualRoot('common'); game.stones=100");
    depart(loaded);
    assert.equal(loaded.run('game.currentActivity'), 'body');
    assert.equal(loaded.run('game.expedition.autoPractice'), true);
    loaded.run('game.reset(false)');
    assert.equal(loaded.run('game.prestige.expeditionsCompleted'), 0);
    assert.equal(loaded.run('game.hasExpeditionPractice()'), false);
});

test('Пятидесятая победа открывает автопрактику уже для немедленного повтора Воина', () => {
    const ctx = ready('jade_purity', 49);
    ctx.run("game.prestige.lastBody='wandering_warrior'; game.prestige.bodyAscensions.wandering_warrior=3;");
    depart(ctx);
    assert.equal(ctx.run('game.currentActivity'), 'meditation');
    ctx.run('game._completeExpedition()');
    assert.equal(ctx.run('game.prestige.expeditionsCompleted'), 50);
    assert.equal(ctx.run('game.expedition.autoPractice'), true);
    assert.equal(ctx.run('game.currentActivity'), 'dao');
    ctx.run('game._autoExpeditionEnabled=false; game._completeExpedition()');
    assert.equal(ctx.run('game.prestige.expeditionsCompleted'), 51);
    assert.equal(ctx.run('game.currentActivity'), 'meditation');
});

test('«Опытный странник» даёт автопрактику без прибавки кармы за число и ранг достижений', () => {
    const ctx = ready(null, 0);
    // В первой жизни пятая обычная награда повышает базу. Позже при большой базе заметен даже 1%.
    ctx.run('game.realmIndex=14; game.subLevel=4');
    for (const lives of [0, 1]) {
        ctx.run(`game.prestige.totalRebirths=${lives}; game.milestones=[]`);
        if (!lives) ctx.run('game.milestones.push("first_qi","five_breakthroughs","first_break","realm_2")');
        const karma = ctx.run('game.calculateKarma(false)');
        assert.equal(ctx.run('game.milestones.push("seasoned_traveler"); game.calculateKarma(false)'), karma);
        assert.ok(ctx.run('game.milestones.pop(); game.milestones.push("first_expedition"); game.calculateKarma(false)') > karma);
    }
    // 45 × 140 / 100 = 63. При умножении на 1.4 с округлением вниз в JS теряется одна карма.
    ctx.run(`game.realmIndex=7; game.subLevel=1; game.years=6500; game.prestige.totalRebirths=0;
        game.milestones=MILESTONES.filter(m=>!m.unlock && ['bronze','silver','gold'].includes(m.tier))
            .slice(0,40).map(m=>m.id);
        game.milestones.push("seasoned_traveler")`);
    assert.equal(ctx.run('game.calculateKarma(false)'), 45);
    assert.equal(ctx.run('game.prestige.totalRebirths=1; game.getMilestoneKarma().percent'), 40);
    assert.equal(ctx.run('game.calculateKarma(false)'), 63);
});

test('Купленное расписание работает до «Опытного странника», ручной выбор отменяет его', () => {
    const ctx = ready('jade_purity', 0);
    ctx.run("game.daoLevel=game.getRequiredDaoLevel(); game.prestige.karmaUpgrades.practiceSchedule=1; game.setPracticePlan('luck',100)");
    depart(ctx);
    assert.equal(ctx.run('game.currentActivity'), 'fate');
    assert.equal(ctx.run('game.expedition.autoPractice'), false);
    ctx.run('saveGame()');
    const loaded = reload(ctx.saved());
    assert.equal(loaded.run('game.currentActivity'), 'fate');
    assert.equal(loaded.run("game.setActivity('body'); game._completeExpedition(); game.currentActivity"), 'body');
    assert.equal(loaded.run('game.practicePlan.enabled'), false);
    assert.equal(loaded.run('game.hasExpeditionPractice()'), false);
});

test('Старое сохранение восстанавливает сумму побед локаций один раз и убирает незаработанную автопрактику', () => {
    const ctx = ready('jade_purity', 0);
    depart(ctx);
    ctx.run('saveGame()');
    const old = ctx.saved();
    delete old.prestige.expeditionsCompleted;
    old.expeditionCompletions = { spirit_forest: 25, beast_cave: 24 };
    old.expedition.autoPractice = true;
    old.currentActivity = 'dao';
    const loaded = reload(old);
    assert.equal(loaded.run('game.prestige.expeditionsCompleted'), 49);
    assert.equal(loaded.run('game.currentActivity'), 'meditation');
    assert.equal(loaded.run('game.expedition.autoPractice'), false);
    loaded.run('saveGame()');
    const again = reload(loaded.saved());
    assert.equal(again.run('game.prestige.expeditionsCompleted'), 49);
    assert.equal(again.run('game.hasExpeditionPractice()'), false);
    const manual = structuredClone(old);
    delete manual.expedition.autoPractice;
    assert.equal(reload(manual).run('game.currentActivity'), 'dao');
    manual.currentActivity = 'meditation';
    assert.equal(reload(manual).run('game.currentActivity'), 'meditation');
    old.expeditionCompletions.beast_cave++;
    const earned = reload(old);
    assert.equal(earned.run('game.prestige.expeditionsCompleted'), 50);
    assert.equal(earned.run('game.hasExpeditionPractice()'), true);
    assert.equal(earned.run('game.currentActivity'), 'dao');
    assert.equal(earned.run('game.expedition.autoPractice'), true);
});

for (const [sect, activity] of [[null, 'body'], ['jade_purity', 'dao'], ['moon_lake', 'dao'],
    ['crimson_flame', 'body'], ['abyss_cult', 'body'], ['hidden_hermit', 'body']]) {
    test(`Поход с медитации — ${sect || 'без секты'} выбирает ${activity} и возвращает медитацию`, () => {
        const ctx = ready(sect);
        depart(ctx);
        assert.equal(ctx.run('game.currentActivity'), activity);
        assert.equal(ctx.run('game.expedition.autoPractice'), true);
        const stat = activity === 'body' ? 'strength' : 'spirit';
        const expected = ctx.run(`game.statXpPerTick('${stat}') / TICK_RATE`);
        ctx.run('game.tick();');
        assert.ok(Math.abs(ctx.run(`game.activityXP.${stat}`) - expected) < 1e-8);
        assert.equal(ctx.run('game.qi'), 0);
        assert.equal(ctx.run('game.daoProgress > 0'), !!sect);
        ctx.run('game.years += game.getAdjustedExpeditionDuration(); game.tickExpedition();');
        assert.equal(ctx.run('game.expedition'), null);
        assert.equal(ctx.run('game.currentActivity'), 'meditation');
    });
}

test('Провал возвращает медитацию, но не отменяет заработанный на тренировке опыт', () => {
    const ctx = ready();
    depart(ctx);
    ctx.run('game.tick(); game.getExpeditionFailChance=()=>1; game.tickExpedition();');
    assert.equal(ctx.run('game.currentActivity'), 'meditation');
    assert.equal(ctx.run('game.qi'), 0);
    assert.equal(ctx.run('game.expedition'), null);
    assert.ok(ctx.run('game.activityXP.strength') > 0);
});

test('Начатая вручную тренировка не прерывается. Автоматический выбор следует смене школы', () => {
    const ctx = ready('jade_purity');
    ctx.run("game.setActivity('fate')");
    depart(ctx);
    assert.equal(ctx.run("game.leaveSect(); game.currentActivity"), 'fate');
    assert.equal(ctx.run('game._completeExpedition(); game.currentActivity'), 'fate');
    ctx.run("game.setActivity('meditation')");
    depart(ctx);
    assert.equal(ctx.run("game.joinSect('jade_purity')"), false);
    assert.equal(ctx.run("game.joinSect('moon_lake') && game.currentActivity"), 'dao');
    assert.equal(ctx.run('game.leaveSect()'), false);
    assert.equal(ctx.run('game.currentActivity'), 'dao');
    assert.equal(ctx.run('game._failExpedition(); game.currentActivity'), 'meditation');

    const reverse = ready('moon_lake');
    depart(reverse);
    assert.equal(reverse.run('game.leaveSect() && game.currentActivity'), 'body');
    assert.equal(reverse.run("game.joinSect('jade_purity') && game.currentActivity"), 'dao');
    assert.equal(reverse.run('game._failExpedition(); game.currentActivity'), 'meditation');
});

test('При повторном выборе того же занятия игрок сохраняет его через перезагрузку и смену секты', () => {
    const ctx = ready('jade_purity');
    depart(ctx);
    ctx.run("game.setActivity('dao')");
    const loaded = reload(ctx.saved());
    assert.equal(loaded.run('game.expedition.autoPractice'), false);
    assert.equal(loaded.run('game.leaveSect(); game.currentActivity'), 'dao');
    assert.equal(loaded.run('game._completeExpedition(); game.currentActivity'), 'dao');
});

test('Ручное включение медитации в пути не превращается в автопрактику при загрузке', () => {
    const ctx = ready();
    depart(ctx);
    ctx.run("game.setActivity('meditation')");
    const loaded = reload(ctx.saved());
    assert.equal(loaded.run('game.tick(); game.currentActivity'), 'meditation');
    assert.equal(loaded.run('game.qi'), 0);
    assert.equal(loaded.run('game.expedition.autoPractice'), false);
});

test('У «Опытного странника» без старого флага автопрактики медитация включает тренировку, ручной выбор остаётся', () => {
    const ctx = ready('jade_purity');
    depart(ctx);
    ctx.run('saveGame()');
    const old = ctx.saved();
    delete old.expedition.autoPractice;
    old.currentActivity = 'meditation';
    const auto = reload(old);
    assert.equal(auto.run('game.currentActivity'), 'dao');
    assert.equal(auto.run('game._failExpedition(); game.currentActivity'), 'meditation');
    old.currentActivity = 'body';
    const manual = reload(old);
    assert.equal(manual.run('game._failExpedition(); game.currentActivity'), 'body');
});

test('Расписание имеет приоритет при старте и в походе, после награды сразу пересчитывает цель', () => {
    const ctx = ready('jade_purity');
    ctx.run("game.daoLevel=game.getRequiredDaoLevel(); game.prestige.karmaUpgrades.practiceSchedule=1; game.setPracticePlan('luck',100)");
    assert.equal(ctx.run('game.currentActivity'), 'meditation');
    depart(ctx);
    assert.equal(ctx.run('game.currentActivity'), 'fate');
    assert.equal(ctx.run('game._completeExpedition(); game.currentActivity'), 'meditation');
    ctx.run('game.stopPracticePlan()');
    depart(ctx);
    assert.equal(ctx.run("game.setPracticePlan('spirit',100); game.currentActivity"), 'dao');
    const loaded = reload(ctx.saved());
    assert.equal(loaded.run('game.expedition.autoPractice'), false);
    assert.equal(loaded.run("game.setActivity('dao'); game._failExpedition(); game.currentActivity"), 'dao');
    assert.equal(loaded.run('game.practicePlan.enabled'), false);
});

test('Автоповтор сохраняет тренировку, после последнего похода возвращает медитацию или ручной выбор', () => {
    for (const manual of [true, false]) {
        const ctx = ready('jade_purity');
        ctx.run("game.prestige.lastBody='wandering_warrior'; game.prestige.bodyAscensions.wandering_warrior=3;");
        depart(ctx);
        if (manual) ctx.run("game.setActivity('dao')");
        ctx.run('game._completeExpedition()');
        assert.equal(ctx.run('game.expedition.autoPractice'), !manual);
        assert.equal(ctx.run('game.currentActivity'), 'dao');
        ctx.run('game._autoExpeditionEnabled=false; game._completeExpedition()');
        assert.equal(ctx.run('game.expedition'), null);
        assert.equal(ctx.run('game.currentActivity'), manual ? 'dao' : 'meditation');
    }
});

test('Загрузка паузы и фон не создают время. Смерть прерывает поход без награды и переноса занятия', () => {
    const ctx = ready();
    ctx.run('game.pause()');
    depart(ctx);
    ctx.run('saveGame()');
    const loaded = reload(ctx.saved());
    loaded.run('game._startVisibilityHandler(); game._visHandler(); game.tickExpedition()');
    assert.equal(loaded.run('game._paused'), true);
    assert.equal(loaded.run('game.currentActivity'), 'body');
    assert.equal(loaded.run('game.activityXP.strength'), 0);
    assert.equal(loaded.run('game.years'), 100);
    loaded.run(`game.maxAge=()=>102; Date.now=()=>40000; game.start();
        Date.now=()=>100000; game._visHandler();`);
    assert.equal(loaded.run('game.gameOver'), true);
    assert.ok(loaded.run('game.activityXP.strength') > 0);
    assert.equal(loaded.run('game.years'), 102);
    assert.equal(loaded.run('game.tickExpedition(); game.expeditionCompletions.spirit_forest'), undefined);
    assert.equal(loaded.run('game.reset(true); game.currentActivity'), 'meditation');
    assert.equal(loaded.run('game.expedition'), null);
});

test('Импорт отклоняет испорченные поля автопрактики до смены героя', () => {
    const ctx = ready();
    depart(ctx);
    for (const [key, value] of [['expedition.autoPractice', '"false"'], ['currentActivity', '"unknown"'],
        ['prestige.expeditionsCompleted', '-1'], ['prestige.expeditionsCompleted', '49.5'],
        ['expeditionCompletions.spirit_forest', '49.5'],
        ['practicePlan', '{ enabled: true, stat: "unknown", target: 2 }']]) {
        assert.throws(() => ctx.run(`{ const data=JSON.parse(JSON.stringify(getSaveableState()));
            data.${key}=${value}; _validateImportedSave(data); }`), /Некорректное поле/);
    }
    assert.equal(ctx.run('game.expedition.autoPractice'), true);
});
