// Один экспорт продолжают штатные часы и бот в независимых игровых профилях.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');
const { runPlaytest } = require('../tools/playtest');

function pausedPlayer(ms, timeFlow, years) {
    const ctx = createContext();
    ctx.run(`let now=10000; Date.now=()=>now; Math.random=()=>.5;
        game.selectSpiritualRoot('common'); game.learnStartingTechnique();
        game.prestige.karmaUpgrades.timeFlow=${timeFlow};
        if (${years}>1) game.subLevel=4;
        game.years=game.birthYear+game.maxAge()-${years};
        game.start(); now+=${ms}; game._advanceClock(false); game.pause(); saveGame();`);
    const save = ctx.saved();
    assert.equal(save.paused, true);
    assert.equal(save.pausedTimerProgress.year, ms / ctx.run('game._timerIntervals.yearMs'));
    return save;
}

function compareClocks(ms, timeFlow = 0, years = 1) {
    const save = pausedPlayer(ms, timeFlow, years);
    const original = structuredClone(save);
    const live = createContext(save);
    // В длинном прогоне первые две проверки событий у seed 43 пропускают встречу.
    live.run(`let now=30000; Date.now=()=>now; Math.random=()=>.25;
        applyLoadedState(loadGame()); game.start();
        now+=game._timerIntervals.yearMs*${years}; game._advanceClock(false); saveGame();`);
    const expected = live.saved();
    const { result, snapshot } = runPlaytest({
        save, seed: years === 1 ? 41 : 43, years, lives: 1, strategy: { techniques: ['basic_breathing'] }
    });
    assert.deepEqual(save, original);
    assert.equal(expected.gameOver, true);
    assert.equal(snapshot.gameOver, true);
    assert.equal(snapshot.years, expected.years);
    assert.equal(result.elapsed, years);
    assert.equal(snapshot.qi, expected.qi);
    const gained = result.lives[0].qiGains.meditation;
    assert.ok(Math.abs(gained - (expected.qi - save.qi)) < 1e-8, `Прирост ци за ${years} г. был ${gained}`);
    assert.equal(snapshot.totalMeditations, expected.totalMeditations);
    assert.deepEqual(snapshot.activityXP, expected.activityXP);
    assert.deepEqual(snapshot.techXP, expected.techXP);
}

for (const ms of [0, 2500, 4900]) {
    test(`После паузы на ${ms} мс бот проживает только остаток последнего года`, () => compareClocks(ms));
}

test('На скорости ×1,25 тик на границе паузы учитывается ровно один раз', () => {
    for (const ms of [159, 160, 161]) compareClocks(ms, 1);
});

test('При дробной длине тика сокращается только первый из семи лет', () => {
    // При ×1,5 десятый тик наступает через 1333,2 мс.
    for (const ms of [1333, 1334]) compareClocks(ms, 2, 7);
});

test('Остаток до события сохраняется через два экспорта и срабатывает на границе года', () => {
    const start = runPlaytest({ years: 0 }).snapshot;
    const resume = (save, years) => runPlaytest({ save, years, seed: 700 }).snapshot;
    const half = { ...start, paused: true, pausedTimerProgress: { tick: .5, year: .5, event: 5 / 6 } };
    const unchanged = resume(half, 0);
    assert.equal(unchanged.paused, true);
    assert.deepEqual(unchanged.pausedTimerProgress, half.pausedTimerProgress);
    // У seed 700 первая встреча даёт пять камней. Годовой доход — два.
    const due = resume(unchanged, 1);
    assert.equal(due.totalMeditations, 13);
    assert.equal(due.stones, 7);
    assert.deepEqual(due.pausedTimerProgress, { tick: 0, year: 0, event: 0 });
    const later = resume({ ...half, pausedTimerProgress: { ...half.pausedTimerProgress, event: 1 / 6 } }, 1);
    assert.equal(later.stones, 2);
    assert.equal(later.pausedTimerProgress.event, 1 / 3);
    assert.equal(resume(later, 2).stones, 11);
});
