// Короткие прогоны без браузера, файлов профиля и привязки к темпу развития.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { runPlaytest } = require('../tools/playtest');
const { createContext } = require('./test-support');
const makePlayer = require('./test-synthetic-player');

test('Бот начинает с обычного героя и соблюдает игровой лимит техник по дороге до Ядра', () => {
    const fresh = runPlaytest({ years: 0 }).snapshot;
    assert.deepEqual([fresh.realmIndex, fresh.subLevel, fresh.qi, fresh.stones, fresh.prestige.karma,
        fresh.prestige.totalRebirths], [0, 1, 0, 0, 0, 0]);
    const { result, snapshot } = runPlaytest({ target: '3.1', ready: true, lives: 1 });
    const row = result.lives[0];
    assert.equal(result.reached, true);
    assert.equal(row.start, '0.1');
    assert.equal(row.wins, 12);
    const ctx = createContext(snapshot);
    assert.equal(row.techSlots, ctx.run('applyLoadedState(loadGame()); game.getMaxTechSlots()'));
    assert.deepEqual(row.equippedTechniques, snapshot.equippedTechniques);
    assert.ok(row.equippedTechniques.length > 0 && row.equippedTechniques.length <= row.techSlots);
    assert.ok(row.milestones.every(m => m.equippedTechniques.length <= m.techSlots));
    const stages = Object.values(row.stages);
    assert.equal(stages.reduce((total, stage) => total + stage.years, 0), row.years);
    assert.equal(stages.reduce((total, stage) => total + stage.attempts, 0), row.wins + row.failures);
    assert.ok(row.qiGains.meditation > 0);
});

test('Одинаковый seed воспроизводит отчёт и состояние перед прорывом', () => {
    const options = { seed: 42, target: '0.3', ready: true, years: 100, lives: 1 };
    const run = runPlaytest(options);
    assert.deepEqual(runPlaytest(options), run);
    assert.equal(run.result.reached, true);
    assert.equal(run.result.lives[0].end, options.target);
    const ctx = createContext(run.snapshot);
    assert.equal(ctx.run('applyLoadedState(loadGame()); game.canBreakthrough()'), true);
    assert.throws(() => runPlaytest({ target: '14.1', ready: true }), /цель/);
});

test('Копия сохранения продолжает игру с паузы и ждёт недостающего Дао даже при полной ци', () => {
    const ctx = createContext(makePlayer());
    ctx.run('applyLoadedState(loadGame()); game.qi=game.qiNeeded(); game.daoLevel=0; game.pause(); saveGame();');
    const save = ctx.saved();
    const before = structuredClone(save);
    const { result, snapshot } = runPlaytest({ save, target: '3.3', ready: true, years: 1 });
    assert.deepEqual(save, before);
    assert.equal(result.fromSave, true);
    assert.equal(result.lives[0].start, '3.3');
    assert.equal(result.reached, false);
    assert.equal(result.stop, 'years');
    assert.equal(result.elapsed, 1);
    assert.equal(snapshot.years, save.years + 1);
});

test('Лимит жизней включает завершённую жизнь из сохранения, отсчёт лет продолжается после перерождения', () => {
    const save = { ...makePlayer(), gameOver: true };
    const options = { save, target: '10.1', years: 2 };
    const first = runPlaytest({ ...options, lives: 1 }).result;
    assert.equal(first.stop, 'lives');
    assert.deepEqual(first.lives.map(l => l.reason), ['death']);
    const next = runPlaytest({ ...options, lives: 2 }).result;
    assert.equal(next.stop, 'years');
    assert.deepEqual(next.lives.map(l => l.reason), ['death', 'years']);
    assert.equal(next.elapsed, options.years);
    assert.equal(next.lives[1].years, options.years);
});

test('Смерть в последний отведённый год завершает серию по лимиту лет при запасе жизней', () => {
    const ctx = createContext(makePlayer());
    ctx.run('applyLoadedState(loadGame()); game.years=game.birthYear+game.maxAge()-1; saveGame();');
    const { result } = runPlaytest({ save: ctx.saved(), years: 1, lives: 2 });
    assert.deepEqual(result.lives.map(l => l.reason), ['death']);
    assert.equal(result.stop, 'years');
});

test('CLI с --require-target отдаёт JSON обеих серий и код 1 при недостижении цели', () => {
    const run = spawnSync(process.execPath, [require.resolve('../tools/playtest'),
        '--target', '10.1', '--runs', '2', '--seed', '19', '--years', '1', '--json', '--require-target'
    ], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stderr);
    const data = JSON.parse(run.stdout);
    assert.equal(data.runs, 2);
    assert.equal(data.reached, 0);
    assert.deepEqual(data.results.map(r => [r.seed, r.stop]), [[19, 'years'], [20, 'years']]);
});

test('Строгий состав действует с первого года, журнал хранит и снятые альтернативы', () => {
    const strategy = { techniques: ['jade_meditation'], maxSlots: 1, buySlots: false };
    const { result, snapshot } = runPlaytest({ strategy, target: '3.1', lives: 1 });
    const row = result.lives[0];
    assert.equal(result.policy.mode, 'strict');
    assert.equal(result.reached, true);
    assert.deepEqual(row.equippedTechniques, strategy.techniques);
    assert.equal(snapshot.techXP.basic_breathing, 0);
    assert.ok(row.techniqueHistory.some(h => h.learned.includes('basic_breathing')));
    assert.ok(row.techniqueHistory.some(h => h.removed.includes('basic_breathing')));
    assert.ok(row.techniqueHistory.some(h => h.equipped.includes('jade_meditation') && h.alternatives.includes('basic_breathing')));
    assert.ok(row.techniqueHistory.some(h => h.reason === 'training'));
    assert.ok(!('techniqueHistory' in snapshot));
});

test('При смене секты журнал хранит утрату техники, каждая неудача имеет срок наблюдения', () => {
    const { result } = runPlaytest({ strategy: {sect:'crimson_flame'}, target: '6.1', lives: 1, years: 1200 });
    const row = result.lives[0];
    assert.ok(row.techniqueHistory.some(h => h.lost.includes('jade_meditation')));
    assert.ok(row.failures > 0);
    assert.equal(row.recoveries.length, row.failures);
    for (const r of row.recoveries) {
        assert.ok(r.observedYears >= 0);
        assert.equal(r.yearsToRetry === null, r.interruptedBy !== null);
    }
    for (const stage of Object.values(row.stages)) {
        assert.equal(stage.waitingQiOnly + stage.waitingDaoOnly + stage.waitingBoth + stage.waitingNeither, stage.years);
    }
});

test('Параметры стратегии проверяются до старта, приоритеты не создают неизвестные техники', () => {
    for (const strategy of [{ techniques:['missing'] }, { karmaa:[] }, { maxSlots:-1 }, { buySlots:1 },
        { karma:['fakeUpgrade'] }, { bodies:['testBody'] }, { inherit:['bad'] }, { mode:'unknown' },
        { demonPolicy:'wait' }, { soulPath:'skip' }]) {
        assert.throws(() => runPlaytest({ strategy, years:0 }));
    }
});

function soulSave(path) {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.learnStartingTechnique(); game.stop(); game");
    Object.assign(g, {realmIndex:7, subLevel:1, years:800, birthYear:600, strength:500, spirit:170, luck:20});
    g.prestige.totalRebirths = g.prestige.qualifiedRebirths = 3;
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect(path === 'moon' ? 'moon_lake' : 'abyss_cult'));
    g.daoLevel = g.getRequiredDaoLevel();
    g.flags.demonFailsafeUsed = true;
    g.qi = g.qiNeeded();
    if (path === 'offer') {
        ctx.run('const rolls=[.999999,0]; Math.random=()=>rolls.shift()??0');
        assert.equal(g.breakthrough().result, 'abyssChoice');
    } else {
        g.prestige.soulTainted = true;
        if (path === 'karma') g.prestige.karma = g.getSoulCleansing().karma.cost;
        if (path === 'moon') {
            g.flags.moonRuins = 3;
            Object.assign(g.sect, {rank:2, contribution:750});
            Object.assign(g, {refinedPills:12, artifactDust:120, daoEssence:120});
        }
        if (path === 'altar') {
            g.qi = 0;
            assert.ok(g.addAdventureRumor('demon_lair') && g.acceptAdventure('demon_lair'));
        }
    }
    ctx.run('saveGame()');
    return ctx.saved();
}

test('Бот отвечает на предложение из экспорта по стратегии и учитывает один клик', () => {
    const save = soulSave('offer');
    for (const [demonPolicy, action] of Object.entries({
        always:'accepted', never:'suppressed', eight:'suppressed', nine:'suppressed', lethal:'suppressed',
        adaptive:'devoured', devour:'devoured', once:'accepted'
    })) {
        const { result, snapshot } = runPlaytest({save, decisionSeconds:0, years:0, strategy:{demonPolicy}});
        assert.equal(result.input.byAction.resolveAbyssChoice, 1);
        assert.equal(result.lives[0].soul.choice.action, action, demonPolicy);
        assert.equal(snapshot.flags.abyssDemonChoice, action);
        assert.equal(result.soul.accepted, Number(action === 'accepted'));
    }
});

test('Порог сделки, уже принятая сделка, опасность отката и запрет зеркальной сделки учитываются раздельно', () => {
    const {decideDemon} = require('../tools/playtest-soul');
    const ctx = createContext(soulSave('offer'));
    const g = ctx.run('applyLoadedState(loadGame()); game');
    assert.equal(decideDemon(g, 'once', true), 'suppressed');
    g.realmIndex = 8;
    assert.equal(decideDemon(g, 'eight'), 'accepted');
    assert.equal(decideDemon(g, 'nine'), 'suppressed');
    g.realmIndex = 9;
    assert.equal(decideDemon(g, 'nine'), 'accepted');
    g.years = g.birthYear + g.getDemonSetback().maxAge;
    assert.equal(decideDemon(g, 'lethal'), 'accepted');
    g.getMirrorSect = () => 'abyss_cult';
    assert.equal(decideDemon(g, 'always'), 'devoured');
    assert.equal(decideDemon(g, 'never'), 'suppressed');
});

test('Ритуалы расходуют клик. Алтарь очищает одним из обычных решений приключения', () => {
    for (const path of ['karma','fight','moon','altar']) {
        const save = soulSave(path);
        const { result, snapshot } = runPlaytest({save, decisionSeconds:1, years:5,
            strategy:{soulPath:path === 'karma' ? 'fast' : path}});
        assert.equal(snapshot.prestige.soulTainted, false, path);
        assert.equal(result.lives[0].soul.cleansing.method, path);
        assert.equal(result.input.byAction.cleanseSoul ?? 0, path === 'altar' ? 0 : 1);
        assert.equal(result.soul.cleansed, 1);
        assert.equal(result.soul.taintedRuns, 1);
    }
});

test('Игнорирование скверны исключает случайное очищение у Алтаря', () => {
    const save = soulSave('altar');
    const { result, snapshot } = runPlaytest({save, decisionSeconds:0, years:1, strategy:{soulPath:'ignore'}});
    assert.equal(result.input.byAction.chooseAdventureOption, 3);
    assert.equal(snapshot.prestige.soulTainted, true);
    assert.equal(result.soul.cleansed, 0);
    assert.equal(result.soul.taintedYears, 1);
});

test('Отдельный сценарий сам решает, как расходовать карму и очищать душу', () => {
    const save = soulSave('karma');
    const strategyFactory = (ctx, options) => require('../tools/playtest-strategy').createStrategy(ctx, options);
    for (const manageSoul of [undefined, true]) {
        const {snapshot} = runPlaytest({strategyFactory, manageSoul, save, years:1});
        assert.equal(snapshot.prestige.soulTainted, !manageSoul);
    }
});

test('Пример сравнивает каждую стратегию с первой при одних и тех же seed', () => {
    const run = spawnSync(process.execPath, [require.resolve('../tools/playtest'),
        '--strategy', require.resolve('../tools/playtest-examples.json'), '--seeds','4,99',
        '--target','0.2','--summary','--json','--no-buy-slots','--max-slots','1'
    ], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const data = JSON.parse(run.stdout);
    assert.equal(data.runs, 6);
    assert.equal(data.reached, 6);
    assert.equal(data.pairs.length, 4);
    assert.deepEqual(data.pairs.map(p => p.seed), [4,4,99,99]);
    assert.ok(data.pairs.every(p => p.baseline === data.strategies[0].name));
    assert.ok(data.strategies.every(s => !s.buySlots && s.maxSlots === 1));
    assert.ok(!('results' in data));
});
