// При обычном запуске все последствия сделки и очищения рассчитывает сама игра.
const {Worker, isMainThread, parentPort}=require('node:worker_threads');
const assert=require('node:assert/strict');
const {simulate}=require('./economy-series.cjs');
const {moonCost}=require('../../tools/playtest-economy');
const CULT='abyss_cult', MOON='moon_lake';
const {decideDemon}=require('../../tools/playtest-soul');
const decide=(policy,g,accepted=0)=>decideDemon(g,policy,accepted);
const choices=['always','never','devour','eight','nine','lethal','adaptive','once'];
const paths=['old','weak','ignore','fast','karma','fight','altar','moon'];

function setup(ctx,options,row,{policy,path,circle,price}) {
    const g=ctx.run('game'), life=()=>g.prestige.totalRebirths+1;
    const stage=()=>g.realmIndex+'.'+g.subLevel;
    const marksEnabled=!['old','weak'].includes(path);
    let useCircle=circle===true;
    options.policy.formations=['qiPillar',useCircle?'wardCircle':'absorptionAltar','breakthroughAltar'];
    const events=row.events=[], debts=row.debts=[];
    let debt=null, ward=0, moonLife=false;
    Object.assign(row,{falls:0,refusals:0,accepted:0,devoured:0,markedLives:0,markedYears:0,
        markedDeaths:0,markedRetires:0,cleansed:0,karmaPaid:0,cleanedBy:{},altarAttempts:0});
    const raw={};
    const recipe=ctx.run('SOUL_RITES');
    const historical=process.env.SOUL_HISTORICAL==='1';
    if (price!=null) recipe.karma=price;
    else if (historical) recipe.karma=150;
    const {karma:KARMA,power:POWER}=recipe;
    row.price=KARMA;
    for (const id of ['getEffectiveDemonChance','getFormationEffect','reset','passYear','_applyDemonSetback',
        'resolveAbyssChoice','buyKarmaUpgrade','ascendBody','cleanseSoul','chooseAdventureOption','breakthrough']) raw[id]=g[id];
    if(!marksEnabled) g.willTaintSoul=()=>false;
    if(path==='old') g.getEffectiveDemonChance=function(protection,pact=this.flags.abyssDemonChoice==='accepted') {
        return raw.getEffectiveDemonChance.call(this,protection,false)*(pact ? .5 : 1);
    };
    if(historical || process.env.SOUL_FULL_WARD==='1') g.getFormationEffect=function(f,level) {
        const value=raw.getFormationEffect.call(this,f,level);
        return f.id==='wardCircle' && this.isSoulTainted() ? value*2 : value;
    };
    g._applyDemonSetback=function(...args) {
        if (this===g) row.falls++;
        return raw._applyDemonSetback.apply(this,args);
    };
    g.breakthrough=function(...args) {
        if(this===g) {
            const level=this.formations.wardCircle||0;
            if(!useCircle) assert.equal(level,0);
            ward=Math.max(ward,level);
            assert.ok(this.equippedTechniques.length<=this.getMaxTechSlots());
        }
        return raw.breakthrough.apply(this,args);
    };
    g.resolveAbyssChoice=function(){
        assert.ok(!debt && this.sect?.id===CULT && this.flags.abyssDemonChoice==='pending');
        const action=decide(policy,this,row.accepted);
        const e={life:life(),stage:stage(),action,age:this.characterAge(),dao:this.daoLevel,
            lethal:this.characterAge()>=this.getDemonSetback().maxAge};
        const ok=raw.resolveAbyssChoice.call(this,action);
        if(ok) {
            row[action==='suppressed'?'refusals':action]++;
            events.push(e);
        }
        return ok;
    };
    const pending=()=>g.isSoulTainted();
    // В резерв идут только свободные очки после штатного начисления и вычета доли демона.
    const reserveKarma=()=>pending() && (path==='karma' || (path==='fast' && g.prestige.karma>=KARMA));
    for(const [fn,cost] of [['ascendBody','getBodyAscendCost'],['buyKarmaUpgrade','getUpgradeCost']]) {
        g[fn]=function(id,...args) {
            if (reserveKarma() && this.prestige.karma-this[cost](id)<KARMA) return false;
            return raw[fn].call(this,id,...args);
        };
    }
    g.reset=function(keep,...args){
        const taint=keep && pending() && !debt;
        const source=life();
        const ok=raw.reset.call(this,keep,...args);
        if (taint) {
            // Счётчик уже увеличен в rebirth(), непосредственно перед reset().
            debt={from:source-1,years:0};
            debts.push(debt);
            if(circle==='after') {
                useCircle=true;
                options.policy.formations[1]='wardCircle';
            }
        }
        assert.equal(!!debt,this.isSoulTainted());
        moonLife=!!debt && path==='moon';
        if(debt) {
            row.markedLives++;
            assert.ok(!this.canOfferDemonChoice());
        }
        return ok;
    };
    g.passYear=function(...args) {
        const year=this.years, before=debt;
        const out=raw.passYear.apply(this,args);
        if(before && this===g) {
            before.years+=this.years-year;
            row.markedYears+=this.years-year;
        }
        return out;
    };
    function clean(method) {
        assert.ok(debt && life()>debt.from && !g.gameOver && !g.pendingRebirth);
        Object.assign(debt,{method,life:life(),stage:stage(),age:g.characterAge()});
        row.cleansed++;
        row.cleanedBy[method]=(row.cleanedBy[method]||0)+1;
        debt=null;
        return true;
    }
    g.cleanseSoul=function(method){
        const ok=raw.cleanseSoul.call(this,method);
        if(!ok) return false;
        assert.ok(!this.isSoulTainted());
        if(method==='moon') debt.secondSect=!!g.flags.betrayedSect;
        if(method==='karma') row.karmaPaid+=KARMA;
        return clean(method);
    };
    g.chooseAdventureOption=function(i,j) {
        const a=g.activeAdventures[i];
        const atAltar=!!debt && a?.id==='demon_lair' && a.currentStep===1;
        const altar=atAltar && (path==='fast' || path==='altar');
        const ok=raw.chooseAdventureOption.call(this,i,atAltar && !altar && !historical ? 1 : j);
        // В первом эксперименте успех приключения мог снять скверну только у двух тактик.
        if(historical && atAltar && !altar) this.prestige.soulTainted=true;
        if(altar && ok) {
            row.altarAttempts++;
            if (!this.isSoulTainted()) clean('altar');
        }
        return ok;
    };
    function cleanse(bot) {
        if(!debt || g.isTravelBusy()) return;
        if (path==='moon' && g.sect?.id===MOON && g.getSectRankIndex()>=2 && g.flags.moonRuins>=3) {
            g.cleanseSoul('moon');
        } else if ((path==='karma'||path==='fast') && g.realmIndex>=4 && g.prestige.karma>=KARMA) {
            g.cleanseSoul('karma');
        } else if ((path==='fight'||path==='fast') && g.realmIndex>=6 && g.qi>=g.qiNeeded()
            && bot.gear.previewCombat().getCombatPower()>=POWER) {
            bot.gear.equip('combat');
            g.cleanseSoul('fight');
        }
    }
    // Маршрут всей жизни выбирается при рождении. Очистка посреди жизни не сбрасывает
    // минутное ограничение на смену техник или статистику экипировки.
    function moonRoute(createStrategy) {
        const normal=createStrategy(ctx,options);
        const jade='jade_purity';
        const plan={
            join() {
                const goal=debt ? MOON : CULT;
                if(g.sect && g.sect.id!==goal && g.meetsSectRequirements(goal) && g.canLeaveSect()) g.leaveSect();
                if(g.sect) return;
                if(g.canJoinSect(goal)) g.joinSect(goal);
                else if(debt && g.realmIndex>=3 && g.canJoinSect(jade)) g.joinSect(jade);
            },
            temporary:()=>g.sect?.id===jade,
            reserve:()=>debt ? {...moonCost(g,[recipe]),stones:0} : null,
            targetRank:()=>debt ? 2 : 0,
            trip:()=>debt && g.sect?.id===MOON && (g.flags.moonRuins||0)<3
                ? {farm:true,preferred:['forgotten_ruins']} : null,
            prepare:()=>g.sect?.id!==CULT && g.realmIndex===9 && g.subLevel===4,
            busy:()=>false,saveStones:()=>false,adjustTechniques:()=>{}
        };
        const route=createStrategy(ctx,{...options,plan});
        const current=()=>moonLife ? route : normal;
        return {
            act:()=>current().act(), rebirth:()=>current().rebirth(),
            equipTechniques:()=>current().equipTechniques(), get gear(){return current().gear;}
        };
    }
    return {
        createBot:path==='moon' ? moonRoute : undefined,
        turn(bot,act) {
            if (debt) cleanse(bot);
            if(moonLife && !debt && g.sect?.id===MOON && g.flags.betrayedSect &&
                g.realmIndex>=3 && g.characterAge()>=150) {
                bot.gear.equip('legacy');
                return 'retire';
            }
            return act();
        },
        finish(result) {
            const last=result.lives.at(-1);
            if(result.reached) assert.equal(last.sect,CULT);
            assert.equal(row.falls,row.refusals+result.lives.reduce((n,x)=>n+x.recoveries.filter(r=>r.outcome==='demon').length,0));
            for(const e of events) e.end=result.lives[e.life-1].reason;
            // На самой границе лимита жизнь может завершиться без запуска следующей.
            if (marksEnabled && g.flags.abyssDemonChoice==='accepted' && ['death','retire'].includes(last.reason)) {
                debts.push({from:last.life,years:0,limit:true});
            }
            for (const d of debts) {
                for (const l of result.lives) if (l.life>d.from && (!d.life || l.life<d.life)) {
                    if(l.reason==='death') row.markedDeaths++;
                    if(l.reason==='retire') row.markedRetires++;
                }
            }
            row.infected=debts.length;
            row.uncleanFinish=!!debt && result.reached;
            row.wardMax=ward;
            row.firstAccepted=events.find(e=>e.action==='accepted')?.stage;
            row.pactFinish=events.some(e=>e.action==='accepted' && e.end==='target');
            assert.equal(row.markedYears,debts.reduce((n,d)=>n+d.years,0));
            assert.equal(row.infected,marksEnabled ? events.filter(e=>e.action==='accepted' && ['death','retire'].includes(e.end)).length:0);
        }
    };
}
function run({policy,path,circle,seed,price}) {
    assert.ok(choices.includes(policy) && paths.includes(path));
    assert.ok([true,false,'after'].includes(circle));
    const r=simulate({mode:'formations',sect:CULT,seed},(ctx,opts,row)=>setup(ctx,opts,row,{policy,path,circle,price}));
    return {...r,policy,path,circle};
}
module.exports={run,decide,setup};
if (require.main===module && !isMainThread) parentPort.on('message',task=>parentPort.postMessage(run(task)));
else if(require.main===module) {
    const [names='always-fast,never-fast,eight-fast,nine-fast,lethal-fast,adaptive-fast,devour-fast',count=20,parallel=10,first=1,ward='both']=process.argv.slice(2);
    assert.ok(['both','after'].includes(ward));
    const pool=[];
    for(let seed=+first;seed<+first+(+count);seed++) for (const entry of names.split(',')) {
        const [policy,path,cost]=entry.split('-');
        const price=cost==null ? undefined : +cost;
        assert.ok(price==null || Number.isInteger(price) && price>0);
        for(const circle of (ward==='after' ? ['after'] : [false,true])) pool.push({policy,path,circle,seed,price});
    }
    const n=Math.min(+parallel,pool.length);
    for(let i=0;i<n;i++) {
        const worker=new Worker(__filename);
        worker.on('message',result=>{
            console.log(JSON.stringify(result));
            if(pool.length) worker.postMessage(pool.shift());
            else worker.terminate();
        });
        worker.postMessage(pool.shift());
    }
}
