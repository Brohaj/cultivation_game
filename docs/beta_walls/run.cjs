// Запуск в отдельном процессе. Настройки и метрики действуют только на VM этого опыта.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const local = require('node:module').createRequire(path.resolve('package.json'));
const api = local('./tools/playtest-strategy');
const makeBot = api.createStrategy;
const [dir, experiment, sect, sequence, gear = 'fixed'] = process.argv.slice(2);
const schools=['jade_purity','crimson_flame','moon_lake','abyss_cult','hidden_hermit'];
const grid={main:schools,push:schools,genius:['abyss_cult','hidden_hermit'],detour:['jade_purity'],
    skipWard:['abyss_cult'],ward8:['abyss_cult'],ward12:['abyss_cult']};
if (!dir) throw Error('Укажите отдельный каталог для сырых данных');
fs.mkdirSync(dir,{recursive:true});
if (!experiment) {
    // Запуск из корня проекта. Каждый процесс держит свой экземпляр стратегии.
    const {execFile}=require('node:child_process');
    const run=require('node:util').promisify(execFile);
    const queue=Object.entries(grid).flatMap(([key,ids])=>ids.flatMap(id=>[1,6].map(start=>
        [key,id,Array.from({length:5},(_,i)=>start+i).join(',')])));
    async function worker() {
        while(queue.length) {
            const args=queue.shift();
            const r=await run(process.execPath,[__filename,dir,...args],{windowsHide:true});
            process.stdout.write(r.stdout);
        }
    }
    Promise.all(Array.from({length:Math.min(6,require('node:os').availableParallelism())},worker))
        .catch(e=>{console.error(e);process.exitCode=1;});
    return;
}
// Отдельный опыт с ценой чертежа не входит в исходную сетку из 160 серий.
const reserveWard = ['wardHold','wardTrust'].includes(experiment);
if(!(reserveWard ? sect === 'abyss_cult' : grid[experiment]?.includes(sect)) || !/^\d+(,\d+)*$/.test(sequence)) throw Error('Проверьте режим, секту и seed');
const bySeed = sequence.split(',').map(Number);
const target = '10.1';
const options = {sect, target, lives:20, years:50000};
const wardCap = reserveWard ? 12 : {skipWard:0,ward8:8,ward12:12}[experiment];
if (wardCap != null || ['push','detour'].includes(experiment)) options.farm = false;
if (experiment === 'genius') options.strategy = {bodies:['sect_genius','fortune_child','dao_hermit','merchant_son','peasant']};
if (experiment === 'detour') options.strategy = {formations:['qiPillar','wardCircle','breakthroughAltar']};
const modes = {
    fixed: {}, forge: {artifactForge:true}, fusion: {artifactFusion:true}, sets: {artifactSets:true},
    setsForge:{artifactSets:true, artifactForge:true}, both:{artifactSets:true, artifactFusion:true}
};
if (!Object.hasOwn(modes, gear)) throw Error('Неизвестная стратегия артефактов');
options.strategy = { ...options.strategy, artifactSets:false, artifactForge:false, artifactFusion:false, ...modes[gear] };
let lives;
api.createStrategy = (ctx, policy) => {
    const g = ctx.run('game');
    const bot = makeBot(ctx, policy);
    // В двух сборках пропускаем Алтарь Поглощения, чтобы оставить место Кругу.
    if (reserveWard) {
        const select = g.selectFormation;
        g.selectFormation = (id,...args) => id !== 'absorptionAltar' && select.call(g,id,...args);
    }
    if (wardCap != null) {
        const buy = g.buyFormation;
        g.buyFormation = (id,...args) => (id !== 'wardCircle' || (g.formations[id] || 0) < wardCap) && buy.call(g,id,...args);
    }
    const stage = () => g.realmIndex+'.'+g.subLevel;
    const where = () => g.sect?.id || '-';
    const loadout = () => ({slots:g.getMaxTechSlots(), known:[...g.techniques], equipped:[...g.equippedTechniques]});
    let max = -1;
    const begin = () => {
        const cur = {year:g.years, stars:g.getBodyAscensionLevel(g.prestige.lastBody), qualified:g.getQualifiedRebirths(), origin:g.prestige.lastBody, joins:[], exits:[], attempts:[], visits:[], years:{}, core:[]};
        lives.push(cur);
        return cur;
    };
    let life = begin();
    const join = g.joinSect;
    g.joinSect = function(id) {
        const ok = join.call(this,id);
        if (ok) life.joins.push({at:stage(),year:g.years,id,dao:g.daoLevel,mem:g.getDaoMemoryLimit(),timer:g.sectMissionTimer});
        return ok;
    };
    const leave = g.leaveSect;
    g.leaveSect = function() {
        const prev = {at:stage(),year:g.years,id:where(),dao:g.daoLevel,xp:g.daoProgress,rank:g.sect.rank,known:[...g.techniques]};
        const ok = leave.call(this);
        if(ok) life.exits.push({...prev,lost:prev.known.filter(t=>!g.hasTechnique(t))});
        return ok;
    };
    function ready() {
        if(!life.ready && g.realmIndex===9 && g.subLevel===4 && g.canBreakthrough() && g.daoLevel>=g.getRequiredDaoLevel() && g.meetsRealmRequirement(10)) {
            life.ready = {year:g.years,chance:g.getBreakthroughChance(),id:where()};
        }
    }
    const roll = g.breakthrough;
    g.breakthrough = function() {
        ready();
        const a = {year:g.years, at:stage(), id:where(), dao:g.daoLevel, age:g.characterAge(), left:g.maxAge()-g.characterAge(),
            chance:g.getBreakthroughChance(),risk:g.getEffectiveDemonChance(),jade:g.getJadePreparation().points,
            guard:g.getQiRetentionOnFailure(),formations:{...g.formations},fixed:g.getBreakthroughChance(false),...loadout()};
        const r = roll.call(this);
        life.attempts.push({...a,result:r.result,to:stage(),fatal:g.gameOver || !!g.pendingRebirth});
        see();
        return r;
    };
    function see() {
        const n = g.realmIndex*4+g.subLevel;
        if(n > max) {
            life.visits.push({year:g.years,at:stage(),id:where(),age:g.characterAge(),...loadout()});
            max=n;
        }
    }
    const act = bot.act;
    bot.act = () => {
        see();
        ready();
        // Сначала берём Будду, затем вторую технику при первой возможности.
        for(let i=0;i<2;i++) {
            const offer = g.getCoreTechniqueOffer();
            if(!offer?.affordable) break;
            const id = offer.ids.includes('stone_meditation') ? 'stone_meditation' : offer.ids[0];
            if (!g.learnCoreTechnique(id)) throw Error('Выбор на Ядре');
            life.core.push({at:stage(),year:g.years,id,cost:offer.cost});
        }
        // В push рассеиваемся только у реально закрытого Небесного Барьера.
        if (experiment === 'detour' && g.sect?.id === 'jade_purity' && !g.prestige.unlockedFormations.includes('wardCircle')
            && g.meetsSectRequirements('abyss_cult')) {
            // За чертежом идём в Культ. В Нефрит можно вернуться со следующей жизни.
            assert.ok(g.leaveSect() && g.joinSect('abyss_cult'));
            assert.ok(!g.canLeaveSect() && !g.meetsSectRequirements('jade_purity'));
        }
        const detourDone = experiment === 'detour' && where() === 'abyss_cult' &&
            g.prestige.unlockedFormations.includes('wardCircle') && g.realmIndex >= 3 && g.characterAge() >= 150;
        const decision = detourDone ? 'retire' : act();
        const res = options.farm === false && decision === 'blocked' ? 'retire' : decision;
        see();
        if (res) {
            const blocked=g.subLevel===4 && !g.meetsRealmRequirement(g.realmIndex+1) && g.canBreakthrough() && g.daoLevel>=g.getRequiredDaoLevel();
            life.stop = {at:stage(),id:where(),type:blocked?'barrier':'policy',qualified:g.getQualifiedRebirths(),earned:g.prestige.karma+g._getTotalKarmaSpent()};
        } else if(!policy.reached()) {
            ready();
            const at=stage(), id=where();
            const r = life.years[at+'/'+id] ??= {at,id,qi:0,dao:0,both:0,ready:0,prep:0,trip:0,years:0};
            const qi=g.qi<g.qiNeeded(), dao=g.daoLevel<g.getRequiredDaoLevel();
            r[qi&&dao?'both':qi?'qi':dao?'dao':'ready']++;
            r.years++;
            if(g.expedition) r.trip++;
            if(!qi&&!dao&&id==='jade_purity' && g.realmIndex>=6 && g.getBreakthroughChance()<.5 && g.getJadePreparation().points<7) r.prep++;
        }
        return res;
    };
    const rebirth = bot.rebirth;
    const usualKarma = policy.policy.karma;
    bot.rebirth = () => {
        if (experiment === 'wardTrust') {
            policy.policy.karma = g.prestige.totalRebirths === 0
                ? ['wealth','pathMemory'] : ['formationRank',...usualKarma];
        }
        const res = rebirth();
        life = begin();
        return res;
    };
    return bot;
};
const {runPlaytest} = local('./tools/playtest');
for(const seed of bySeed) {
    const file = path.join(dir,experiment+'-'+sect+'-'+seed+(gear==='fixed'?'':'-'+gear)+'.json');
    if(fs.existsSync(file))continue;
    lives = [];
    const {result} = runPlaytest({...options,seed});
    assert.equal(result.lives.length,lives.length);
    result.lives.forEach((row,i)=>{
        const cur=lives[i];
        assert.equal(row.years,Object.values(cur.years).reduce((s,t)=>s+t.years,0));
        assert.equal(row.years,row.year-cur.year);
        for(const [at,t] of Object.entries(row.stages)) {
            const xs=Object.values(cur.years).filter(s=>s.at===at);
            for(const [k,q] of Object.entries({waitingQiOnly:'qi',waitingDaoOnly:'dao',waitingBoth:'both',waitingNeither:'ready'}))
                assert.equal(t[k],xs.reduce((s,x)=>s+x[q],0));
            assert.equal(t.attempts,cur.attempts.filter(a=>a.at===at).length);
        }
        if(row.reason==='target')assert.ok(cur.ready && cur.attempts.at(-1).result==='ascension');
        delete row.techniqueHistory;
        delete row.stages;
        delete row.milestones;
        row.detail=cur;
    });
    fs.writeFileSync(file,JSON.stringify({...result,experiment,formationRanks:true}));
    console.log(experiment,sect,seed,result.stop,result.elapsed,lives.length,result.lives.at(-1).peak);
}
