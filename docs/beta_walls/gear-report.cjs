// Сводка парных серий. Подробные журналы остаются в каталоге опыта.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [dir, output] = process.argv.slice(2);
if (!dir || !output) throw Error('Укажите каталог серий и имя нового CSV');

const groups = new Map();
const rows = [];
const sum = (xs, fn) => xs.reduce((s,x) => s + fn(x), 0);
const count = (xs, fn) => xs.filter(fn).length;
function median(values) {
    const xs = [...values].sort((a,b) => a-b);
    return xs.length ? (xs[Math.floor(xs.length/2)] + xs[Math.ceil(xs.length/2)-1])/2 : null;
}

for (const file of fs.readdirSync(dir).sort()) {
    const parts = /^(main|wardHold|wardTrust)-([a-z_]+)-(\d+)(?:-([A-Za-z]+))?\.json$/.exec(file);
    if (!parts) continue;
    const [,experiment,sect,seed,gear='fixed'] = parts;
    const r = JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
    assert.ok(r.formationRanks && r.target === '10.1' && r.experiment === experiment && r.sect === sect);
    assert.equal(r.seed, Number(seed));
    const lives = r.lives;
    const years = lives.flatMap(l => Object.values(l.detail.years));
    const recoveries = lives.flatMap(l => l.recoveries);
    const stats = lives.map(l => l.artifactStats);
    const firstFusion = stats.find(x => x.firstFusion)?.firstFusion;
    const recovery = recoveries.filter(f => f.outcome === 'fail' && f.yearsToReady != null);
    const row = {
        experiment,sect,gear,seed:r.seed,stop:r.stop,lives:lives.length,years:r.elapsed,
        finish_body:lives.at(-1).body, peak:Math.max(...lives.map(l=>Number(l.peak))),
        entered:count(lives,l=>l.detail.joins.some(j=>j.id===sect)),
        trust:count(lives,l=>l.rebirth?.purchases.some(p=>p.id==='formationRank')),
        deaths:count(lives,l=>l.reason==='death'), retreats:count(lives,l=>l.reason==='retire'),
        death_after_demon:count(lives,l=>{
            const last=l.detail.attempts.at(-1);
            return l.reason==='death' && last?.result==='demon' && l.year-last.year===1;
        }),
        failures:sum(lives,l=>l.failures), demons:count(recoveries,f=>f.outcome==='demon'),
        qi_only:sum(years,y=>y.qi), dao_only:sum(years,y=>y.dao),
        both:sum(years,y=>y.both), ready:sum(years,y=>y.ready), trip:sum(years,y=>y.trip),
        normal_recovery_years:sum(recovery,f=>f.yearsToReady),
        swaps:sum(stats,s=>s.swaps), rolls:sum(stats,s=>s.attempts), successes:sum(stats,s=>s.successes),
        scrolls:sum(stats,s=>s.scrolls), protected:sum(stats,s=>s.protected),
        maxed:sum(stats,s=>s.maxed), fusions:sum(stats,s=>s.fusions),
        first_fusion:firstFusion?.at || '', fusion_slot:firstFusion?.slot || ''
    };
    assert.equal(row.years, row.qi_only+row.dao_only+row.both+row.ready);
    const key = [experiment,sect,gear].join('/');
    if (!groups.has(key)) groups.set(key,new Map());
    const group = groups.get(key);
    assert.ok(!group.has(r.seed));
    group.set(r.seed,row);
    rows.push(row);
}
assert.ok(rows.length);
for (const [key,group] of groups) {
    const all=[...group.values()], ok=all.filter(x=>x.stop==='target');
    const baseline=groups.get(key.startsWith('wardTrust/') ? 'wardHold/abyss_cult/sets' : key.replace(/[^/]+$/, 'fixed'));
    const paired=[];
    for (const x of ok) {
        const base=baseline?.get(x.seed);
        if (base?.stop==='target') paired.push(x.years-base.years);
    }
    console.log(key, {
        reached:ok.length, total:all.length, third:count(ok,x=>x.lives===3),
        medianYears:median(ok.map(x=>x.years)), medianLives:median(ok.map(x=>x.lives)),
        paired:paired.length, faster:count(paired,d=>d<0), medianDelta:median(paired),
        deaths:sum(all,x=>x.deaths), afterDemon:sum(all,x=>x.death_after_demon),
        medianSwaps:median(all.map(x=>x.swaps)), fusions:sum(all,x=>x.fusions)
    });
}
rows.sort((a,b)=>a.experiment.localeCompare(b.experiment)||a.sect.localeCompare(b.sect)||a.seed-b.seed||a.gear.localeCompare(b.gear));
const csv = [Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(row=>row.join(';')).join('\n');
fs.writeFileSync(output,csv+'\n',{flag:'wx'});
