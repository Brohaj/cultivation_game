// node docs/beta_walls/routes-study.cjs <папка результатов> [1] [20] [8] [all]
// Новый изолированный профиль на каждую пару маршрут/режим/seed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {Worker, isMainThread, parentPort} = require('node:worker_threads');
const {runPlaytest} = require('../../tools/playtest');
const {createStrategy} = require('../../tools/playtest-strategy');
const {createTechniqueSelector} = require('../../tools/playtest-techniques');
const jade='jade_purity', flame='crimson_flame', cult='abyss_cult', hidden='hidden_hermit', lake='moon_lake';
const hero='wandering_warrior', smith='ancient_smith', child='fortune_child';
const routes = {cult, fortune:jade, spring:jade, lakeFlame:flame, lakeCult:cult, mirror:hidden, smith:flame, flame};
const automation = ['autoDiscipleHire','practiceSchedule'];
const sum = (arr,fn) => arr.reduce((n,x)=>n+fn(x),0);

function staged(ctx, options, meta, route) {
    const g=ctx.run('game'), {policy}=options;
    const schools=[jade,flame,lake];
    let active;
    function begin() {
        const n=g.prestige.totalRebirths;
        const sect=route==='mirror' ? (schools[n] || hidden) : flame;
        const preparing=route==='mirror' ? n<3 : !meta.smithTransfer;
        policy.bodies=[hero,'merchant_son','peasant'];
        active=createStrategy(ctx,{...options,sect,farm:!preparing});
    }
    function act() {
        const n=g.prestige.totalRebirths;
        const ready=g.realmIndex>=6 && g.characterAge()>=150 && g.maxAge()-g.characterAge()>5;
        if (route==='mirror' && n<3 && ready && ((g.sect?.id===schools[n] && g.daoLevel>=12) || g.realmIndex>=7)) {
            active.gear.equip('legacy');
            return 'retire';
        }
        if (route==='smith' && !meta.smithTransfer && ready) {
            const forging=g.prestige.lastBody===smith;
            if (forging && g.isBodyUnlocked(hero)) {
                const gear=g.getArtifactInheritance(hero);
                if (gear.worn.some(a=>a.enhance>=10) || g.realmIndex>=8) return 'retire';
            }
            if (!forging && (g.getQualifiedRebirths(true)<7 || g.isBodyUnlocked(smith))) {
                active.gear.equip('legacy');
                return 'retire';
            }
        }
        return active.act();
    }
    function rebirth() {
        if (route==='smith' && !meta.smithTransfer && g.prestige.lastBody!==smith)
            policy.bodies=[smith,hero,'merchant_son','peasant'];
        const wasSmith=g.prestige.lastBody===smith;
        const r=active.rebirth();
        if (wasSmith && r.body===hero && g.artifacts.length) {
            meta.smithTransfer=g.prestige.totalRebirths+1;
            meta.smithGear=g.artifacts.map(a=>a.enhance);
        }
        if (route==='mirror' && g.prestige.totalRebirths===3) {
            meta.lessons=[...(g.prestige.mirrorLessons || [])];
            meta.records={...g.prestige.daoLevels};
        }
        begin();
        return r;
    }
    begin();
    return {act,rebirth,equipTechniques:()=>active.equipTechniques(),get gear(){return active.gear;}};
}

function study({route,seed,auto,experiment='',geniusStudy=null}) {
    const meta={};
    const sect=geniusStudy?.sect || routes[route];
    const genius=experiment==='mirrorGenius';
    if(geniusStudy) assert.ok(genius && route==='mirror');
    const matched=genius || experiment==='mirrorGeniusControl';
    const strategy={name:route,artifactSets:true, artifactForge:true, artifactFusion:true,
        ascendTechniques:true,sectDefense:true,demonPolicy:'adaptive',soulPath:'fast',
        prepareHidden:matched || experiment==='mirrorBotOnly' || experiment==='mirrorPrepared',
        bodies:route==='spring'?['peasant']:route==='fortune'?[child,'dao_hermit','merchant_son','peasant']:
            [hero,'merchant_son','peasant']};
    function strategyFactory(ctx,options) {
        const g=ctx.run('game'), p=options.policy;
        // Убираем лишь запись подробной истории свитков и запись изолированного сейва.
        ctx.run('saveGame = renderSects = renderDisciples = function() {}');
        options.history.record=()=>{};
        const hold=geniusStudy?.holdFrom==null?null:game=>
            game.prestige.lastBody==='sect_genius' && game.sect?.id===geniusStudy.sect &&
            game.getBodyAscensionLevel('sect_genius')>=geniusStudy.holdFrom;
        const pinSect=['seal','hybrid'].includes(geniusStudy?.mode)
            ? require('./genius-seal.cjs')(meta,hold) : hold;
        options.select=createTechniqueSelector(ctx,p,{keep:true,pinSect});
        options.respectPracticePlan=true;
        const trial=experiment ? require('./karma-model.cjs').install(ctx,options,meta,route,experiment) : null;
        // Исходная проверка Зеркала запускалась до появления серий geniusStudy.
        if (genius) require('./genius-model.cjs').install(ctx,geniusStudy ?? {mode:'legacy'});
        if (geniusStudy) {
            meta.geniusStudy=geniusStudy;
            require('./genius-trace.cjs')(ctx,meta);
        }
        if (route==='mirror' && (geniusStudy || process.env.MIRROR_TRACE==='1'))
            require('./mirror-trace.cjs')(ctx,meta);
        const bot=matched?require('./mirror-genius.cjs')(ctx,options,meta,genius?'sect_genius':hero,geniusStudy):
            route==='spring'?require('./routes-spring.cjs')(ctx,options,meta):
            route.startsWith('lake')?require('./routes-lake.cjs')(ctx,options,meta):
            ['mirror','smith'].includes(route)?staged(ctx,options,meta,route):createStrategy(ctx,options);
        const original=p.karma.slice();
        const itinerary=route==='cult'?['merchant_son',hero]:route==='fortune'?['merchant_son','dao_hermit',child]:[];
        const order=p.bodies.slice();
        const act=bot.act, rebirth=bot.rebirth;
        const enabled=()=>!!g.practicePlan?.enabled;
        const hire=g._hireDiscipleCandidate;
        meta.autoHires=0;
        g._hireDiscipleCandidate=function(...args) {
            const ok=hire.apply(this,args);
            if (ok && args[1]) meta.autoHires++;
            return ok;
        };
        bot.act=()=>{
            if (auto && !enabled() && g.prestige.karmaUpgrades.practiceSchedule)
                g.setPracticePlan('strength',1);
            const offer=g.getCoreTechniqueOffer();
            if (offer?.cost===0) g.learnCoreTechnique(offer.ids.includes('stone_meditation')?'stone_meditation':offer.ids[0]);
            trial?.act();
            const decision=act();
            if (enabled()) meta.hasPlan=true;
            if (g.flags.mirrorChoice) meta.mirror=g.flags.mirrorChoice;
            return decision;
        };
        bot.rebirth=()=>{
            // Сначала реальная цена автоматизации, затем обычные покупки.
            // Остаток копим, пока не набрано на следующую запланированную покупку.
            const priority=auto?[...automation]:[];
            if (route==='smith') priority.push('artifactMemory');
            const extra=[];
            let saving=false;
            if (priority.length) {
                assert.ok(g.beginRebirth(g.gameOver));
                const reserve=options.soul.karmaReserve();
                for (const id of priority) {
                    if (g.prestige.karmaUpgrades[id]) continue;
                    const before=g.prestige.karma;
                    if (before-g.getUpgradeCost(id)<reserve || !g.buyKarmaUpgrade(id)) { saving=true; break; }
                    extra.push({id,level:g.prestige.karmaUpgrades[id],cost:before-g.prestige.karma});
                }
            }
            const savingStars=geniusStudy?.saveStars && meta.receivedLife && !saving &&
                g.getBodyAscensionLevel('sect_genius')<3;
            const second=geniusStudy?.prioritySecond && !saving && meta.receivedLife &&
                g.getBodyAscensionLevel('sect_genius')===1
                ? require('./genius-model.cjs').prepareSecond(g,options.soul) : null;
            if (trial) saving=trial.prepare(saving || savingStars || !!(second && !second.spent),extra);
            if (second) meta.karmaLives.at(-1).prioritySecond=second;
            p.karma=saving?[]:trial?trial.queue:original;
            p.ascendBodies=!second && (!saving || !!savingStars) && !meta.karmaLives?.at(-1)?.prepaidStar;
            // Смертельный ранний откат может отложить Торговца до момента,
            // когда доступен уже Воин. Не перепрыгиваем через заданное тело.
            if (itinerary.length>1) p.bodies=order.slice(order.indexOf(itinerary[0]));
            const r=rebirth();
            if(second?.spent) {
                assert.equal(r.body,'sect_genius');
                assert.equal(r.ascended,false);
                r.ascended=true;
                r.ascensionCost+=second.spent;
                r.karmaSpent+=second.spent;
                r.karmaBefore+=second.spent;
            }
            trial?.record(r);
            if (itinerary.length>1 && r.body===itinerary[0]) itinerary.shift();
            if (itinerary.length) p.bodies=order;
            const paid=sum(extra,k=>k.cost);
            r.karmaBefore+=paid; r.karmaSpent+=paid; r.purchases.unshift(...extra);
            return r;
        };
        return bot;
    }
    const {result:r}=runPlaytest({seed,sect,target:'10.1',years:30000,lives:20,decisionSeconds:1,
        strategy,manageSoul:true,strategyFactory});
    const ls=r.lives, last=ls.at(-1), a=r.input.byAction;
    const purchases=ls.flatMap(l=>(l.rebirth?.purchases||[]).map(k=>({...k,from:l.life+1})));
    const bought=id=>purchases.find(k=>k.id===id)?.from||0;
    const gear=ls.map(l=>l.artifactStats);
    const bodies=ls.map(l=>l.body);
    if(route==='cult' && last.body===hero) assert.ok(bodies.includes('merchant_son'));
    if(route==='fortune' && last.body===child) assert.ok(bodies.includes('merchant_son') && bodies.includes('dao_hermit'));
    const ok=last.sect===sect && (route==='fortune'?last.body===child:
        route==='spring'?meta.springLevel===4 && last.body==='peasant':
        last.body===(genius?'sect_genius':hero) && (route!=='smith'||!!meta.smithTransfer) &&
        (!route.startsWith('lake')||!!meta.receivedLife) && (sect!==hidden||!!meta.mirror));
    const reached=+(r.reached&&ok);
    const row={route,seed,auto:+auto,reached,stop:r.reached&&!ok?'route':r.stop,within23:+(reached && r.elapsed<=16560),
        years:r.elapsed,lives:ls.length,deaths:ls.filter(l=>l.reason==='death').length,
        retires:ls.filter(l=>l.reason==='retire').length,falls:sum(ls,l=>l.recoveries.filter(x=>x.outcome==='demon').length),
        failures:sum(ls,l=>l.failures),clicks:r.input.clicks,paused:r.input.paused,
        hires:a.hireDisciple||0,changes:a.setActivity||0,plans:a.setPracticePlan||0,autoHires:meta.autoHires,
        hireLife:bought(automation[0]),scheduleLife:bought(automation[1]),
        autoCost:sum(purchases,k=>automation.includes(k.id)?k.cost:0),
        slots:last.techSlots,swaps:(a.equipTechnique||0)+(a.unequipTechnique||0),
        fusions:sum(gear,x=>x.fusions||0),maxed:sum(gear,x=>x.maxed||0),
        ascends:a.ascendTechnique||0,traitors:a.leaveSect||0,tainted:r.soul.taintedRuns,cleansed:r.soul.cleansed,
        pact:r.soul.accepted,pills:a.usePill||0,seal:a.bindJadeSeal||0,body:last.body,school:last.sect,
        prepYears:meta.prepYears??meta.springYear??'',readyLife:meta.receivedLife??meta.smithTransfer??meta.springLife??'',
        breath:meta.uses?.breath||0,dao:meta.uses?.dao||0,ascend:meta.uses?.ascend||0,
        mirror:meta.mirror||'',gear:meta.smithGear?.join('+')||'',bodies:bodies.join('>'),schools:ls.map(l=>l.sect).join('>')};
    assert.equal(r.elapsed,sum(ls,l=>l.years));
    assert.equal(row.clicks,sum(Object.values(a),Number));
    if (!auto) assert.equal(row.autoCost+row.plans+row.autoHires,0);
    if (row.scheduleLife) assert.equal(row.plans,ls.length-row.scheduleLife+1);
    return {row,meta,actions:a,purchases,lives:ls.map(l=>({life:l.life,body:l.body,sect:l.sect,years:l.years,
        peak:l.peak,end:l.end,reason:l.reason,karma:l.karmaEarned,slots:l.techSlots,failures:l.failures,
        falls:l.recoveries.filter(x=>x.outcome==='demon').length,stage:l.stages,gear:l.artifactStats}))};
}

module.exports={study,routes};
if (require.main===module && !isMainThread) parentPort.on('message',job=>{
    try { parentPort.postMessage(study(job)); }
    catch(e){parentPort.postMessage({job,error:e.stack});}
});
else if(require.main===module) {
    const [out,low='1',high='20',threads='8',which='all',experiment='']=process.argv.slice(2);
    const ids=which==='all'?Object.keys(routes):which.split(',');
    fs.mkdirSync(out,{recursive:true});
    const todo=[];
    function file(t){return path.join(out,t.route+'-'+t.seed+'-'+Number(t.auto)+'.json');}
    for(let seed=+low;seed<=+high;seed++) for(const route of ids) for(const auto of [false,true]) {
        assert.ok(Object.hasOwn(routes,route));
        if(!fs.existsSync(file({route,seed,auto}))) todo.push({route,seed,auto,experiment});
        else assert.equal(JSON.parse(fs.readFileSync(file({route,seed,auto}),'utf8')).meta.experiment||'',experiment);
    }
    const n=todo.length,start=Date.now();
    let done=0;
    for(let i=0;i<Math.min(n,+threads);i++){
        const worker=new Worker(__filename);
        worker.on('message',data=>{
            if(data.error) {console.error(data);process.exitCode=1;}
            else {
                const r=data.row;
                fs.writeFileSync(file(r),JSON.stringify(data),{flag:'wx'});
                done++;
                if(n<=20||r.stop==='route') console.log(r.route,r.seed,r.auto,r.stop,r.years,r.lives,r.body,r.school,r.hireLife,r.scheduleLife,r.plans,r.readyLife,r.mirror,r.gear);
                if(done%10===0||done===n) console.log(done+'/'+n,Math.round((Date.now()-start)/1000)+'s');
            }
            if(todo.length) worker.postMessage(todo.shift());else worker.terminate();
        });
        worker.postMessage(todo.shift());
    }
}
