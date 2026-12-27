// Сборка карты из исходных журналов meta-run.cjs. Обновляем файлы только после полной проверки.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { controlSeeds } = require('./meta-config.cjs');
const { check, write } = require('./meta-report.cjs');

function summarize(a) {
  const row = check(a);
  const clicks = a.input.byAction.ascendTechnique || 0;
  assert.equal(Object.values(a.input.byAction).reduce((x,y) => x + y, 0), a.input.clicks);
  assert.equal(a.input.seconds, 1);
  assert.ok(clicks <= a.upgrades.length);
  if (!a.ascendTechniques) assert.equal(clicks, 0);
  // Из всех маршрутов только Отшельник Дао может получить встроенное автовознесение.
  if (a.body !== 'dao_hermit') assert.equal(clicks, a.upgrades.length);
  for (const u of a.upgrades) {
    assert.ok(u.cost > 0 && u.t <= a.elapsed && u.t >= a.births[u.life - 1].t);
    assert.equal(u.body, a.births[u.life - 1].body);
    assert.ok(+u.at >= 3 && +u.at <= 9.4);
  }
  // У Весны IV свой эффект, который удерживает ступень. Не приписываем его Скрытой.
  const demons = a.attempts.filter(r => r[4] === 'demon');
  const hidden = demons.filter(r => r[7] === 'hidden_hermit' && +r[2] >= 6 && r[8] !== 4);
  const short = hidden.filter(r => Math.floor(+r[2]) - Math.floor(+r[3]) === (+r[2] >= 8 ? 2 : 1));
  // На 8-й и 9-й ступенях обычное падение составляет три ступени.
  // Считаем близость смерти по времени, без предположения о её причине.
  const late = demons.filter(r => +r[2] >= 8 && r[7] === row.sect && r[8] !== 4);
  const soft = r => Math.floor(+r[2]) - Math.floor(+r[3]) < 3;
  const diesSoon = ([life, t]) => {
    const hero = a.lives[life - 1];
    const end = a.births[life - 1].t + hero.years;
    return hero.reason === 'death' && end >= t && end - t <= 1;
  };
  return {
    ...row,
    attempts: a.attempts.length,
    tech_ascensions: a.upgrades.length,
    ascend_clicks: clicks,
    ascend_essence: a.upgrades.reduce((s,u) => s + u.cost, 0),
    first_ascend: a.upgrades[0]?.t ?? null,
    legendary: a.upgrades.filter(u => u.to === 'legendary').length,
    setbacks: demons.filter(r => +r[3] < +r[2]).length,
    realm_setbacks: demons.filter(r => Math.floor(+r[3]) < Math.floor(+r[2])).length,
    body_demons: demons.filter(r => a.body === 'spring' ? r[8] === 4 : a.births[r[0]-1].body === a.body).length,
    late_full: late.filter(r => !soft(r)).length,
    late_full_deaths: late.filter(r => !soft(r) && diesSoon(r)).length,
    late_soft: late.filter(soft).length,
    late_soft_deaths: late.filter(r => soft(r) && diesSoon(r)).length,
    hidden_falls: hidden.length,
    hidden_reduced: short.length,
    last_quest: a.body === 'spring' && !a.marks.breath ? 0 : a.body === 'spring' ? 1 : null,
  };
}

function collect(dir, control) {
  const rows = [];
  for (let id = 0; id < (control ? 10 : 20); id++) {
    for (let school = 0; school < 5; school++) {
      const count = control ? controlSeeds(id, school) : id >= 10 ? 20 : 100;
      for (let seed = 1; seed <= count; seed++) {
        const name = [id, school, seed].join('-') + '.json';
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
          assert.deepEqual([raw.id, raw.school, raw.seed, raw.ascendTechniques], [id, school, seed, !control]);
          rows.push(summarize(raw));
        } catch (e) {
          console.error(dir, name);
          throw e;
        }
      }
    }
  }
  assert.equal(rows.length, control ? 360 : 6000);
  return rows;
}

function pack(rows) {
  const keys = ['id','school','seed','stop','years','lives','deaths','retirements','demons','body_year',
    'clicks','technique_clicks','gear_clicks','practice_clicks','tech_ascensions','ascend_essence','finish_ward',
    'setbacks','realm_setbacks'];
  return 'window.META=' + JSON.stringify({keys, rows: rows.map(r => keys.map(k => r[k]))}) + ';\n';
}
function csv(rows) {
  const keys = Object.keys(rows[0]);
  return [keys.join(','), ...rows.map(r => keys.map(k => r[k]).join(','))].join('\n') + '\n';
}
module.exports = { summarize, collect, pack, csv };
if (require.main !== module) return;
const [main, control] = process.argv.slice(2);
if (!main || !control) throw Error('Укажите папки с 6 000 журналами серии и 360 контрольными журналами');
const runs = collect(main, false);
const off = collect(control, true);
write('balance_runs.csv', csv(runs));
write('ascension_control.csv', csv(off));
write('data.js', pack(runs));
for (const rows of [runs.slice(0,5000), runs.slice(5000), off.filter(r=>r.seed<=20), off.filter(r=>r.seed>20)]) {
  const total = key => rows.reduce((s,r) => s + r[key], 0);
  console.log({ runs: rows.length, wins: rows.filter(r => r.stop === 'target').length,
    lives: total('lives'), attempts: total('attempts'), upgrades: total('tech_ascensions') });
}
