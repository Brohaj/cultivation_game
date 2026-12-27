// Без записи сохранений. Каждая строка stdout — один профиль с нуля.
// node docs/beta_walls/economy-audit.cjs normal,farm,idle 5
const {runPlaytest} = require('../../tools/playtest');
const {createStrategy} = require('../../tools/playtest-strategy');
const {strict:assert} = require('node:assert');
const schools = ['jade_purity','crimson_flame','moon_lake'];
const keys = ['stones','pills','artifactDust','daoEssence','daoScrolls'];
const income = ['passYear','_completeExpedition','executeEvent','completeSectMission','_grantAdventureRewards',
    '_completeAdventure','_applyDisassembleReward','_onEraChange','_checkMilestone','_checkDaoLevelUp','tickDisciples'];
const spending = ['enhanceArtifact','buyFormation','ascendTechnique','startExpedition','usePill','_donateToSect',
    'learnCoreTechnique','chooseAdventureOption','refinePillTier','useDaoScroll','craftMoonPill','joinSect'];
const newLedger = () => ({gain:{},cost:{},trips:{},qi:[0,0],dao:[0,0]});
function run(seed, sect, mode) {
    const points = [];
    let g, bot, ledger = newLedger(), hold, initial, full = 0, filled = 0, cast = false;
    const snapshot = () => Object.fromEntries(keys.map(k => [k,g[k]]));
    const mark = tag => {
        const stock = snapshot();
        for (const k of keys) {
            const sum = row => Object.values(row[k] || {}).reduce((a,b)=>a+b,0);
            assert.equal(stock[k], initial[k]+sum(ledger.gain)-sum(ledger.cost), k);
        }
        points.push({tag,life:g.prestige.totalRebirths+1,age:g.characterAge(),realm:g.realmIndex,
            sub:g.subLevel,sect:g.sect?.id,rank:g.getSectRankIndex(),daoLevel:g.daoLevel,stock,
            formations:{...g.formations}, inventory:g.artifacts.length,ledger});
        ledger = newLedger(); initial = stock;
    };
    function strategyFactory(ctx, options) {
        g = ctx.run('game');
        const locations = ctx.run('LOCATIONS');
        if (mode === 'x1') require('./legacy-pace.cjs')(ctx);
        // Все реальные начисления и списания. Примерки через Object.create(g)
        // имеют собственные свойства и в журнал не попадают.
        let source = 'other';
        initial = snapshot();
        for (const key of keys) {
            let value = g[key];
            Object.defineProperty(g,key,{enumerable:true,configurable:true,get(){return value},set(next) {
                if(this !== g) {
                    Object.defineProperty(this,key,{value:next,writable:true,configurable:true,enumerable:true});
                    return;
                }
                const delta = next-value;
                if (!delta) return;
                const table = delta>0 ? ledger.gain : ledger.cost;
                const row = table[key] ??= {};
                row[source] = (row[source]||0)+Math.abs(delta);
                value = next;
            }});
        }
        for (const id of [...income,...spending]) {
            const method = g[id];
            g[id] = function(...args) {
                if (this!==g) return method.apply(this,args);
                const last = source;
                source = id;
                if (id==='_completeExpedition' && g.expedition) {
                    const loc=g.expedition.locationId;
                    ledger.trips[loc]=(ledger.trips[loc]||0)+1;
                }
                try {return method.apply(g,args)} finally {source=last}
            };
        }
        for (const [id,key] of [['addQi','qi'],['addDaoProgress','dao']]) {
            const method=g[id];
            g[id]=function(amount) {
                const gain = method.call(this,amount);
                if (this===g && source==='_completeExpedition' && amount>0) {
                    ledger[key][0]+=amount;
                    ledger[key][1]+=gain;
                }
                return gain;
            };
        }
        bot = createStrategy(ctx,options);
        if(['burst','limited'].includes(mode)) {
            const attempt=g.breakthrough;
            g.breakthrough=function(...args) {
                const out=attempt.apply(this,args);
                if (!['blocked','none'].includes(out.result)) cast=false;
                return out;
            };
        }
        const {act,rebirth}=bot;
        let peak=0;
        bot.rebirth=()=>{
            mark('death');
            const result=rebirth();
            peak=0; hold=undefined; ledger=newLedger(); initial=snapshot();
            return result;
        };
        bot.stopAfterLife=()=>mode!=='long' && peak>=6;
        if(mode==='reserve') {
            // Игрок пропускает покупку, если она затронет отложенные материалы.
            const enhance=g.enhanceArtifact, ascend=g.ascendTechnique;
            const saving=()=>peak===5;
            g.enhanceArtifact=function(id,...args) {
                const cost=g.getEnhanceCost(g.artifacts.find(a=>a.id===id));
                if(saving() && cost && (g.artifactDust<cost.dust+100 || g.daoEssence<cost.essence+100))
                    return {success:false,reason:'reserve'};
                return enhance.call(this,id,...args);
            };
            g.ascendTechnique=function(id,...args) {
                const info=g.getTechAscendInfo(id,...args);
                if(saving() && info && g.daoEssence<info.essence+100) return false;
                return ascend.call(this,id,...args);
            };
        }
        if(['route','mix','reserve'].includes(mode)) {
            // Список предпочтений бота. Реальные допуск, риск и оплата прежние.
            const preview=bot.gear.previewCombat;
            bot.gear.previewCombat=()=>{
                const plan=preview();
                const allowed=plan.canStartExpedition;
                plan.canStartExpedition=function(id,...args) {
                    if(id==='heavenly_auction' && (mode==='route' || g.artifactDust>g.daoEssence+100)) return false;
                    return allowed.call(this,id,...args);
                };
                return plan;
            };
        }
        bot.act=()=>{
            if (g.realmIndex>peak) {
                peak=g.realmIndex;
                if (peak>=3) mark('r'+peak);
            }
            if (peak>=6 && hold===undefined) hold=g.years;
            if (hold!==undefined && hold!==null && g.years-hold>=250) {
                mark('window');
                hold=null;
                if (['idle','farm'].includes(mode)) return 'window';
            }
            if (hold!=null && ['idle','farm'].includes(mode)) {
                if (g.characterAge()%5===0) bot.gear.manage();
                for(let i=0;i<g.sectMissions.length;i++) g.completeSectMission(i);
                if (mode==='farm' && !g.isTravelBusy()) {
                    const preview=bot.gear.previewCombat();
                    const loc=['demon_abyss','forgotten_ruins','beast_cave','spirit_forest']
                        .map(id=>locations.find(l=>l.id===id))
                        .find(l=>preview.canStartExpedition(l.id) && preview.getCombatPower()>=preview.getEffectiveDangerLevel(l));
                    if(loc) {bot.gear.equip('combat');g.startExpedition(loc.id)}
                }
                return;
            }
            const offer=g.getCoreTechniqueOffer();
            if (offer?.affordable) g.learnCoreTechnique(offer.ids.includes('stone_meditation')?'stone_meditation':offer.ids[0]);
            if(['burst','limited'].includes(mode) && g.realmIndex>=6 && g.sect?.id==='moon_lake'
                && g.daoLevel>=g.getRequiredDaoLevel() && g.qi<g.qiNeeded()*.85 && !cast) {
                for(let n=0;n<3 && g.qi<g.qiNeeded();n++) {
                    const recipe=g.getMoonRecipe('full');
                    const count=Math.max(0,recipe.refined-g.refinedPills);
                    if(g.pills<count*g.getRefineCount() || g.artifactDust<recipe.dust+count*g.getRefineCost(1)) break;
                    for(let i=0;i<count;i++) g.refinePillTier(1);
                    const fraction=g.getMoonRecipe('full').gain/g.qiNeeded();
                    if(!g.craftMoonPill('full')) break;
                    full++; filled+=fraction;
                    if(mode==='limited') { cast=true; break; }
                }
            }
            return act();
        };
        return bot;
    }
    const extended=mode==='long';
    const {result:r}=runPlaytest({seed,sect,target:'10.1',years:extended?16560:25000,lives:extended?20:8,
        farm:extended,decisionSeconds:1,strategyFactory,strategy:{artifactSets:true,artifactForge:mode==='forge',
            ascendTechniques:true,...(extended?{bodies:['wandering_warrior','merchant_son','peasant']}:{})}});
    mark('end');
    return {seed,sect,mode,points,stop:r.stop,age:r.elapsed,peak:r.lives.at(-1).peak,gear:r.lives.at(-1).artifactStats,
        full,filled};
}
const modes=(process.argv[2]||'normal,farm,idle').split(',');
const max=Number(process.argv[3]||5);
for(let seed=Number(process.argv[4]||1);seed<=max;seed++) {
    for (const sect of (process.argv[5]||schools.join(',')).split(',')) {
        for (const mode of modes) console.log(JSON.stringify(run(seed,sect,mode)));
    }
}
