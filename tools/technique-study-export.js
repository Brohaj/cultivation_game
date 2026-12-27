// node tools/technique-study-export.js INPUT_DIRECTORY OUTPUT_DIRECTORY
// В памяти остаются сводки и сроки восстановления, подробные журналы читаем по одному.
const fs = require('node:fs');
const path = require('node:path');
const {createContext} = require('../tests/test-support');
const relevant = createContext().run(
    '[...TECHNIQUES,...Object.values(SECT_TECHNIQUES)].filter(t=>t.effects.luck || t.effects.breakthroughBonus).map(t=>t.id)'
);

function csvCell(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function writeCsv(file, rows) {
    const keys = Object.keys(rows[0]);
    const lines = rows.map(row => keys.map(k => csvCell(row[k])).join(','));
    fs.writeFileSync(file, [keys.join(','), ...lines, ''].join('\r\n'));
}

const sum = (rows, get) => rows.reduce((total, row) => total + get(row), 0);

function median(values) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

function counters() {
    return { qiOnly: 0, daoOnly: 0, both: 0, neither: 0, demons: 0, lost: 0 };
}

function addStage(row, s) {
    row.qiOnly += s.waitingQiOnly;
    row.daoOnly += s.waitingDaoOnly;
    row.both += s.waitingBoth;
    row.neither += s.waitingNeither;
    row.demons += s.setbacks;
    row.lost += s.realmsLost;
}

// Для средних храним только суммы. qiChance и qiRetention — подбор на ци в тот же момент.
function totals() {
    return { trials: 0, chance: 0, qiChance: 0, retention: 0, qiRetention: 0 };
}

function addTrial(row, trial) {
    row.trials++;
    row.chance += trial.chance;
    row.qiChance += trial.qiChance;
    row.retention += trial.retention;
    row.qiRetention += trial.qiRetention;
}

function trialStats(t) {
    const pct = value => t.trials ? Number((100 * value / t.trials).toFixed(4)) : null;
    return {
        trials: t.trials, chancePct: pct(t.chance), qiChancePct: pct(t.qiChance),
        retentionPct: pct(t.retention), qiRetentionPct: pct(t.qiRetention)
    };
}

// Сохраняем и переходы без наблюдений. После 9.4 начинается бессмертие.
function createStages(strategy) {
    const stages = new Map();
    for (let realm = 3; realm <= 9; realm++) {
        for (let sub = 1; sub <= 4; sub++) {
            const stage = realm + '.' + sub;
            stages.set(stage, {
                strategy, stage, seeds: new Set(), lives: 0, years: 0, ...counters(),
                attempts: 0, failures: 0, ready: [], retries: [], trialTotals: totals()
            });
        }
    }
    return stages;
}

function summarizeRun(run, lives, stages) {
    const { strategy, seed, switches, trials, input } = run;
    const actions = input?.byAction;
    const trialTotals = totals();
    for (const t of trials) {
        addTrial(trialTotals, t);
        addTrial(stages.get(t.stage).trialTotals, t);
    }
    const late = trials.filter(t => Number(t.stage) >= 7);
    const improved = ts => ts.filter(t => t.chance > t.qiChance + 1e-8).length;
    const firstFinal = trials.find(t => t.stage === '9.4');
    const hermit = trials.filter(t => t.life === 6 && Math.floor(Number(t.stage)) === 6);
    const chanceSwaps = switches.filter(s => s.reason === 'chance');
    // Учитываем изменения и прямого бонуса, и удачи. Состав каталога этого замера.
    const row = {
        strategy, seed, reached: +run.reached, stop: run.stop, elapsed: run.elapsed,
        lives: run.lives.length, reached7: +(run.reached && run.lives.length <= 7),
        peak7: Math.max(...run.lives.slice(0, 7).map(l => Number(l.peak))).toFixed(1),
        deaths: 0, retires: 0, failures: 0, ...counters(),
        switches: switches.length, samePool: switches.filter(s => s.samePool).length,
        onTrip: switches.filter(s => s.trip).length, clicks: input?.clicks,
        equip: actions && (actions.equipTechnique || 0), unequip: actions && (actions.unequipTechnique || 0),
        ...trialStats(trialTotals), improved: improved(trials),
        lateTrials: late.length, lateImproved: improved(late),
        lateYears: 0, lateOnlyDao: 0, lateOnlyQi: 0, lateBoth: 0,
        chanceSwaps:chanceSwaps.length,
        sameChanceIds:chanceSwaps.filter(s => relevant.every(id => s.from.includes(id) === s.to.includes(id))).length,
        firstFinalChancePct:firstFinal && +(100*firstFinal.chance).toFixed(4),
        firstFinalRetentionPct:firstFinal && +(100*firstFinal.retention).toFixed(4),
        firstFinalIds:firstFinal?.ids.join('+'),
        life6TrialsAt6:hermit.length,
        life6WithInsightAt6:hermit.filter(t => t.ids.includes('body_dao_insight')).length,
        life6ChanceAt6:hermit.length ? +(100*sum(hermit,t=>t.chance)/hermit.length).toFixed(4) : null
    };
    for (const l of run.lives) {
        const plan = l.rebirth;
        const life = {
            strategy, seed, life: l.life, body: l.body, sect: l.sect,
            years: l.years, age: l.age, maxAge: l.maxAge, start: l.start, peak: l.peak, end: l.end,
            reason: l.reason, wins: l.wins, failures: l.failures, ...counters(),
            earned: l.karmaEarned, spent: plan?.karmaSpent, left: plan?.karmaAfter,
            slotCost: plan && sum(plan.purchases, p => p.id === 'techSlots' ? p.cost : 0),
            slots: l.techSlots, equipped: l.equippedTechniques.length, nextSlots: plan?.techSlots
        };
        if (l.reason === 'death') row.deaths++;
        if (l.reason === 'retire') row.retires++;
        row.failures += l.failures;
        for (const [key, s] of Object.entries(l.stages)) {
            addStage(row, s);
            addStage(life, s);
            const stage = stages.get(key);
            if (!stage) continue;
            if (Number(key) >= 7) {
                row.lateYears += s.years;
                row.lateOnlyDao += s.waitingDaoOnly;
                row.lateOnlyQi += s.waitingQiOnly;
                row.lateBoth += s.waitingBoth;
            }
            addStage(stage, s);
            stage.seeds.add(seed);
            stage.lives++;
            stage.years += s.years;
            stage.attempts += s.attempts;
        }
        for (const failure of l.recoveries) {
            const stage = stages.get(failure.stage);
            if (!stage) continue;
            stage.failures++;
            if (failure.yearsToReady != null) stage.ready.push(failure.yearsToReady);
            if (failure.yearsToRetry != null) stage.retries.push(failure.yearsToRetry);
        }
        lives.push(life);
    }
    const years = row.qiOnly + row.daoOnly + row.both + row.neither;
    if (years !== run.elapsed || sum(run.lives, l => l.years) !== years ||
        sum(run.lives, l => sum(Object.entries(l.stages), ([key,s]) => stages.has(key) ? s.attempts : 0)) !== trials.length) {
        throw Error('Не сходятся годы или число попыток у ' + strategy + '-' + seed);
    }
    return row;
}

// Знак плюс означает, что первый вариант быстрее. Повторно выбираем целые
// стартовые значения генератора, сохраняя внутри каждого все сравниваемые пути.
function pairedRows(runs) {
    const groups = new Map();
    for (const run of runs) {
        if (!groups.has(run.seed)) groups.set(run.seed, {});
        groups.get(run.seed)[run.strategy] = run;
    }
    const seeds = [...groups.keys()].sort((a,b) => a-b);
    const rows = [];
    function compare(name, names, saving) {
        const paired = seeds.map(seed => groups.get(seed)).filter(g => names.every(n => g[n]));
        const matched = paired.filter(g => names.every(n => g[n].reached));
        if (!matched.length) return;
        const values = matched.map(g => saving(...names.map(n => g[n].elapsed)));
        const commands = run => run.equip + run.unequip;
        const extra = names.length === 2 ? median(matched.map(g => commands(g[names[0]]) - commands(g[names[1]]))) : null;
        const n = values.length;
        const samples = new Float64Array(50000);
        let state = 0x5265616c;
        function pick() {
            let t = state = (state + 0x6d2b79f5) >>> 0;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }
        for (let i=0; i<samples.length; i++) {
            let s = 0;
            for (let j=0; j<n; j++) s += values[Math.floor(pick()*n)];
            samples[i] = s/n;
        }
        samples.sort();
        rows.push({ comparison:name, paired:paired.length, finished:n,
            wins:values.filter(x => x>0).length, ties:values.filter(x => !x).length,
            mean:sum(values,x=>x)/n, median:median(values), low:samples[1249], high:samples[48749],
            extraCommandsMedian:extra });
    }
    const pairs = [
        ['adaptive','rare'], ['adaptive','wood'], ['adaptive','qi'], ['adaptive2','wood2'],
        ['adaptive','noTrip'], ['stable','adaptive'], ['stable','rare'], ['late','rare'],
        ['late','stable'], ['mixed','adaptive'], ['mixed','rare'], ['stable','mixed'],
        ['fixedQi','rare'], ['guard','rare'], ['wood','rare'], ['mixed','guard'],
        ['dao','qi'], ['chance','qi'], ['adaptive','dao'], ['adaptive','chance'],
        ['adaptive','adaptive2'], ['wood','wood2'], ['late','adaptive'], ['late','mixed'],
        ['guardStone','guard'], ['mixed','guardStone'], ['mixed2','adaptive2'], ['mixed2','wood2'],
        ['adaptive2','rare2'], ['late2','rare2'], ['late2','adaptive2'], ['late2','mixed2'],
        ['mixed','mixed2'], ['late','late2'], ['rare','rare2'],
        ['guardInsight','guard'], ['guardInsight','mixed'], ['guardFortune','mixed'],
        ['guardFortune','guard'], ['guardInsight','guardStone'],
        ['guard8','mixed'], ['guard9','mixed'], ['guard8','guardFortune'], ['guard9','guardFortune'], ['guard8','guard9']
    ];
    for (const pair of pairs) compare(pair.join(' vs '), pair, (a,b) => b-a);
    const grid = ['qi','chance','dao','adaptive'];
    compare('chance effect', grid, (q,c,d,a) => (q-c+d-a)/2);
    compare('dao effect', grid, (q,c,d,a) => (q-d+c-a)/2);
    compare('interaction', grid, (q,c,d,a) => (d-a)-(q-c));
    return rows;
}

function exportStudy(input, output) {
    const runs = [], lives = [], byStrategy = new Map();
    const files = fs.readdirSync(input).filter(name => /^.+-\d+\.json$/.test(name))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (!files.length) throw Error('Нет готовых отчётов вида strategy-seed.json');
    for (const file of files) {
        const run = JSON.parse(fs.readFileSync(path.join(input, file), 'utf8'));
        const { strategy, seed } = run;
        if (file !== strategy + '-' + seed + '.json' || run.target !== '10.1' || run.ready || run.fromSave) {
            throw Error('Нужен прогон с нуля до 10.1 с соответствующим именем файла: ' + file);
        }
        if (!byStrategy.has(strategy)) byStrategy.set(strategy, createStages(strategy));
        runs.push(summarizeRun(run, lives, byStrategy.get(strategy)));
    }
    const stages = [...byStrategy.values()].flatMap(group => [...group.values()]);
    const stageRows = stages.map(({ seeds, ready, retries, trialTotals, ...row }) => ({
        ...row, runs: seeds.size, readyMedian: median(ready), retryMedian: median(retries),
        interrupted: row.failures - retries.length, ...trialStats(trialTotals)
    }));
    fs.mkdirSync(output, { recursive: true });
    for (const [name, rows] of Object.entries({ runs, lives, stages: stageRows, pairs:pairedRows(runs) })) {
        if (!rows.length) continue;
        writeCsv(path.join(output, name + '.csv'), rows);
        console.log(name + '.csv — ' + rows.length);
    }
}

if (require.main === module) {
    try {
        if (process.argv.length !== 4) throw Error('node tools/technique-study-export.js INPUT_DIRECTORY OUTPUT_DIRECTORY');
        exportStudy(process.argv[2], process.argv[3]);
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
