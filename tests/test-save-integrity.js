// Импорт проверяем вместе с таймерами, общим справочником техник и записью браузера.
const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');
const makePlayer = require('./test-synthetic-player');

function hero(paused = false) {
    const ctx = createContext();
    ctx.run(`game.selectSpiritualRoot('common'); game.realmIndex=7; game.stones=999;
        game.learnTechnique('basic_breathing'); game.techLevels.basic_breathing=5;
        game.daoEssence=1000; game.ascendTechnique('basic_breathing'); game.joinSect('jade_purity');
        game.start(); if (${paused}) game.pause(); saveGame();
        const messages=[]; addLog=(text,type)=>messages.push({text,type});`);
    return ctx;
}

function snapshot(ctx) {
    return JSON.parse(ctx.run(`JSON.stringify({state:getSaveableState(),
        timers:[game.tickTimer,game.yearTimer,game.eventTimer,autoSaveTimer,game._timerGeneration],
        tech:TECHNIQUES.map(t=>[t.id,t.name,t.tier,t.description])})`));
}

function rejected(ctx, data) {
    const before = snapshot(ctx), saved = ctx.saved(), timers = [...ctx.timers];
    assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(data))})`), false);
    assert.deepEqual(snapshot(ctx), before);
    assert.deepEqual([...ctx.timers], timers);
    assert.deepEqual(ctx.saved(), saved);
    assert.equal(ctx.run('messages.at(-1).type'), 'danger');
    assert.equal(ctx.run('messages.some(m=>/успешно/i.test(m.text))'), false);
    const reloaded = createContext(ctx.saved());
    reloaded.run('applyLoadedState(loadGame())');
    assert.equal(reloaded.run('game.realmIndex'), 7);
    assert.equal(reloaded.run('game.stones'), 999);
    assert.equal(reloaded.run('game._getAscendedTiers().basic_breathing'), 'uncommon');
    assert.equal(reloaded.run('game._paused'), before.state.paused);
}

for (const paused of [false, true]) {
    const mode = paused ? 'на паузе' : 'в работающей игре';
    test('Испорченный импорт не меняет героя, технику и часы ' + mode, () => {
        const ctx = hero(paused);
        rejected(ctx, {realmIndex:1,milestones:{}});
        rejected(ctx, {realmIndex:0,years:16,subLevel:1});
        for (const bad of [{realmIndex:-1}, {realmIndex:100}, {stones:'10'}, {artifacts:[null]},
            {birthYear:121}, {milestones:{}}, {prestige:{permanentMilestones:{}}},
            {prestige:{karma:'NaN'}}, {prestige:{totalRebirths:'a'}}, {prestige:{karmaUpgrades:{timeFlow:'bad'}}},
            {techAscendedTiers:{basic_breathing:'?'}}]) {
            rejected(ctx, {...makePlayer(), ...bad});
        }
    });

    test('При отказе хранилища импорт откатывает изменения ' + mode, () => {
        const ctx = hero(paused);
        ctx.run(`console={error(){}};
            localStorage.setItem=()=>{throw new Error('QuotaExceededError')};`);
        rejected(ctx, makePlayer());
        assert.equal(ctx.run('loadGame()?.stones'), 999, 'Уже записанный профиль можно прочитать');
        ctx.run('onSaveClick()');
        assert.equal(ctx.run('messages.at(-1).type'), 'danger');
    });
}

test('Ошибка после восстановления техник не заменяет профиль и не останавливает таймеры', () => {
    const ctx = hero();
    ctx.run('game._restoreDiscipleState=()=>{throw new Error("test")};');
    rejected(ctx, makePlayer());
});

test('Отказ при открытии перерождения не перезаписывает профиль промежуточным сохранением', () => {
    const ctx = hero();
    ctx.run('renderRebirthContent=()=>{throw new Error("test")};');
    rejected(ctx, {...makePlayer(), pendingRebirth:{naturalDeath:true, karmaEarned:5, bodyId:'peasant'}});
});

test('Скрытая или устаревшая вкладка не стирает прогресс другой вкладки', () => {
    const ctx = hero();
    ctx.run(`let autosave;
        setInterval=callback=>{autosave=callback;return 20;}; startAutoSave();
        document.hidden=true; game.stones=333; autosave();`);
    assert.equal(ctx.saved().stones, 999);
    ctx.run(`document.hidden=false; autosave();`);
    assert.equal(ctx.saved().stones, 333);
    ctx.run(`localStorage.setItem(SAVE_KEY,JSON.stringify({...getSaveableState(),stones:2500}));
        game.stones=1; autosave();`);
    assert.equal(ctx.run('saveGameIfCurrent()'), false);
    assert.equal(ctx.run('saveGame()'), false);
    assert.equal(ctx.saved().stones, 2500);
    assert.equal(ctx.run('messages.filter(m=>m.text.includes("другой вкладке")).length'), 1);
    assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(makePlayer()))})`), true);
    assert.equal(ctx.saved().stones, 1200);
    assert.equal(ctx.run('game.stones=400;saveGameIfCurrent()'), true);
    assert.equal(ctx.saved().stones, 400);
});

test('После ошибки чтения вкладка не пишет поверх профиля до импорта или явного сброса', () => {
    const ctx = createContext(makePlayer());
    ctx.run(`console={error(){}};
        const get=localStorage.getItem;
        localStorage.getItem=()=>{throw new Error('SecurityError')}; initGame();
        localStorage.getItem=get;`);
    assert.equal(ctx.run('saveGameIfCurrent()'), false);
    assert.equal(ctx.run('saveGame()'), false);
    assert.equal(ctx.saved().stones, 1200);
    ctx.run('game.reset()');
    assert.equal(ctx.run('saveGameIfCurrent()'), true);
    assert.equal(ctx.saved().stones, 0);
    ctx.run('localStorage.setItem(SAVE_KEY,"{");initGame()');
    assert.equal(ctx.run('saveGameIfCurrent()'), false);
    assert.equal(ctx.run('localStorage.getItem(SAVE_KEY)'), '{');
    const damaged = {...makePlayer(), milestones:{}};
    ctx.run(`localStorage.setItem(SAVE_KEY,${JSON.stringify(JSON.stringify(damaged))});initGame()`);
    assert.equal(ctx.run('saveGameIfCurrent()'), false);
    assert.deepEqual(ctx.saved(), damaged);
    assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(makePlayer()))})`), true);
    assert.equal(ctx.saved().stones, 1200);
});

test('Браузер без буфера обмена позволяет скопировать текст обоих форматов вручную', () => {
    const ctx = hero();
    ctx.run('prompt=(label,text)=>{globalThis.copy=JSON.parse(text)};exportSave()');
    assert.equal(ctx.run('copy.stones'), 999);
    ctx.run('exportDetailedSave()');
    assert.equal(ctx.run('copy._computed.characterAge'), ctx.run('game.characterAge()'));
    assert.equal(ctx.run('importSave(JSON.stringify(copy))'), true);
});

test('Успешный импорт сохраняет паузу, не дублирует таймеры и переносит счётчик прорывов', () => {
    for (const paused of [false, true]) {
        const ctx = hero(paused), save = {...makePlayer(), totalBreakthroughs:12};
        assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(save))})`), true);
        assert.equal(ctx.saved().stones, 1200);
        assert.equal(ctx.saved().prestige.lifetimeBreakthroughs, 12);
        assert.equal(ctx.saved().paused, paused);
        assert.equal(ctx.timers.size, paused ? 0 : 4);
        assert.equal(ctx.run('game._getAscendedTiers().basic_breathing'), undefined);
        ctx.run('game.prestige.lifetimeBreakthroughs=20;saveGame();applyLoadedState(loadGame())');
        assert.equal(ctx.run('game.prestige.lifetimeBreakthroughs'), 20);
    }
});

test('Выключатели автоматики переживают загрузку и не тратят ресурсы в первый год', () => {
    for (const body of ['alchemist_heir','wandering_warrior','dao_hermit']) {
        const ctx = hero();
        ctx.run(`game.prestige.lastBody='${body}'; game.prestige.bodyAscensions['${body}']=3;
            game._autoRefineEnabled=game._autoExpeditionEnabled=game._autoAscendEnabled=false;
            game.pills=25; game.artifactDust=100; game.daoEssence=1000;
            game.techLevels.basic_breathing=TECHNIQUES.find(t=>t.id==='basic_breathing').maxLevel;
            if ('${body}'==='wandering_warrior') {
                game.startExpedition('spirit_forest'); game.expedition.startYear-=100;
            }
            saveGame();`);
        const loaded = createContext(ctx.saved());
        loaded.run('applyLoadedState(loadGame());Math.random=()=>.99;');
        for (const key of ['_autoRefineEnabled','_autoExpeditionEnabled','_autoAscendEnabled']) {
            assert.equal(loaded.run('game.'+key), false);
        }
        loaded.run('game.passYear();');
        if (body === 'alchemist_heir') assert.equal(loaded.run('game.pills'), 25);
        if (body === 'wandering_warrior') assert.equal(loaded.run('game.expedition'), null);
        if (body === 'dao_hermit') assert.equal(loaded.run('game.daoEssence'), 1000);
    }
});

test('Отчёт показывает пороги тела и секты, стоимость, награду и источники накопления ци', () => {
    const ctx = hero();
    ctx.run(`navigator.clipboard={writeText(text){globalThis.report=JSON.parse(text)._computed;return Promise.resolve()}};
        game.prestige.lastBody='wandering_warrior'; game.prestige.bodyAscensions.wandering_warrior=3;
        game.sect={id:'crimson_flame',rank:0,contribution:0};
        game.expeditionCompletions={spirit_forest:6,beast_cave:12,forgotten_ruins:13,heavenly_auction:10,sect_secret_realm:2};
        game.prestige.expeditionsCompleted=49;
        game.ascendedLocations={beast_cave:1,forgotten_ruins:2,heavenly_auction:1};exportDetailedSave();`);
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(report.expeditionPractice)')),
        {completedAllLives:49,required:50,unlocked:false});
    assert.match(ctx.run('report.milestonesDetail.lockedList.find(m=>m.id==="seasoned_traveler").description'), /49\/50/);
    const expeditions = JSON.parse(ctx.run('JSON.stringify(report.expeditions)'));
    assert.equal(expeditions.spirit_forest.nextAscend, '6/7');
    assert.equal(expeditions.beast_cave.nextAscend, '12/13');
    assert.equal(expeditions.forgotten_ruins.rewardMult, 2.5);
    assert.equal(expeditions.forgotten_ruins.entryCostMult, 3);
    assert.equal(expeditions.heavenly_auction.nextAscend, 'макс');
    assert.equal(expeditions.sect_secret_realm.nextAscend, 'нет');
    ctx.run(`game.prestige.expeditionsCompleted=50; game.checkMilestones();
        game.prestige.lastBody='golden_arhat'; game.prestige.bodyAscensions.golden_arhat=3;
        game.prestige.karmaUpgrades.enlightenment=4;
        game.selectedFormations=['bodyPagoda']; game.formations.bodyPagoda=5; exportDetailedSave();`);
    assert.equal(ctx.run('report.expeditionPractice.unlocked'), true);
    assert.equal(ctx.run('report.qiUpgradeMult'), 1.35); // Архат доводит течение до предельного V уровня
    assert.equal(ctx.run('report.formationQiMult'), 1.2);
    ctx.run('game.flags.attemptedBreakthrough=true; exportDetailedSave()');
    assert.equal(ctx.run('report.formationQiMult'), 1.2);
    assert.equal(ctx.run('report.qiPerSec'), ctx.run('game.qiPerSec()'));
    assert.equal(ctx.run('"statXpSpeedTotal" in report'), false);
});

function qiReport(ctx) {
    return ctx.run(`globalThis.report=null;
        prompt=(_,text)=>{globalThis.report=JSON.parse(text)._computed};
        exportDetailedSave(); report;`);
}

test('Полная шкала обнуляет прирост и срок накопления, даже если доступная медитация медленная', () => {
    const ctx = hero();
    assert.match(qiReport(ctx).bottleneck.join(' '), /SLOW_QI/);
    ctx.run('game.qi=game.qiNeeded();');
    const rate = ctx.run('game.getMeditationQiPerSec()');
    assert.ok(rate > 0);
    for (const activity of ['meditation', 'dao']) {
        ctx.run(`game.setActivity('${activity}')`);
        const report = qiReport(ctx);
        assert.equal(report.qiPerSec, 0);
        assert.equal(report.meditationQiPerSec, rate);
        assert.equal(report.pacing.secsToQiFull, 0);
        assert.equal(report.pacing.yearsToQiFull, 0);
        assert.doesNotMatch(report.bottleneck.join(' '), /LIFESPAN|SLOW_QI/);
    }
});

test('Пауза, тренировка и ручной поход останавливают прирост, но сохраняют прогноз медитации', () => {
    const ctx = hero();
    ctx.run(`game.realmIndex=3; game.spirit=20; game.qi=game.qiNeeded()-game.getMeditationQiPerSec()*15.2;`);
    const rate = ctx.run('game.getMeditationQiPerSec()');
    const check = current => {
        const report = qiReport(ctx);
        assert.equal(report.qiPerSec, current);
        assert.equal(report.meditationQiPerSec, rate);
        assert.equal(report.pacing.secsToQiFull, 16);
        assert.equal(report.pacing.yearsToQiFull, 4);
        assert.doesNotMatch(report.bottleneck.join(' '), /LIFESPAN|SLOW_QI/);
    };
    check(rate);
    ctx.run('game.pause()');
    check(0);
    ctx.run("game.start();game.setActivity('dao')");
    check(0);
    ctx.run("game.setActivity('meditation')");
    assert.equal(ctx.run("game.startExpedition('spirit_forest')"), true);
    assert.equal(ctx.run('game.currentActivity'), 'meditation');
    check(0);
});

test('Ускорение мира меняет длительность года, но не число лет до заполнения ци и предупреждение о возрасте', () => {
    const ctx = hero();
    ctx.run(`game.realmIndex=3; game.spirit=20; game.years=game.birthYear+game.maxAge()-10;
        game.qi=game.qiNeeded()-game.getMeditationQiPerSec()*30;`);
    for (const levels of [0, 4]) {
        ctx.run(`game.prestige.karmaUpgrades.timeFlow=${levels}; game.start();`);
        const report = qiReport(ctx);
        assert.equal(report.speedMultiplier, 1 + levels * 0.25);
        assert.equal(report.pacing.yearsToMaxAge, 10);
        assert.equal(report.pacing.secsToQiFull, 30);
        assert.equal(report.pacing.yearsToQiFull, 6);
        assert.doesNotMatch(report.bottleneck.join(' '), /LIFESPAN/);
    }
    ctx.run('game.years+=5');
    assert.match(qiReport(ctx).bottleneck.join(' '), /LIFESPAN/);
});
