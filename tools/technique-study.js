// Парное сравнение с нуля. Выходные файлы содержат отчёты бота без игровых сохранений.
const fs = require('node:fs');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { runPlaytest } = require('./playtest');
const { createStrategy } = require('./playtest-strategy');
const { createTechniqueSelector } = require('./playtest-techniques');
// Не зависим от возможной будущей смены seed в проверке контрольного баланса.
const seeds = [12345, ...Array.from({length:24}, (_,i) => i+1)];

const qi = ['jade_meditation', 'stone_meditation', 'void_perception', 'basic_breathing'];
const luck = ['body_fortune_star','six_paths_breathing','body_dao_insight','body_golden_sutra'];
const wood = ['wood_rejuvenation','jade_meditation', ...luck, ...qi.slice(1)];
const mixed = ['stone_meditation', ...luck, 'jade_meditation','mirror_soul_art','wood_rejuvenation','void_perception','basic_breathing'];
const guard = ['jade_meditation','iron_body','jade_barrier','wood_rejuvenation', ...luck, ...qi.slice(1)];
const variants = {
    wood: { order: wood },
    adaptive: {},
    qi: { dao:false, chance:false },
    chance: { dao:false },
    dao: { chance:false },
    fixedQi: { order:[...qi, ...luck, 'wood_rejuvenation'] },
    guard: { order:guard, iron:true },
    rare: { dao:false, chance:false, rare:true },
    wood2: { order:wood, two:true },
    adaptive2: { two:true },
    noTrip: { trip:false },
    stable: { keep:true },
    late: { keep:true, late:true },
    mixed: { order:mixed },
    guardStone: { order:guard },
    mixed2: { order:mixed, two:true },
    late2: { keep:true, late:true, two:true },
    rare2: { rare:true, two:true },
    guardInsight: { order:['body_dao_insight', ...guard.filter(id => id !== 'body_dao_insight')], iron:true },
    guardFortune: { order:mixed, guardAt:0 },
    guard8: { order:mixed, guardAt:8 },
    guard9: { order:mixed, guardAt:9 },
};

function simulate(variant, seed) {
    const v = variants[variant];
    const strategy = { name:variant,
        ...(v.order && {mode:'priority', techniques:v.order}),
        ...(v.two && {buySlots:false, maxSlots:2}) };
    const switches = [], trials = [];
    function strategyFactory(ctx, options) {
        const {policy} = options;
        const g = ctx.run('game');
        const position = () => ({life:g.prestige.totalRebirths+1, year:g.years, stage:g.realmIndex+'.'+g.subLevel});
        const choose = createTechniqueSelector(ctx, policy, v);
        const protect = v.guardAt != null && createTechniqueSelector(ctx, {...policy, techniques:guard});
        const useGuard = () => protect && g.prestige.lastBody === 'fortune_child' && g.realmIndex >= v.guardAt;
        const forQi = createTechniqueSelector(ctx, {...policy, mode:'adaptive'}, {dao:false,chance:false});
        const preview = Object.create(g);
        const attempt = g.breakthrough;
        g.breakthrough = function() {
            if (g.realmIndex >= 3) {
                preview.equippedTechniques = forQi().chosen;
                trials.push({...position(), ids:[...g.equippedTechniques],
                    chance:g.getBreakthroughChance(), qiChance:preview.getBreakthroughChance(),
                    retention:g.getQiRetentionOnFailure(), qiRetention:preview.getQiRetentionOnFailure()});
            }
            return attempt.call(g);
        };
        let pool, previous;
        function select() {
            const key = [g.prestige.totalRebirths,g.getMaxTechSlots(),...g.techniques].join('|');
            const samePool = key === pool;
            const hold = v.rare || (v.late && g.realmIndex < 7);
            const selector = hold ? forQi : useGuard() ? protect : choose;
            const choice = selector();
            const from = [...g.equippedTechniques];
            if (hold && samePool && choice.reason !== 'age' && from.length === choice.chosen.length)
                return { chosen:from, reason:'held' };
            const to = choice.chosen;
            if (from.some(id => !to.includes(id)) && to.some(id => !from.includes(id))) {
                switches.push({...position(), reason:choice.reason, from, to, trip:!!g.expedition, samePool, previous});
            }
            pool = key;
            previous = choice.reason;
            return choice;
        }
        const bot = createStrategy(ctx, {...options, select});
        const act = bot.act;
        bot.act = () => {
            const offer = g.getCoreTechniqueOffer();
            if (offer?.cost === 0) {
                const first = v.iron || useGuard() ? 'iron_body' : 'stone_meditation';
                g.learnCoreTechnique(offer.ids.includes(first) ? first : offer.ids[0]);
            }
            return act();
        };
        return bot;
    }
    const {result} = runPlaytest({seed, strategy, target:'10.1', lives:20, years:100000,
        strategyFactory, manageSoul:true, decisionSeconds:1});
    return {...result, switches, trials};
}

if (require.main === module && !isMainThread) {
    parentPort.on('message', ([variant,seed]) => {
        const data = simulate(variant,seed);
        const dest = path.join(workerData, variant+'-'+seed+'.json');
        fs.writeFileSync(dest+'.tmp', JSON.stringify(data));
        fs.renameSync(dest+'.tmp', dest);
        parentPort.postMessage([variant,seed,data.stop,data.elapsed,data.lives.length]);
    });
} else if (require.main === module) {
    const [out, threads='4', names=Object.keys(variants).join(','), count=seeds.length] = process.argv.slice(2);
    const list = names.split(',');
    if (!out || !list.every(name=>Object.hasOwn(variants,name)) || new Set(list).size !== list.length ||
        ![+threads,+count].every(n=>Number.isInteger(n) && n>0) || +count>seeds.length)
        throw Error('node tools/technique-study.js OUT [workers] [variants] [count]');
    fs.mkdirSync(out,{recursive:true});
    const queue = seeds.slice(0,+count).flatMap(seed => list.map(name=>[name,seed]));
    const total = queue.length;
    let done = 0;
    for (let i=0; i<Math.min(+threads,total); i++) {
        const worker = new Worker(__filename,{workerData:out});
        const next = () => queue.length ? worker.postMessage(queue.shift()) : worker.terminate();
        worker.on('message', row => {
            console.log(++done+'/'+total, ...row);
            next();
        });
        next();
    }
}

module.exports = {simulate, variants};
