// Отдельный профиль и управляемые броски. Каждый ход заканчивается на границе игрового года.
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { createContext } = require('../tests/test-support');
const { createStrategy } = require('./playtest-strategy');

const { compareRuns, describeComparison } = require('./playtest-compare');
const { catalog, normalizePolicy } = require('./playtest-policy');
const { createProgressTracker } = require('./playtest-progress');
const { trackTechniques } = require('./playtest-history');
const { createPlaytestClock } = require('./playtest-clock');
const { createSoulPlan, summarizeSoul } = require('./playtest-soul');

const HELP = `npm run endgame                         Махаяна перед прорывом в отдельном окне
npm run playtest -- --target 10.1        С нуля до Земного Бессмертного
npm run playtest -- --target 14.1 --open Вершина пути в отдельном окне
node tools/playtest.js --save hero.json --years 100 --json

  --strategy файл    JSON стратегии или массив именованных стратегий для сравнения
  --catalog          Показать идентификаторы техник, тел, улучшений и сект
  --mode adaptive    adaptive по ситуации, priority по списку, strict только из списка
  --techniques a,b   Список по убыванию приоритета. Без --mode используется strict
  --no-buy-slots     Не тратить карму на места техник
  --max-slots 3      Ограничить и покупки, и число практикуемых техник
  --decision-seconds 1  Считать действия и пропускать секунду между ними (0 — только счётчик)
  --seeds 3,10,19    Конкретные seed вместо --seed и --runs
  --target 9.4       Ступень и подуровень, от 0.1 до 14.1. По умолчанию 10.1
  --ready            Остановиться перед доступной попыткой прорыва с этой ступени
  --seed 12345       Начальное значение генератора случайных чисел
  --runs 1           Серии с последовательными seed
  --lives 12         Лимит жизней, включая текущую. После цели 10.1 по умолчанию 16
  --years 30000      Лимит лет без промежутков между жизнями. Для целей выше 10.1 — 100000
  --no-retire        Не рассеивать культивацию ради следующего тела
  --sect jade_purity Также crimson_flame, moon_lake, abyss_cult, hidden_hermit
  --route dao        Походы при нехватке Дао. early дополнительно требует менее 30% ци
  --save путь        Начать с копии обычного или подробного экспорта
  --out путь         Сохранить результат в новый JSON для ручного импорта
  --open             Открыть результат на паузе в отдельном Chromium
  --summary          Краткая сводка без истории по каждой жизни
  --json             Вывести отчёт для автоматической обработки
  --require-target   Код выхода 1, если хотя бы одна серия не дошла до цели`;

function integer(value, key, min, max) {
    if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) {
        throw new Error(`--${key} ожидает целое число от ${min} до ${max}`);
    }
    return Number(value);
}

function parseTarget(target, ready, realms, subLevels) {
    const match = /^(\d+)(?:\.(\d+))?$/.exec(target);
    const realm = Number(match?.[1]), sub = Number(match?.[2] || 1);
    if (!realms[realm] || sub < 1 || sub > subLevels ||
        (realm === realms.length - 1 && (sub !== 1 || ready))) {
        throw new Error('Недоступная цель. Укажите ступень от 0.1 до 14.1. На вершине нет следующего прорыва.');
    }
    return realm * subLevels + sub - 1;
}

function runPlaytest({ seed = 12345, target = '10.1', ready = false, years, lives, decisionSeconds = null,
    strategy = {}, route, sect, save, farm, strategyFactory = createStrategy,
    manageSoul = strategyFactory === createStrategy } = {}) {
    seed = integer(seed, 'seed', 0, 0xffffffff);
    lives = integer(lives ?? (Number(target) > 10.1 ? 16 : 12), 'lives', 1, 1000);
    years = integer(years ?? (Number(target) > 10.1 ? 100000 : 30000), 'years', 0, 1000000);
    const ctx = createContext(save);
    const policy = normalizePolicy({ ...strategy,
        ...(route === undefined ? {} : {route}), ...(sect === undefined ? {} : {sect}),
        ...(farm === undefined ? {} : {farm}) }, catalog(ctx));
    ({ route, sect, farm } = policy);
    const { g, realms, subLevels } = ctx.run('({g:game, realms:REALMS, subLevels:SUB_LEVELS})');
    const goal = parseTarget(target, ready, realms, subLevels);
    ctx.run(`
        let rngState = ${seed};
        Math.random = () => {
            rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
            return rngState / 4294967296;
        };
        const playtestClock = { now: game.years * GAME_SECONDS_PER_YEAR * 1000 };
        Date.now = () => playtestClock.now;
        renderSects = renderExpeditions = renderAdventures = renderArtifacts = function() {};
        renderFormations = renderTechniques = renderMilestones = syncAbyssChoiceUI = function() {};
    `);
    if (save !== undefined) {
        if (!save || typeof save !== 'object') throw new Error('Ожидается игровой JSON.');
        ctx.run('const input = loadGame(); _validateImportedSave(input); applyLoadedState(input);');
    }
    const history = trackTechniques(g, policy);
    const clock = createPlaytestClock(ctx, history);
    let techniqueHistory = history.begin();
    if (save) history.record('import', true);
    if (!g.spiritualRoot && !g.gameOver && !g.pendingRebirth) {
        const root = g.getAvailableRoots().find(r => r.id === 'common') || g.getAvailableRoots()[0];
        if (!root || !g.selectSpiritualRoot(root.id)) throw new Error('Нет доступного корня.');
        g.learnStartingTechnique();
    }
    // У отдельных экспериментов есть свои обработчики сделки и ритуалов.
    const soul = manageSoul ? createSoulPlan(g, policy) : null;
    let tracker, qiGains;
    function resume() {
        if (g.flags.abyssDemonChoice === 'pending') {
            const ok = soul ? soul.resolve(tracker)
                : g.resolveAbyssChoice(g.getMirrorSect() === 'abyss_cult' ? 'devoured' : 'accepted');
            if (!ok) throw new Error('Не удалось продолжить после встречи с демоном.');
        }
        if (!g.tickTimer && !g.gameOver && !g.pendingRebirth) g.start();
    }
    if (!soul || g.flags.abyssDemonChoice !== 'pending') resume();
    sect ??= g.sect?.id || 'jade_purity';
    const step = () => g.realmIndex * subLevels + g.subLevel - 1;
    const label = n => Math.floor(n / subLevels) + '.' + (n % subLevels + 1);
    if (ready && step() > goal) throw new Error('В загруженной жизни эта ступень уже пройдена.');
    const eligible = () => g.canBreakthrough() && (!g.getRequiredDaoLevel() ||
        (g.sect && g.daoLevel >= g.getRequiredDaoLevel())) &&
        (g.subLevel !== subLevels || g.meetsRealmRequirement(g.realmIndex + 1));
    const reached = () => !g.gameOver && !g.pendingRebirth &&
        (ready ? step() === goal && eligible() : step() >= goal);
    const bot = strategyFactory(ctx, {
        sect, route, farm, policy, history, fromSave: !!save, reached, soul,
        onPill(gain) { if (!input) qiGains.pills += gain; },
        onAttempt(realm, sub, outcome) { if (!input) tracker.attempt(realm, sub, outcome); }
    });
    const rows = [];
    let elapsed = 0;
    const interrupted = Symbol('конец жизни или лимит времени');
    const input = decisionSeconds == null ? null : require('./playtest-input').measureInput(g, decisionSeconds, () => {
        const before = g.years;
        if (g.getYearTimerProgress() >= .8) tracker.year();
        clock.advanceSecond(qiGains, tracker);
        if (g.years > before) elapsed++;
        if (g.gameOver || g.pendingRebirth || elapsed >= years) throw interrupted;
    }, (name, result, realm, sub, gain) => {
        if (name === 'breakthrough') tracker.attempt(realm, sub, result.result);
        if (name === 'usePill' || name === 'craftMoonPill') qiGains.pills += gain;
    });
    const failures = () => Object.values(g.flags.breakthroughFails || {}).reduce((a,b) => a+b, 0);
    function rates() {
        const top = g.realmIndex === realms.length - 1;
        const maxAge = g.maxAge();
        return {
            qi: g.qi, qiNeeded: top ? null : g.qiNeeded(), meditationQiPerSec: g.getMeditationQiPerSec(),
            maxAge: Number.isFinite(maxAge) ? maxAge : null,
            techSlots: g.getMaxTechSlots(), equippedTechniques: [...g.equippedTechniques],
            dao: g.daoLevel, daoRequired: top ? null : g.getRequiredDaoLevel(),
            chance: top ? null : g.getBreakthroughChance()
        };
    }

    while (rows.length < lives) {
        soul?.begin();
        tracker = createProgressTracker(g, eligible);
        qiGains = { meditation: 0, pills: 0, expeditions: 0, events: 0 };
        const start = elapsed, first = step(), initialFailures = failures(), initialWins = g.totalBreakthroughs;
        let peak = first, reason;
        const milestones = [];
        function observe() {
            tracker.observe();
            if (step() <= peak) return;
            peak = step();
            if (g.subLevel === 1) milestones.push({stage:label(peak), age:g.characterAge(), ...rates()});
        }
        try {
            // Сохранение может начинаться прямо на выборе. Засчитываем и этот клик.
            if (g.flags.abyssDemonChoice === 'pending') {
                if (input) input.play(resume);
                else resume();
            }
            if (input) input.play(bot.equipTechniques);
            else bot.equipTechniques();
        } catch (e) { if (e !== interrupted) throw e; }
        while (true) {
            if (g.gameOver || g.pendingRebirth) {
                reason = g.gameOver || g.pendingRebirth.naturalDeath ? 'death' : 'retire';
                break;
            }
            if (reached()) { reason = 'target'; break; }
            if (elapsed >= years) { reason = 'years'; break; }
            tracker.observe();
            let decision;
            const turn = g.years;
            try {
                decision = input ? input.play(bot.act) : bot.act();
                if (input && g.flags.abyssDemonChoice === 'pending') input.play(resume);
            } catch (e) {
                if (e !== interrupted) throw e;
                continue;
            }
            observe();
            if (decision) { reason = decision; break; }
            if (reached()) { reason = 'target'; break; }
            resume();
            // Если решения заняли целый год, бот уже может заново оценить ситуацию.
            if (input && turn !== g.years) continue;
            tracker.year();
            clock.advanceYear(qiGains, tracker);
            elapsed++;
            if (!Number.isFinite(g.qi) || g.qi < 0 || g.qi > g.qiNeeded()) {
                throw new Error(`Некорректная ци в году ${g.years} при seed=${seed}`);
            }
            if (reached() || elapsed >= years) bot.equipTechniques();
            observe();
        }
        history.record('end');
        rows.push({
            life:g.prestige.totalRebirths+1, body:g.prestige.lastBody, sect:g.sect?.id || null,
            year:g.years, age:g.characterAge(), years:elapsed-start, reason,
            start:label(first), peak:label(peak), end:label(step()), realm:realms[g.realmIndex].name,
            wins:g.totalBreakthroughs-initialWins, failures:failures()-initialFailures,
            stones:g.stones, karma:g.prestige.karma, karmaSpent:g._getTotalKarmaSpent(),
            karmaEarned: g.pendingRebirth?.karmaEarned ?? (reason === 'retire' ? g.calculateKarma(false) : 0),
            ...rates(), milestones, ...tracker.finish(reason), qiGains, techniqueHistory,
            ...(soul && { soul: soul.finish(reason) }),
            artifactStats: { ...bot.gear.stats }
        });
        if (!['death','retire'].includes(reason) || rows.length === lives || elapsed >= years || bot.stopAfterLife?.()) break;
        techniqueHistory = history.begin();
        rows.at(-1).rebirth = bot.rebirth();
        input?.rebirth(rows.at(-1).rebirth);
        clock.sync();
        resume();
    }
    const last = rows.at(-1);
    const result = {
        ...(input ? { input: input.stats } : {}),
        ...(soul && { soul: summarizeSoul(rows) }),
        strategy:policy.name, policy, seed, target:label(goal), ready, sect, route, fromSave:!!save, farm,
        reached:last.reason === 'target', elapsed, lives:rows,
        stop: ['death','retire'].includes(last.reason) ? (elapsed >= years ? 'years' : 'lives') : last.reason
    };
    if (save?.paused) g.pause();
    const snapshot = JSON.parse(ctx.run('JSON.stringify(getSaveableState())'));
    return { result, snapshot };
}

function describe(result) {
    const stop = {target:'цель', lives:'лимит жизней', years:'лимит лет', blocked:'Небесный Барьер'};
    const end = { ...stop, death:'смерть', retire:'рассеивание' };
    console.log(`${result.strategy} · seed=${result.seed} · ${result.sect} · ${result.route} · ${stop[result.stop]} · ${result.elapsed} лет`);
    if (result.input) console.log(`Действий ${result.input.clicks} · задержка ${result.input.seconds} с · вне таймера ${result.input.paused}`);
    for (const l of result.lives) {
        console.log(`  №${l.life} · ${l.body} · ${l.sect || 'без секты'} · ${l.age} лет · пик ${l.peak} · ${l.end} ${l.realm} · прорывы ${l.wins}, провалы ${l.failures} · ${end[l.reason]}`);
        const a = l.artifactStats;
        if (l.soul?.choice || l.soul?.startedTainted || l.soul?.endsTainted) {
            const {choice, cleansing, taintedYears, endsTainted} = l.soul;
            const actions = { accepted: 'сделка', devoured: 'поглощение', suppressed: 'подавление' };
            const rituals = { karma: 'карма', fight: 'бой', altar: 'Алтарь', moon: 'Озеро' };
            const notes = [];
            if (l.soul.startedTainted) notes.push(`со скверной ${taintedYears} лет`);
            if (cleansing) notes.push(`очищение на ${cleansing.stage} (${rituals[cleansing.method]})`);
            if (choice) notes.push(`${actions[choice.action]} на ${choice.stage}`);
            if (endsTainted) notes.push('душа осквернена');
            console.log('    Демон · ' + notes.join(' · '));
        }
        const upgrades = l.techniqueHistory.filter(t => t.ascension);
        if (upgrades.length) console.log(`    Вознесений техник · ${upgrades.length} за ${upgrades.reduce((sum, t) => sum + t.ascension.essence, 0)} эссенции Дао`);
        console.log(`    Артефакты · замен ${a.swaps} · заточки ${a.successes}/${a.attempts} · до +10 доведено ${a.maxed} · слияний ${a.fusions}`);
    }
    const l = result.lives.at(-1);
    console.log(`  Техники ${l.equippedTechniques.length}/${l.techSlots} · ${l.equippedTechniques.join(', ') || 'нет'}`);
    if (l.chance === null) return console.log('  Вершина пути достигнута.');
    console.log(`  Ци ${Math.floor(l.qi)}/${l.qiNeeded} · медитация ${l.meditationQiPerSec}/с · Дао ${l.dao}/${l.daoRequired} · шанс ${(l.chance*100).toFixed(1)}%`);
}


function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function getSeeds(v) {
    if (v.seeds !== undefined) {
        if (v.seed !== undefined || v.runs !== undefined) throw new Error('--seeds заменяет --seed и --runs.');
        const seeds = v.seeds.split(',').map(s => integer(s.trim(), 'seeds', 0, 0xffffffff));
        if (seeds.length > 1000 || new Set(seeds).size !== seeds.length) throw new Error('Укажите до 1000 разных seed.');
        return seeds;
    }
    const runs = integer(v.runs ?? 1, 'runs', 1, 1000);
    const seed = integer(v.seed ?? 12345, 'seed', 0, 0xffffffff);
    return Array.from({length: runs}, (_, i) => (seed + i) >>> 0);
}

function getStrategies(v, choices) {
    const input = v.strategy === undefined ? {} : readJson(v.strategy);
    const entries = Array.isArray(input) ? input : [input];
    if (!entries.length) throw new Error('Список стратегий пуст.');
    const overrides = {};
    for (const key of ['mode','route','sect']) if (v[key] !== undefined) overrides[key] = v[key];
    if (v['no-retire']) overrides.farm = false;
    if (v['no-buy-slots']) overrides.buySlots = false;
    if (v['max-slots'] !== undefined) overrides.maxSlots = integer(v['max-slots'], 'max-slots', 0, choices.maxSlots);
    if (v.techniques !== undefined) {
        overrides.techniques = v.techniques.split(',').map(id => id.trim());
        overrides.mode ??= 'strict';
    }
    const strategies = entries.map(entry => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Ожидается объект стратегии.');
        return normalizePolicy({...entry, ...overrides}, choices);
    });
    if (new Set(strategies.map(s => s.name)).size !== entries.length) throw new Error('Задайте разные name для сравнения.');
    return strategies;
}

async function main(args) {
    const options = {};
    for (const key of ['target','seed','seeds','runs','years','lives','sect','route','save','out',
        'strategy','mode','techniques','max-slots','decision-seconds']) options[key]={type:'string'};
    for (const key of ['help','json','open','ready','no-retire','require-target','catalog','no-buy-slots','summary']) {
        options[key]={type:'boolean'};
    }
    const { values:v } = parseArgs({args, options});
    if (v.help) return console.log(HELP);
    if (v['decision-seconds'] !== undefined) v.decisionSeconds = integer(v['decision-seconds'], 'decision-seconds', 0, 1);
    const choices = catalog(createContext());
    if (v.catalog) return console.log(JSON.stringify(choices, null, 2));
    const seeds = getSeeds(v);
    const strategies = getStrategies(v, choices);
    const runs = seeds.length * strategies.length;
    if (runs > 1 && (v.open || v.out)) throw new Error('--open и --out требуют одну серию.');
    if (v.out && (!/\.json$/i.test(v.out) || fs.existsSync(v.out))) {
        throw new Error('Для --out нужен новый путь к файлу .json. Существующие файлы не перезаписываются.');
    }
    const save = v.save === undefined ? undefined : readJson(v.save);
    const results = [];
    const detail = !v.summary && (v.json || strategies.length === 1);
    for (const seed of seeds) {
        for (const strategy of strategies) {
            const { result, snapshot } = runPlaytest({ ...v, seed, save, strategy });
            if (detail && !v.json) describe(result);
            // Для десятков вариантов не держим полные журналы всех жизней в памяти.
            results.push(detail ? result : {
                seed, strategy: result.strategy, target: result.target, ready: result.ready, reached: result.reached,
                stop: result.stop, elapsed: result.elapsed, lifeCount: result.lives.length, soul: result.soul
            });
            if (v['require-target'] && !result.reached) continue;
            if (v.out) fs.writeFileSync(v.out, JSON.stringify(snapshot), {flag:'wx'});
            if (v.open) await require('./open-playtest').openPlaytest(snapshot);
        }
    }
    const reached = results.filter(r => r.reached).length;
    const comparison = compareRuns(results);
    if (v.json) console.log(JSON.stringify({reached, runs, seeds, strategies, ...comparison, ...(detail && {results})}));
    else if (!detail) describeComparison(comparison);
    else if (runs > 1) console.log(`Дошли до цели в ${reached} из ${runs} серий.`);
    if (v['require-target'] && reached < runs) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
module.exports = { runPlaytest };
