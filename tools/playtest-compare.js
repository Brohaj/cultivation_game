// Положительная разница означает, что стратегия потратила больше базовой.
// Для каждой альтернативы своя выборка seed, на которых дошли обе стратегии.
function compareRuns(results) {
    const countLives = run => run.lifeCount ?? run.lives.length;
    const groups = new Map(), strategies = new Set();
    for (const run of results) {
        const { seed, strategy } = run;
        if (run.target !== results[0].target || run.ready !== results[0].ready) {
            throw new Error('Для сравнения нужна одинаковая цель и режим остановки.');
        }
        if (!groups.has(seed)) groups.set(seed, new Map());
        const group = groups.get(seed);
        if (group.has(strategy)) throw new Error(`Повтор стратегии ${strategy} при seed=${seed}`);
        group.set(strategy, run);
        strategies.add(strategy);
    }

    const baseline = results[0]?.strategy;
    const summaries = [], pairs = [];
    for (const [seed, group] of groups) {
        if (group.size !== strategies.size) throw new Error(`Неполная серия при seed=${seed}`);
        const base = group.get(baseline);
        for (const [strategy, run] of group) {
            if (strategy === baseline) continue;
            const matched = base.reached && run.reached;
            const deltaYears = matched ? run.elapsed - base.elapsed : null;
            const deltaLives = matched ? countLives(run) - countLives(base) : null;
            pairs.push({
                seed, baseline, strategy, baselineReached: base.reached, reached: run.reached,
                baselineStop: base.stop, stop: run.stop, deltaYears, deltaLives,
                faster: !matched ? null : deltaYears < 0 ? strategy : deltaYears > 0 ? baseline : 'tie'
            });
        }
    }

    for (const strategy of strategies) {
        const runs = [...groups.values()].map(group => group.get(strategy));
        const stops = {};
        for (const run of runs) stops[run.stop] = (stops[run.stop] || 0) + 1;
        const summary = { strategy, runs: runs.length, reached: runs.filter(r => r.reached).length, stops };
        if (runs.every(r => r.soul)) {
            summary.soul = Object.fromEntries(Object.keys(runs[0].soul).map(key =>
                [key, runs.reduce((sum, r) => sum + r.soul[key], 0)]));
        }
        summaries.push(summary);
        if (strategy === baseline) continue;
        const matched = pairs.filter(p => p.strategy === strategy && p.deltaYears !== null);
        const mean = metric => matched.length
            ? matched.reduce((sum, p) => sum + metric(p, groups.get(p.seed)), 0) / matched.length : null;
        Object.assign(summary, {
            matched: matched.length,
            faster: matched.filter(p => p.deltaYears < 0).length,
            tied: matched.filter(p => p.deltaYears === 0).length,
            slower: matched.filter(p => p.deltaYears > 0).length,
            meanYears: mean((_, group) => group.get(strategy).elapsed),
            meanLives: mean((_, group) => countLives(group.get(strategy))),
            baselineMeanYears: mean((_, group) => group.get(baseline).elapsed),
            baselineMeanLives: mean((_, group) => countLives(group.get(baseline))),
            meanDeltaYears: mean(p => p.deltaYears),
            meanDeltaLives: mean(p => p.deltaLives)
        });
    }
    return { summaries, pairs };
}

function describeComparison({ summaries }, log = console.log) {
    const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
    const labels = { years: 'лимит лет', lives: 'лимит жизней', blocked: 'Небесный Барьер' };
    for (const s of summaries) {
        const parts = [s.strategy, `дошли до цели ${s.reached}/${s.runs}`];
        if (s.soul?.offers || s.soul?.taintedRuns) {
            parts.push(`сделок ${s.soul.accepted}/${s.soul.offers}`,
                `серий со скверной ${s.soul.taintedRuns}/${s.runs}`, `очищений ${s.soul.cleansed}`);
        }
        for (const [stop, n] of Object.entries(s.stops)) {
            if (stop !== 'target') parts.push(`${labels[stop] || stop} — ${n}`);
        }
        if (s.strategy === summaries[0].strategy) parts.push('базовая стратегия');
        else if (!s.matched) parts.push('нет пар, где дошли обе');
        else {
            parts.push(`дошли обе — ${s.matched}`, `быстрее / поровну / медленнее — ${s.faster} / ${s.tied} / ${s.slower}`,
                `средняя разница в годах ${fmt.format(s.meanDeltaYears)}, в жизнях ${fmt.format(s.meanDeltaLives)}`);
        }
        log(parts.join(' · '));
    }
}

module.exports = { compareRuns, describeComparison };
