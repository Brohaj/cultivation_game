// node docs/beta_walls/spring-report.cjs [каталог с журналами iv-* и bare-*]
// Данные прошлой серии изолированы от текущей карты метабилдов.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const logs = process.argv[2];
const output = path.join(__dirname, 'spring-data.js');
const schools = ['jade_purity', 'crimson_flame', 'moon_lake', 'abyss_cult', 'hidden_hermit'];

// В трёх выгрузках только числа и идентификаторы без кавычек и запятых.
function csv(name, size) {
    const file = path.join(__dirname, 'spring_iv_' + name + '.csv');
    const [header, ...lines] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
    const keys = header.split(',');
    assert.equal(lines.length, size, name);
    return lines.map(line => {
        const values = line.split(',');
        assert.equal(values.length, keys.length, line);
        return Object.fromEntries(keys.map((key, i) => {
            const v = values[i];
            return [key, v === '' ? null : Number.isFinite(+v) ? +v : v];
        }));
    });
}

function key(row) {
    return [row.seed, row.sect, row.spring_level, row.ward_cap].join('/');
}

function previousTrials() {
    if (!fs.existsSync(output)) return [];
    // Никогда не выполняем код из старой страницы.
    const match = fs.readFileSync(output, 'utf8').match(/^window\.WALLS\s*=\s*(\{.*\});?\s*$/s);
    if (!match) return [];
    try { return JSON.parse(match[1]).trials || []; }
    catch { return []; }
}

function fromLog(file, row) {
    const t = JSON.parse(fs.readFileSync(file, 'utf8'));
    const join = t.joins.find(j => j.sect === row.sect);
    const fields = {
        sect: t.sect, seed: t.seed, spring_level: t.rank, ward_cap: t.cap, life: t.life,
        success: +t.success, death: +!t.success, years_this_life: t.elapsed,
        years_from_zero_to_stop: t.prep + t.elapsed, peak: +t.peak, end: +t.end,
        age_at_stop: t.age, age_limit_at_stop: t.maxAge, reached_school: +!!join,
        school_join_age: join?.age, first_ward_age: t.buys[0]?.age, first_ward_12_age: t.buys[11]?.age,
        ward_level: t.buys.length, ward_cost: t.buys.reduce((s, b) => s + b.paid, 0),
        first_warded_demon: t.trace.filter(r => r.blockedFirst).length,
        reached_mahayana: +!!t.maha, mahayana_age: t.maha?.age,
        ward_at_first_mahayana: t.maha?.ward, years_after_mahayana: t.maha ? t.age - t.maha.age : null
    };
    for (const [k,v] of Object.entries(fields)) assert.equal(row[k], v ?? null, file + ' ' + k);
    return t.trace.map(r => [r.age, r.at, r.result, r.after, r.ward, r.dao, r.daoLost, r.sect]);
}

function checkRolls(row, rolls) {
    const counters = {
        rolls_9_4: 0, regular_failures: 0, pacts: 0, setbacks: 0, setbacks_9: 0,
        setbacks_9_4: 0, setbacks_from_sub_1: 0, setbacks_after_ward_12: 0,
        dao_levels_lost: 0, setback_sublevels_lost: 0
    };
    let stage = rolls[0][1], elapsed = 0, peak = +stage;
    for (const [age, at, result, after, ward, dao, lost, sect] of rolls) {
        assert.equal(at, stage);
        assert.ok(age >= elapsed && age <= row.age_at_stop);
        assert.ok(ward <= dao && ward <= row.ward_level);
        assert.ok(schools.includes(sect));
        if (at === '9.4') counters.rolls_9_4++;
        if (result === 'fail') counters.regular_failures++;
        if (result === 'abyssChoice') counters.pacts++;
        if (result === 'demon') {
            counters.setbacks++;
            if (at.startsWith('9.')) counters.setbacks_9++;
            if (at === '9.4') counters.setbacks_9_4++;
            if (at.endsWith('.1')) counters.setbacks_from_sub_1++;
            if (ward === 12) counters.setbacks_after_ward_12++;
            counters.dao_levels_lost += lost;
            counters.setback_sublevels_lost += (Math.floor(+at) - Math.floor(+after)) * 4 + Number(at.split('.')[1]) - 1;
        }
        stage = after;
        peak = Math.max(peak, +after);
        elapsed = age;
    }
    assert.equal(+stage, row.end);
    assert.equal(peak, row.peak);
    for (const [k,v] of Object.entries(counters)) assert.equal(row[k], v, key(row) + ' ' + k);
}

const trials = csv('sects', 400);
const preparation = csv('preparation', 20);
const direct = csv('direct', 40);
assert.equal(new Set(trials.map(key)).size, trials.length);
const cached = new Map(previousTrials().map(t => [key(t), t]));
let loaded = 0, reused = 0, total = 0;
for (const row of trials) {
    const tag = [row.spring_level === 4 ? 'iv' : 'bare', schools.indexOf(row.sect), row.ward_cap].join('-');
    const file = logs && path.join(logs, tag + '_' + row.seed + '.json');
    const prior = cached.get(key(row));
    if (file && fs.existsSync(file)) {
        row.rolls = fromLog(file, row);
        checkRolls(row, row.rolls);
        loaded++;
    } else if (prior?.rolls?.length && Object.keys(row).every(k => prior[k] === row[k])) {
        try {
            checkRolls(row, prior.rolls);
            row.rolls = prior.rolls;
            reused++;
        } catch { row.rolls = []; }
    } else row.rolls = [];
    total += row.rolls.length;
}
fs.writeFileSync(output, 'window.WALLS=' + JSON.stringify({trials, preparation, direct}) + ';\n');
console.log({loaded, reused, missing: trials.length - loaded - reused, total});
