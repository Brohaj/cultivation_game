const test = require('node:test');
const assert = require('node:assert/strict');
const { createProgressTracker } = require('../tools/playtest-progress');
const { createContext } = require('./test-support');

function setup() {
    const g = {
        years: 100, realmIndex: 7, subLevel: 2, qi: 0, daoLevel: 0,
        qiNeeded: () => 10, getRequiredDaoLevel: () => 1
    };
    const eligible = () => g.qi >= g.qiNeeded() && g.daoLevel >= g.getRequiredDaoLevel() && !g.blocked;
    return { g, tracker: createProgressTracker(g, eligible) };
}

test('Четыре состояния шкал делят годы без пересечений и сохраняют прежние счётчики', () => {
    const { g, tracker } = setup();
    for (const [qi, daoLevel] of [[0, 0], [0, 1], [0, 1], [10, 0], [10, 1]]) {
        Object.assign(g, { qi, daoLevel });
        tracker.observe();
        tracker.year();
        g.years++;
        tracker.observe();
    }
    const { stages, recoveries } = tracker.finish('years');
    assert.deepEqual(stages['7.2'], {
        years: 5, waitingQi: 3, waitingDao: 2,
        waitingQiOnly: 2, waitingDaoOnly: 1, waitingBoth: 1, waitingNeither: 1,
        attempts: 0, setbacks: 0, realmsLost: 0
    });
    assert.deepEqual(recoveries, []);
});

test('Первая готовность, пауза перед броском и следующий провал учитываются отдельно', () => {
    const { g, tracker } = setup();
    tracker.attempt(7, 2, 'fail');
    Object.assign(g, { years: 102, qi: 10, daoLevel: 1, blocked: true });
    tracker.observe();
    tracker.attempt(7, 2, 'blocked');
    Object.assign(g, { years: 103, blocked: false });
    tracker.observe();
    g.years = 109;
    tracker.observe();
    g.qi = 0;
    tracker.attempt(7, 2, 'fail');
    tracker.attempt(7, 2, 'none');
    g.years = 111;
    const { stages, recoveries } = tracker.finish('death');
    assert.equal(stages['7.2'].attempts, 2);
    assert.deepEqual(recoveries, [
        { stage: '7.2', year: 100, outcome: 'fail', realmsLost: 0,
            yearsToReady: 3, yearsToRetry: 9, observedYears: 9, interruptedBy: null },
        { stage: '7.2', year: 109, outcome: 'fail', realmsLost: 0,
            yearsToReady: null, yearsToRetry: null, observedYears: 2, interruptedBy: 'death' }
    ]);
});

test('После двух откатов готовность на нижней ступени не закрывает восстановление на верхней', () => {
    const { g, tracker } = setup();
    Object.assign(g, { realmIndex: 5, subLevel: 1 });
    tracker.attempt(7, 2, 'demon');
    Object.assign(g, { years: 120, realmIndex: 4 });
    tracker.attempt(5, 1, 'demon');
    Object.assign(g, { years: 130, qi: 10, daoLevel: 1 });
    tracker.observe();
    Object.assign(g, { years: 140, realmIndex: 5 });
    tracker.observe();
    Object.assign(g, { years: 142, subLevel: 2, qi: 0 });
    tracker.attempt(5, 1, 'success');
    Object.assign(g, { years: 180, realmIndex: 7, subLevel: 1, qi: 10 });
    tracker.observe();
    Object.assign(g, { years: 200, subLevel: 2 });
    const { stages, recoveries } = tracker.finish('target');
    assert.equal(stages['7.2'].setbacks, 1);
    assert.equal(stages['7.2'].realmsLost, 2);
    assert.equal(stages['5.1'].realmsLost, 1);
    assert.deepEqual(recoveries, [
        { stage: '7.2', year: 100, outcome: 'demon', realmsLost: 2,
            yearsToReady: 100, yearsToRetry: null, observedYears: 100, interruptedBy: 'target' },
        { stage: '5.1', year: 120, outcome: 'demon', realmsLost: 1,
            yearsToReady: 20, yearsToRetry: 22, observedYears: 22, interruptedBy: null }
    ]);
});

test('Пилюля и повторный бросок между наблюдениями дают готовность в год броска', () => {
    const ctx = createContext();
    const g = ctx.run(`game.realmIndex=3; game.joinSect('jade_purity');
        game.daoLevel=game.getRequiredDaoLevel(); game.qi=game.qiNeeded();
        game.pills=1; Math.random=()=>.999999; game;`);
    const tracker = createProgressTracker(g, () => g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel());
    const outcome = g.breakthrough().result;
    assert.equal(outcome, 'fail');
    tracker.attempt(3, 1, outcome);
    g.years += 4;
    g.qi = g.qiNeeded() - 1;
    tracker.observe();
    g.usePill();
    ctx.run('Math.random=()=>0');
    tracker.attempt(3, 1, g.breakthrough().result);
    const { recoveries } = tracker.finish('target');
    assert.equal(recoveries.length, 1);
    assert.equal(recoveries[0].yearsToReady, 4);
    assert.equal(recoveries[0].yearsToRetry, 4);
});

test('Принятие демона сохраняет ступень, а немедленная готовность даёт ноль лет', () => {
    const { g, tracker } = setup();
    tracker.attempt(7, 2, 'abyssChoice');
    Object.assign(g, { qi: 10, daoLevel: 1 });
    tracker.observe();
    g.years++;
    const { stages, recoveries } = tracker.finish('years');
    assert.equal(stages['7.2'].setbacks, 0);
    assert.deepEqual(recoveries, [
        { stage: '7.2', year: 100, outcome: 'abyssChoice', realmsLost: 0,
            yearsToReady: 0, yearsToRetry: null, observedYears: 1, interruptedBy: 'years' }
    ]);
});

test('Подавление меняет исход уже записанного броска без второй попытки', () => {
    const {g, tracker} = setup();
    tracker.attempt(7, 2, 'abyssChoice');
    Object.assign(g, {realmIndex:5, subLevel:1});
    tracker.suppress(7, 2);
    tracker.suppress(7, 2);
    const {stages, recoveries} = tracker.finish('death');
    assert.equal(stages['7.2'].attempts, 1);
    assert.equal(stages['7.2'].setbacks, 1);
    assert.equal(stages['7.2'].realmsLost, 2);
    assert.equal(recoveries.length, 1);
    assert.equal(recoveries[0].outcome, 'demon');
    assert.equal(recoveries[0].realmsLost, 2);
});
