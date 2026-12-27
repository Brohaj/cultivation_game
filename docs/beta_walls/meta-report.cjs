// node docs/beta_walls/meta-report.cjs <без задержки> <секунда на действие>
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { schools, bodies, search } = require('./meta-config.cjs');
const dirs = process.argv.slice(2);
const counts = { lives: 0, attempts: 0, buys: 0, deaths: 0, retirements: 0, ascensions: 0 };
function check(a) {
  const { seed, id, school, stop, elapsed, lives, births, joins, attempts, buys, levels, plan, body, cap } =
    a;
  const [expectedBody, expectedCap, variant] = id < 10 ? [bodies[id >> 1], id % 2 ? 12 : 0] : search[id - 10];
  assert.ok(seed >= 1 && seed <= (id < 10 ? 100 : 20) && schools[school]);
  assert.equal(body, expectedBody);
  assert.equal(cap, expectedCap);
  assert.equal(a.variant, variant);
  assert.ok(['target', 'lives', 'years'].includes(stop));
  assert.equal(births.length, lives.length);
  assert.equal(births[0].t, 0);
  assert.equal(births[0].body, 'peasant');
  assert.ok(elapsed <= 30000 && lives.length <= 20);
  if (stop === 'years') assert.equal(elapsed, 30000);
  if (stop === 'lives') assert.equal(lives.length, 20);
  let t = 0;
  for (const [i, row] of lives.entries()) {
    assert.equal(births[i].life, i + 1);
    assert.equal(births[i].body, row.body);
    assert.equal(births[i].t, t);
    if (row.reason === 'retire') assert.ok(row.age >= 150 && +row.end >= 3);
    t += row.years;
  }
  assert.equal(t, elapsed);
  if (plan) {
    assert.ok(plan.rank >= plan.need && plan.need >= 2);
    assert.ok(joins.some((j) => j.id === 'abyss_cult' && j.life === plan.life && j.t <= plan.t));
  }
  for (const b of buys) {
    assert.ok(plan && b.t >= plan.t && b.cost > 0 && b.n <= b.dao && b.n <= cap);
    assert.equal(b.sect, schools[school]);
  }
  for (const j of joins) {
    if (j.id === 'abyss_cult') assert.ok(j.life >= 3);
    if (j.id === 'hidden_hermit') assert.ok(j.life >= 4);
    if (j.body !== 'sect_genius') assert.ok(+j.at >= [1, 3, 3, 5, 7][schools.indexOf(j.id)]);
  }
  const spring = body === 'spring';
  const success = stop === 'target';
  const last = lives.at(-1),
    fin = attempts.at(-1);
  const unlock = spring ? levels[3] : births.find((b) => b.body === body);
  if (spring && unlock) {
    for (const k of ['seed', 'home', 'gift', 'lake', 'herd', 'memory', 'open', 'breath'])
      assert.ok(a.marks[k].t <= unlock.t);
    assert.ok(a.marks.home.life > a.marks.seed.life);
    assert.equal(unlock.body, 'peasant');
  }
  assert.equal(attempts.filter((r) => r[4] === 'ascension').length, +success);
  if (success) {
    assert.ok(unlock && unlock.t <= elapsed);
    assert.equal(last.body, spring ? 'peasant' : body);
    assert.equal(last.sect, schools[school]);
    assert.equal(last.end, '10.1');
    assert.equal(fin[2], '9.4');
    assert.equal(fin[3], '10.1');
    assert.equal(fin[4], 'ascension');
    assert.ok(fin[5] >= 28);
    assert.equal(fin[7], last.sect);
    assert.equal(fin[8], spring ? 4 : 0);
    assert.equal(fin[1], elapsed);
    assert.equal(fin[0], lives.length);
    assert.ok(!cap || buys.some((b) => b.life === lives.length && b.n === fin[6]));
    assert.ok(cap ? fin[6] > 0 && fin[6] <= cap : fin[6] === 0);
  }
  const deaths = lives.filter((r) => r.reason === 'death').length,
    ret = lives.filter((r) => r.reason === 'retire').length;
  counts.lives += lives.length;
  counts.attempts += attempts.length;
  counts.buys += buys.length;
  counts.deaths += deaths;
  counts.retirements += ret;
  counts.ascensions += Number(success);
  const join = joins.find((j) => j.id === schools[school]);
  return {
    id,
    school,
    seed,
    body,
    delay: a.input.seconds,
    clicks: a.input.clicks,
    paused: a.input.paused,
    technique_clicks: (a.input.byAction.equipTechnique || 0) + (a.input.byAction.unequipTechnique || 0),
    gear_clicks: a.input.byAction.equipArtifact || 0,
    practice_clicks: a.input.byAction.setActivity || 0,
    pill_clicks: a.input.byAction.usePill || 0,
    alchemy_clicks: (a.input.byAction.refinePillTier || 0) + (a.input.byAction.craftMoonPill || 0),
    mission_clicks: a.input.byAction.completeSectMission || 0,
    donations: a.input.byAction.donateStones || 0,
    ...Object.fromEntries(['jade','flame','duels','moon','soul','made_return','made_full','made_soul','accepted',
      'devoured','mirror_jade_purity','mirror_moon_lake','mirror_crimson_flame','mirror_abyss_cult','hiddenGuard','spring']
      .map(k => [k, a.stats[k] || 0])),
    sect: schools[school],
    ward_cap: cap,
    policy: variant || 'normal',
    stop,
    years: elapsed,
    lives: lives.length,
    deaths,
    retirements: ret,
    demons: attempts.filter((r) => r[4] === 'demon').length,
    body_year: unlock?.t ?? null,
    body_life: unlock?.life ?? null,
    body_life_end: unlock ? lives[unlock.life - 1].reason : null,
    body_life_sect: unlock ? lives[unlock.life - 1].sect : null,
    years_after_body: unlock && success ? elapsed - unlock.t : null,
    school_year: join?.t ?? null,
    blueprint_year: plan?.t ?? null,
    blueprint_rank: plan?.rank ?? null,
    first_ward_year: buys[0]?.t ?? null,
    ward_cost: buys.reduce((sum, b) => sum + b.cost, 0),
    finish_ward: success ? fin[6] : null,
    finish_stars: success ? births.at(-1).stars : null,
    attempts_9_4: attempts.filter((r) => r[2] === '9.4').length,
    pacts: attempts.filter((r) => r[4] === 'abyssChoice').length,
    final_body: last.body,
    final_sect: last.sect,
    final_stage: last.end,
    peak: Math.max(...lives.map((l) => +l.peak)),
  };
}
function write(file, txt) {
  const dest = path.join(__dirname, file);
  fs.writeFileSync(dest + '.tmp', txt);
  fs.renameSync(dest + '.tmp', dest);
}
module.exports = { check, write };
if (require.main !== module) return;
if (dirs.length !== 2) throw Error('Укажите две папки с результатами meta-run.cjs');
const rows = [];
for (const [delay, dir] of dirs.entries()) {
  for (let id = 0; id < 10; id++) {
    for (let school = 0; school < 5; school++) {
      for (let seed = 1; seed <= 20; seed++) {
        const name = [id, school, seed].join('-') + '.json';
        const raw = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
        try {
          assert.deepEqual([raw.id, raw.school, raw.seed, raw.input.seconds], [id, school, seed, delay]);
          assert.equal(Object.values(raw.input.byAction).reduce((a,b) => a+b, 0), raw.input.clicks);
          const row = check(raw);
          rows.push(row);
        } catch(e) { console.error(dir, name); throw e; }
      }
    }
  }
}
const keys = Object.keys(rows[0]);
const cols = ['id','school','seed','delay','stop','years','lives','deaths','retirements','demons',
  'body_year','clicks','technique_clicks','gear_clicks','practice_clicks','paused'];
const pack = { keys: cols, rows: rows.map(r => cols.map(k => r[k])) };
write('pilot_runs.csv', [keys.join(','), ...rows.map(r => keys.map(k=>r[k]).join(','))].join('\n')+'\n');
write('pilot_data.js', 'window.META=' + JSON.stringify(pack) + ';\n');
console.log(JSON.stringify({series:rows.length,...counts}));
