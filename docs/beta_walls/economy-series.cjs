// Изолированные старты. node docs/beta_walls/economy-series.cjs control,formations,moon,combined 20 10
// "previous" требует снимка tools/playtest-*.js до изменения бота в BOT_SNAPSHOT.
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const path = require('node:path');
const schools = ['jade_purity','crimson_flame','moon_lake','abyss_cult','hidden_hermit'];
const modes = ['previous','control','formations','moon','combined','furnace','prep','alchemist','auto','defense','defenseControl'];
function simulate({mode,sect,seed,standard=false}, configure) {
    const {runPlaytest} = require('../../tools/playtest');
    const {createStrategy} = mode === 'previous'
        ? require(path.join(process.env.BOT_SNAPSHOT, 'playtest-strategy')) : require('../../tools/playtest-strategy');
    const row = {mode,sect,seed};
    if (['prep','alchemist'].includes(mode)) {
        const out = require('../../tools/simulate-moon').simulate({seed,set:'master',alchemist:mode==='alchemist',stop:'prep'});
        const head=out.ranks[4];
        return {...row,stop:out.stop,years:out.elapsed,lives:out.lives,clicks:out.clicks,
            rank:out.ready?.rank,head:head?.life,firstHeadAge:head?.age,headYears:head?.elapsed,
            missing:head ? ['breath','dao','ascend'].filter(k=>!head.available.includes(k)).join('+') : '',
            bodyReady:head && +head.recipientUnlocked,
            headPills:head?.pills,headDust:head?.dust,headEssence:head?.essence,headRefined:head?.refined,rate:head?.rate};
    }
    let g, hooks;
    Object.assign(row,{trips:0,auction:0,full:0,repeat:0,returns:0,pillsGiven:0,autoMissions:0,
        paid:0,level13:0,ward12:0,furnace15:0,furnace20:0,stonesLost:0,pillsLost:0,essenceLost:0,dustLost:0});
    const stock = () => ({stones:g.stones,pills:g.pills,dust:g.artifactDust,essence:g.daoEssence});
    function strategyFactory(ctx,options) {
        g=ctx.run('game');
        // Отчёт не пишет автосохранения и не рендерит панели в пустом DOM.
        if (!process.env.FULL_LOG) {
            ctx.run('saveGame = renderDisciples = function() {}');
            options.history.record=()=>{};
        }
        if (standard) require('./legacy-pace.cjs')(ctx);
        if(!['formations','combined','furnace','auto','defense'].includes(mode)) g.getFormationLevelPriceMult=()=>1;
        if(mode==='furnace') {
            const base=g.getFormationLevelPriceMult;
            g.getFormationLevelPriceMult=(id,n)=>id==='alchemyFurnace' ? 1 : base(id,n);
        }
        if(!['moon','combined','furnace','auto','defense'].includes(mode)) g.getFullMoonBaseCost=()=>({refined:5,dust:50});
        if(mode==='auto') options.policy.karma.unshift('autoDiscipleHire');
        if(mode.startsWith('defense')) {
            options.policy.sectDefense=true;
            row.saves=0;
            const protect=g.trySectDefense;
            g.trySectDefense=function(...args){
                const result=protect.apply(this,args);
                if(result && this===g && g.sect?.id===sect) row.saves++;
                return result;
            };
        }
        for (const key of ['startExpedition','craftMoonPill','_donateToSect','completeSectMission','buyFormation']) {
            const action=g[key];
            g[key]=function(id,...args) {
                const before=g.stones, used=g.flags.fullMoonUses;
                const ok=action.call(this,id,...args);
                if (!ok || this!==g) return ok;
                if (key==='startExpedition') { row.trips++; if(id==='heavenly_auction') row.auction++; }
                if (key==='craftMoonPill' && id==='full') { row.full++; if(used) row.repeat++; }
                if (key==='craftMoonPill' && id==='return') row.returns++;
                if (key==='_donateToSect' && id==='pills') row.pillsGiven+=args[0];
                if (key==='completeSectMission' && args[0]==='disciple') row.autoMissions++;
                if (key==='buyFormation') {
                    row.paid+=before-g.stones;
                    if(g.formations[id]===13) row.level13++;
                    if(g.formations.wardCircle>=12) row.ward12=1;
                    if(g.formations.alchemyFurnace>=15) row.furnace15=1;
                    if(g.formations.alchemyFurnace>=20) row.furnace20=1;
                }
                return ok;
            };
        }
        if (configure) hooks=configure(ctx,options,row);
        const bot=hooks?.createBot?.(createStrategy) || createStrategy(ctx,options), {act,rebirth}=bot;
        bot.act=()=>{
            if (g.realmIndex>=6 && !row.at6) {
                row.at6=stock();
                row.sixYears=g.years;
            }
            if (g.realmIndex>=9 && !row.at9) row.at9=stock();
            const offer=g.getCoreTechniqueOffer();
            if(offer?.affordable) g.learnCoreTechnique(offer.ids.includes('stone_meditation')?'stone_meditation':offer.ids[0]);
            return hooks?.turn ? hooks.turn(bot,act) : act();
        };
        bot.rebirth=()=>{
            const carry=g.getRebirthInheritance();
            for(const [key,n] of Object.entries(stock())) row[key+'Lost']+=n-carry[key];
            return rebirth();
        };
        return bot;
    }
    const {result:r}=runPlaytest({seed,sect,target:'10.1',years:30000,lives:20,decisionSeconds:1,strategyFactory,
        strategy:{artifactSets:true,artifactForge:true,artifactFusion:true,ascendTechniques:true,
            bodies:['wandering_warrior','merchant_son','peasant']}});
    hooks?.finish?.(r);
    const sum=fn=>r.lives.reduce((n,l)=>n+fn(l),0);
    return {...row,stop:r.stop,years:r.elapsed,lives:r.lives.length,
        peak:Math.max(...r.lives.map(l=>+l.peak)),deaths:sum(l=>+(l.reason==='death')),retires:sum(l=>+(l.reason==='retire')),
        demons:sum(l=>l.recoveries.filter(x=>x.outcome==='demon').length),
        maxed:sum(l=>l.artifactStats.maxed),fusions:sum(l=>l.artifactStats.fusions),
        scrolls:sum(l=>l.artifactStats.scrolls),hires:r.input.byAction.hireDisciple||0,clicks:r.input.clicks,
        ...(mode==='auto'?{bought:+!!g.prestige.karmaUpgrades.autoDiscipleHire}:{}),
        ...(mode.startsWith('defense')?{seals:r.input.byAction.bindJadeSeal||0,mirrors:r.input.byAction.chooseMirror||0}:{}),
        last:stock(),lastSect:g.sect?.id};
}
module.exports={simulate,schools};
if (!isMainThread && require.main===module) parentPort.on('message',task=>parentPort.postMessage(simulate(task)));
else if (require.main===module) {
    const [arg='control,formations,moon,combined,furnace',n='20',parallel='10',start='1']=process.argv.slice(2);
    const tasks=[];
    for(let seed=+start;seed<+start+(+n);seed++) for(const mode of arg.split(',')) {
        if(!modes.includes(mode)) throw Error('Неизвестный режим '+mode);
        // Только в Озере возможна Полная Луна. Для остальных четырёх школ
        // серия formations уже проверяет обе действующие цены.
        const filter=mode.startsWith('defense') ? ['jade_purity','crimson_flame','hidden_hermit']
            : ['previous','control','formations'].includes(mode) ? schools : ['moon_lake'];
        for(const sect of filter) {
            if(!process.env.SECT_FILTER || process.env.SECT_FILTER===sect) tasks.push({mode,sect,seed});
        }
    }
    const total=tasks.length;
    let count=0;
    for(let i=0;i<Math.min(+parallel,total);i++) {
        const worker=new Worker(__filename);
        worker.on('message',r=>{
            process.stdout.write(JSON.stringify(r)+'\n');
            if(++count%10===0) console.error(count+'/'+total);
            if(tasks.length) worker.postMessage(tasks.shift());
            else worker.terminate();
        });
        worker.postMessage(tasks.shift());
    }
}
