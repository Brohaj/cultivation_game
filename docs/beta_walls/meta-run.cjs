// Запуск из корня проекта через CLI Node. Никаких сохранений игрока.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const local = require('node:module').createRequire(path.resolve('package.json'));
const api = local('./tools/playtest-strategy');
const makeStrategy = api.createStrategy;
const { schools, bodies, search, controlSeeds } = require('./meta-config.cjs');
let id, school, target, cap, variant, spring, body, farm, report;
// Меняем только решения бота, не API игры. Выбор секты меняется после получения чертежа.
// Отложить траты при подготовке испытаний может только ветка Весны.
const loc = ['spirit_forest', 'beast_cave', 'forgotten_ruins', 'demon_abyss'];
const ids = loc.flatMap((id, i) => (i === 3 ? ['ascend_' + id] : ['ascend_' + id, 'ascend2_' + id]));
const choices = [
    [0, 1],
    [1, 0],
    [1, 0],
    [1, 0],
    [0, 1],
    [0, 0],
    [1, 0],
  ],
  stageNames = ['seed', 'lake', 'gift', 'herd', 'memory', 'open', 'breath'];
api.createStrategy = (ctx, options) => {
  const g = ctx.run('game'),
    { locations, adventures } = ctx.run('({locations:LOCATIONS,adventures:ADVENTURES})'),
    defs = ids.map((id) => adventures.find((x) => x.id === id));
  let offset = 0,
    born = g.years,
    life = 1,
    bot,
    wait = false,
    started = spring;
  const stamp = () => ({
    life,
    t: offset + g.years - born,
    at: g.realmIndex + '.' + g.subLevel,
    body: g.prestige.lastBody,
  });
  const marks = {},
    levels = [];
  const upgrades = [];
  report = { marks, levels, upgrades };
  // Включая бесплатный по времени автоматический выбор Воплощения Дао.
  const ascend = g.ascendTechnique;
  g.ascendTechnique = function (id) {
    const info = this.getTechAscendInfo(id);
    if (!ascend.call(this, id)) return false;
    upgrades.push({ ...stamp(), id, from: info.from, to: info.to, cost: info.essence });
    return true;
  };
  const stats = report.stats = {};
  const count = key => { stats[key] = (stats[key] || 0) + 1; };
  function update() {
    if (!spring) return;
    if (g.canPlantSpringSeed()) g.plantSpringSeed();
    for (const key of Object.keys(g.prestige.spring?.marks || {})) marks[key] ??= stamp();
    while (levels.length < g.getSpringLevel(true)) levels.push(stamp());
  }
  const joins = (report.joins = []),
    buys = (report.buys = []),
    births = (report.births = []),
    attempts = (report.attempts = []);
  const hasWard = () => g.prestige.unlockedFormations.includes('wardCircle');
  const actual = () => g.prestige.lastBody === body && (!spring || g.getSpringLevel() === 4);
  const note = () => {
    if (hasWard() && !report.plan) {
      assert.equal(g.sect?.id, 'abyss_cult');
      assert.ok(g.sect.rank >= g.getSectFormationRank());
      report.plan = { ...stamp(), rank: g.sect.rank, need: g.getSectFormationRank() };
    }
  };
  const birth = () => {
    births.push({
      ...stamp(),
      stars: g.getBodyAscensionLevel(g.prestige.lastBody),
      slots: g.getMaxTechSlots(),
    });
  };
  birth();
  // До Воздуха сохраняем верность школе. За чертежом идём отдельной
  // жизнью, если Нефрит уже пришлось сменить на Культ.
  const follow = () => {
    note();
    const wish = spring && g.getSpringLevel(true) < 4 ? 'jade_purity'
        : cap && !hasWard() ? 'abyss_cult' : target;
    if (g.sect && (g.sect.id === wish || !g.canLeaveSect() || !g.meetsSectRequirements(wish))) return;
    const dest = g.meetsSectRequirements(wish) ? wish : 'jade_purity';
    if (!g.meetsSectRequirements(dest)) return;
    if (g.sect) {
      if (!g.leaveSect()) return;
      assert.equal(g.daoLevel, 0);
    }
    assert.ok(g.canJoinSect(dest) && g.joinSect(dest));
    assert.ok(joins.filter(row => row.life === life).length < 2);
    joins.push({ ...stamp(), id: dest });
    note();
  };
  function logRoll(at, st, res, after, dao, ward, sect, rank) {
    attempts.push([life, st.t, at, after, res, dao, ward, sect, rank]);
    if (res === 'ascension') {
      assert.ok(actual() && sect === target && (cap ? ward > 0 : !ward));
      report.asc = stamp();
    }
  }
  {
    const offer = g.resolveAbyssChoice;
    g.resolveAbyssChoice = function (decision) {
      // На последней стене можно обменять лишние годы на ци.
      if (decision === 'accepted' && g.realmIndex === 9 && g.subLevel >= 3 &&
          g.characterAge() + 500 < g.maxAge() * .75 && (g.getSpringLevel() === 4 || g.getEffectiveDemonChance() < .15))
        decision = 'devoured';
      const ok = offer.call(g, decision);
      if (ok) count(decision);
      return ok;
    };
    const battle = g.trySectDefense;
    g.trySectDefense = function () {
      if (g.getFlameBattle().enabled) count('duels');
      return battle.call(g);
    };
    const commit = g.commitHiddenSetback;
    g.commitHiddenSetback = function (fall) {
      if (fall.hiddenGuard) count('hiddenGuard');
      if (fall.moonSoul) count('soul');
      if (fall.spring) count('spring');
      commit.call(g, fall);
    };
    const roll = g.breakthrough;
    g.breakthrough = function () {
      const a = stamp(),
        sect = g.sect?.id,
        dao = g.daoLevel,
        ward = g.formations.wardCircle || 0,
        r = roll.call(g);
      if (r.defense) count(r.defense);
      logRoll(a.at, a, r.result, stamp().at, dao, ward, sect, g.getSpringLevel());
      return r;
    };
  }
  const retry = n => !g.flags.betrayedSect && g.isSpringStageBlocked(n);
  const want = (k) => (!marks[stageNames[k]] || (k === 2 && retry(2)) || (k === 4 && retry(3)) || (k === 6 && retry(4)))
    && !g.completedAdventures.includes(ids[k]);
  const needs = (j) => (want(j * 2) ? (j < 3 && want(j * 2 + 1) ? 2 : 1) : j < 3 && want(j * 2 + 1) ? 2 : 0);
  const mustHome = () => marks.seed && marks.seed.life < life && (!marks.home || retry(1));
  const canWork = () => !!mustHome() || ids.some((id, k) => want(k));
  const plan = {
    busy: () => started && !levels[3] && canWork(),
    reserveEssence: () => plan.busy() ? Math.max(0, ...defs.map((d,k) => want(k) ? d.ascendCost.essence : 0)) : 0,
    saveStones: () => wait && plan.busy(),
    join() {
      follow();
      if (g.sect?.id === 'hidden_hermit' && !g.flags.mirrorChoice) {
        const choices = g.getMirrorChoices();
        const pick = ['moon_lake','crimson_flame','jade_purity','abyss_cult'].find(k => choices.includes(k));
        if (pick && g.chooseMirror(pick)) count('mirror_' + pick);
      }
      if (plan.keepPills() && g.realmIndex >= 5 && !plan.saveStones()) {
        const reserve = g.getMoonReserve();
        const protective = reserve.queue.length < reserve.capacity;
        const recipe = protective ? 'return' : 'full';
        if (protective || (reserve.native && g.realmIndex >= 8 && g.qi < g.qiNeeded() * .5)) {
          const desired = g.getMoonRecipe(recipe);
          const dust = (g.getRefineCost(1) * Math.max(0, desired.refined - g.refinedPills)) + desired.dust;
          if (g.artifactDust >= dust) {
            while (g.refinedPills < desired.refined && g.canRefinePill(1)) g.refinePillTier(1);
            if (g.craftMoonPill(recipe)) count('made_' + recipe);
          } else if (protective && reserve.native && g.flags.demonFailsafeUsed && g.getSpringLevel() !== 4 &&
                     g.realmIndex >= 8 && g.canBreakthrough() && !g.getMoonSoulProtection()) {
            while (g.refinedPills < g.getMoonRecipe('soul').refined && g.canRefinePill(1)) g.refinePillTier(1);
            if (g.craftMoonPill('soul')) count('made_soul');
          }
        }
      }
    },
    keepPills: () => g.sect?.id === 'moon_lake' || g.getMirrorSect() === 'moon_lake',
    adjustTechniques(chosen) {
      const pin = (id) => {
        if (!chosen.length || !g.hasTechnique(id) || chosen.includes(id)) return;
        chosen[chosen.length - 1] = id;
      };
      if (g.sect?.id === 'hidden_hermit' && g.flags.mirrorChoice) pin('dao_heart_mirror');
      if (!g.canBreakthrough() || g.daoLevel < g.getRequiredDaoLevel() || !g.flags.demonFailsafeUsed) return;
      if (g.sect?.id === 'jade_purity') pin('jade_barrier');
      if (g.sect?.id === 'crimson_flame') pin('flame_tempering');
    },
    prepare() {
      if (g.realmIndex < 6 || !g.flags.demonFailsafeUsed || g.getEffectiveDemonChance() <= .05) return false;
      const seal = g.getJadeSeal();
      if (seal.equipped && !seal.used && g.maxAge() - g.characterAge() > 5 * (seal.cost - seal.points) + 5) {
        if (!seal.canSeal) return true;
        if (g.bindJadeSeal()) count('seals');
      }
      return false;
    },
  };
  bot = makeStrategy(ctx, { ...options, plan });
  const act = bot.act,
    reb = bot.rebirth,
    select = g.selectFormation,
    buy = g.buyFormation;
  g.selectFormation = (k, ...args) =>
    ['qiPillar', ...(cap ? ['wardCircle'] : []),
        ...(school === 2 ? ['alchemyFurnace'] : school === 1 ? ['bladeArena'] : []),
        ...(!cap || (school !== 1 && school !== 2) ? ['breakthroughAltar'] : [])].includes(k) &&
    select.call(g, k, ...args);
  g.buyFormation = (k, ...args) => {
    if (k === 'wardCircle' && (!cap || g.sect?.id !== target || (g.formations[k] || 0) >= cap)) return false;
    const stones = g.stones,
      ok = buy.call(g, k, ...args);
    if (k === 'wardCircle' && ok) {
      note();
      assert.ok(report.plan && g.formations[k] <= g.daoLevel && g.formations[k] <= cap);
      buys.push({
        ...stamp(),
        dao: g.daoLevel,
        n: g.formations[k],
        cost: stones - g.stones,
        sect: g.sect?.id,
      });
    }
    return ok;
  };
  function choose() {
    let a = g.activeAdventures[0];
    if (!a) return;
    for (let i = 0; i < 4 && a === g.activeAdventures[0] && a.awaitingChoice; i++) {
      const k = ids.indexOf(a.id);
      if (k < 0) {
        const def = adventures.find((v) => v.id === a.id);
        if (!def.steps[a.currentStep].choices.some((_, idx) => g.chooseAdventureOption(0, idx))) break;
        continue;
      }
      let idx = choices[k][a.currentStep];
      if (k === 2 && marks.gift && !retry(2)) idx = 0;
      assert.ok(g.chooseAdventureOption(0, idx), 'choice ' + k + ' ' + idx);
    }
  }
  function travel() {
    if (g.expedition) return;
    if (g.activeAdventures.length) {
      choose();
      return;
    }
    wait = false;
    const safeTrip = (j) => {
      const l = loc[j],
        hero = bot.gear.previewCombat(),
        ref = locations.find((x) => x.id === l);
      if (!hero.canStartExpedition(l) || hero.getCombatPower() < hero.getEffectiveDangerLevel(ref))
        return false;
      bot.gear.equip('combat');
      return g.startExpedition(l);
    };
    if (mustHome() && safeTrip(0)) return;
    const trips = [];
    for (let j = 0; j < 4; j++) {
      const tier = needs(j);
      if (!tier) continue;
      const l = loc[j],
        wins = g.expeditionCompletions[l] || 0,
        required = g.getLocationAscensionRequirement(l, tier);
      if (wins < required) {
        trips.push(j);
        continue;
      }
      const k = 2 * j + (g.ascendedLocations[l] || 0);
      if (!g.adventureRumors.some((a) => a.id === ids[k])) continue;
      const c = defs[k].ascendCost;
      wait = true;
      if (
        g.stones < c.stones ||
        g.daoEssence < c.essence ||
        g.artifactDust < c.dust + (k === 2 && (!marks.gift || retry(2)) ? 30 : 0)
      )
        continue;
      assert.ok(g.acceptAdventure(ids[k]));
      choose();
      return;
    }
    for (const j of trips) if (safeTrip(j)) return;
    if (wait && g.realmIndex >= 2 && g.daoLevel < g.getRequiredDaoLevel())
      for (const j of [3, 2, 1, 0]) if (safeTrip(j)) return;
  }
  const usual = options.policy.karma;
  bot.act = () => {
    update();
    note();
    const canRetire = g.realmIndex >= 3 && g.characterAge() >= 150;
    if (canRetire && cap && hasWard() && g.flags.betrayedSect && g.sect?.id !== target) {
      bot.gear.equip('legacy');
      return 'retire';
    }
    if (
      canRetire &&
      !spring &&
      ['wandering_warrior', 'alchemist_heir'].includes(body) &&
      !actual() &&
      g.isBodyUnlocked(body) &&
      g.maxAge() - g.characterAge() > 5
    ) {
      bot.gear.equip('legacy');
      return 'retire';
    }
    // Считаем только первую 10.1 именно в нужном теле и секте.
    const finish = g.realmIndex === 9 && g.subLevel === 4;
    if (finish) {
      follow();
      if (!actual() || g.sect?.id !== target || (cap && !hasWard())) {
        if (canRetire) {
          bot.gear.equip('legacy');
          return 'retire';
        }
        return;
      }
      if (cap && !g.formations.wardCircle) {
        if (!g.isFormationSelected('wardCircle')) g.selectFormation('wardCircle');
        if (!g.buyFormation('wardCircle')) {
          g.setActivity(g.getSectPracticeActivity());
          return;
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const offer = g.getCoreTechniqueOffer();
      if (!offer?.affordable) break;
      const k = offer.ids.includes('stone_meditation') ? 'stone_meditation' : offer.ids[0];
      assert.ok(g.learnCoreTechnique(k));
    }
    if (plan.busy() && g.realmIndex >= 2) travel();
    update();
    const res = act();
    if (res === 'blocked' || res === 'retire') {
      assert.ok(canRetire);
      return 'retire';
    }
    return res;
  };
  bot.rebirth = () => {
    // Задержка после получения ранга может закончить жизнь раньше
    // следующего хода. Пока школа ещё известна, фиксируем её чертёж.
    note();
    update();
    offset += g.years - born;
    if (spring && marks.seed) options.policy.bodies = ['peasant'];
    if (variant === 'trust')
      options.policy.karma = life === 1 ? ['wealth', 'pathMemory'] : ['formationRank', ...usual];
    const r = reb();
    born = g.years;
    life++;
    birth();
    wait = false;
    return r;
  };
  return bot;
};
const { runPlaytest } = local('./tools/playtest');
function run(name, decisionSeconds = 0) {
  const [ix, schoolId, seed] = name.split('-').map(Number);
  id = ix;
  school = schoolId;
  target = schools[school];
  [body, cap, variant] = id < 10 ? [bodies[id >> 1], id % 2 ? 12 : 0] : search[id - 10];
  spring = body === 'spring';
  if (spring) body = 'peasant';
  farm = ['fortune_child', 'sect_genius', 'demon_heir', 'dao_hermit'].includes(body);
  const pref = spring ? ['merchant_son', 'peasant'] : [...new Set([body, 'merchant_son', 'peasant'])];
  const { result: r } = runPlaytest({
    seed,
    decisionSeconds,
    target: '10.1',
    sect: target,
    farm,
    lives: 20,
    years: 30000,
    strategy: { bodies: pref, artifactSets: true, artifactForge: false, artifactFusion: false,
                ascendTechniques: process.env.ASCEND_TECHNIQUES !== '0' },
  });
  const lives = r.lives.map(
    ({ years, body, peak, end, reason, sect, age, stones, dao, artifactStats: a }) => ({
      years,
      body,
      peak,
      end,
      reason,
      sect,
      age,
      stones,
      dao,
      swaps: a.swaps,
    }),
  );
  const info = {
    id,
    school,
    seed,
    body: spring ? 'spring' : body,
    cap,
    variant,
    elapsed: r.elapsed,
    ascendTechniques: r.policy.ascendTechniques,
    input: r.input,
    stop: r.stop,
    lives,
    ...report,
  };
  assert.equal(
    r.elapsed,
    lives.reduce((a, b) => a + b.years, 0),
  );
  assert.equal(r.reached, !!info.asc);
  if (r.reached) assert.equal(info.asc.t, r.elapsed);
  return info;
}

// Одиночный запуск либо полная сетка. Каждый журнал однозначно задаётся тройкой:
// номер стратегии, индекс школы и seed. Используйте пустую папку для новой версии игры.
module.exports = {run};
if (require.main !== module) return;
const [dir, ...keys] = process.argv.slice(2);
if (!dir) throw Error('node docs/beta_walls/meta-run.cjs <папка журналов> [5-3-1 ...]');
const control = keys[0] === '--controls';
if (control) {
  process.env.ASCEND_TECHNIQUES = '0';
  keys.shift();
}
fs.mkdirSync(dir, { recursive: true });
function valid(key) {
  if (!/^\d+-\d+-\d+$/.test(key)) return false;
  const [i, s, n] = key.split('-').map(Number);
  return [i, s, n].join('-') === key && i < 20 && s < 5 && n >= 1 && n <= (i < 10 ? 100 : 20);
}
const output = (key) => path.join(dir, key + '.json');
if (keys.length) {
  for (const key of keys) {
    if (!valid(key)) throw Error('Неизвестный вариант ' + key);
    if (fs.existsSync(output(key))) continue;
    const a = run(key, Number(process.env.CLICK_SECONDS || 0));
    fs.writeFileSync(output(key) + '.part', JSON.stringify(a));
    fs.renameSync(output(key) + '.part', output(key));
    console.log(key, a.stop, a.elapsed, a.lives.length);
  }
} else {
  const queue = [];
  for (let n = 1; n <= 100; n++)
    for (let i = 0; i < (n <= 20 ? 20 : 10); i++)
      for (let s = 0; s < 5; s++) {
        if (control && n > controlSeeds(i, s)) continue;
        const key = [i, s, n].join('-');
        if (valid(key) && !fs.existsSync(output(key))) queue.push(key);
      }
  const exec = require('node:util').promisify(require('node:child_process').execFile);
  async function worker() {
    while (queue.length) {
      const result = await exec(process.execPath, [__filename, dir, ...queue.splice(0, 5)], {
        windowsHide: true,
      });
      process.stdout.write(result.stdout);
    }
  }
  Promise.all(Array.from({ length: Math.min(8, require('node:os').availableParallelism()) }, worker)).catch(
    (e) => {
      console.error(e);
      process.exitCode = 1;
    },
  );
}
