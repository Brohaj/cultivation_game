const test = require('node:test');
const assert = require('node:assert/strict');
const { compareRuns, describeComparison } = require('../tools/playtest-compare');

function run(seed, strategy, elapsed, lives = 1, stop = 'target') {
    return { seed, strategy, elapsed, lives: Array(lives).fill({}), stop, reached: stop === 'target' };
}

test('Скорость сравнивается по одинаковым seed, включая ничью при разном числе жизней', () => {
    const results = [
        run(4, 'base', 90, 2), run(4, 'fast', 80, 1),
        run(5, 'base', 50, 1), run(5, 'fast', 55, 1),
        run(6, 'base', 40, 4), run(6, 'fast', 40, 2),
        run(7, 'base', 500, 7), run(7, 'fast', 10, 1, 'lives'),
        run(8, 'base', 500, 3, 'years'), run(8, 'fast', 10, 2)
    ];
    const { summaries, pairs } = compareRuns(results);
    assert.deepEqual(pairs.map(p => [p.seed, p.deltaYears, p.deltaLives, p.faster]), [
        [4, -10, -1, 'fast'], [5, 5, 0, 'base'], [6, 0, -2, 'tie'],
        [7, null, null, null], [8, null, null, null]
    ]);
    assert.deepEqual(summaries[0], { strategy: 'base', runs: 5, reached: 4, stops: { target: 4, years: 1 } });
    assert.deepEqual(summaries[1], {
        strategy: 'fast', runs: 5, reached: 4, stops: { target: 4, lives: 1 },
        matched: 3, faster: 1, tied: 1, slower: 1,
        meanYears: 175 / 3, meanLives: 4 / 3, baselineMeanYears: 60, baselineMeanLives: 7 / 3,
        meanDeltaYears: -5 / 3, meanDeltaLives: -1
    });
});

test('У каждой альтернативы своя выборка успешных пар с первой стратегией', () => {
    const { summaries, pairs } = compareRuns([
        run(9, 'base', 0), run(9, 'a', 0), run(9, 'b', 8, 1, 'years'),
        run(3, 'base', 50), run(3, 'b', 40), run(3, 'a', 21, 1, 'blocked')
    ]);
    assert.deepEqual(pairs.map(p => [p.seed, p.baseline, p.strategy]), [
        [9, 'base', 'a'], [9, 'base', 'b'], [3, 'base', 'b'], [3, 'base', 'a']
    ]);
    assert.equal(summaries[1].baselineMeanYears, 0);
    assert.equal(summaries[1].meanYears, 0);
    assert.equal(summaries[2].baselineMeanYears, 50);
    assert.equal(summaries[2].meanYears, 40);
});

test('Две остановки сохраняют причины без выдуманной разницы и средних', () => {
    const comparison = compareRuns([run(4, 'base', 90, 3, 'years'), run(4, 'new', 10, 1, 'blocked')]);
    assert.deepEqual(comparison.pairs[0], {
        seed: 4, baseline: 'base', strategy: 'new', baselineReached: false, reached: false,
        baselineStop: 'years', stop: 'blocked', deltaYears: null, deltaLives: null, faster: null
    });
    const summary = comparison.summaries[1];
    assert.equal(summary.matched, 0);
    assert.equal(summary.meanYears, null);
    assert.equal(summary.meanDeltaLives, null);
    const lines = [];
    describeComparison(comparison, line => lines.push(line));
    assert.equal(lines.length, 2);
    assert.match(lines[0], /лимит лет/);
    assert.match(lines[1], /Небесный Барьер.*нет пар/);
    assert.doesNotMatch(lines.join(' '), /NaN|undefined|Infinity/);
});

test('Повтор, пропуск или смена цели не дают сравнить несопоставимые серии', () => {
    const first = run(2, 'base', 10), other = run(2, 'new', 9);
    assert.throws(() => compareRuns([first, other, other]), /Повтор/);
    assert.throws(() => compareRuns([first, other, run(3, 'base', 3)]), /Неполная/);
    assert.throws(() => compareRuns([first, { ...other, ready: true }]), /цель/);
});
