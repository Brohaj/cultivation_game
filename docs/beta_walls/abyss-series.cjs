// Изолированные контрольные серии Культа. Все подмены живут только в VM одного старта.
const {Worker, isMainThread, parentPort}=require('node:worker_threads');
const assert=require('node:assert/strict');
const {simulate}=require('./economy-series.cjs');
const sect='abyss_cult';
const variants=['base','circle','without','refuse','devour','once','six','zero','noQi','noAbsorb',
    'noArmor','noCharm','noJadeAltar','noVoid','merchant','noCombat','noForge','standard','normalLoot','noHalf','single'];
function run({variant,seed}) {
    const parts=variant.split('-');
    assert.ok(parts.every(s=>variants.includes(s)));
    const has=k=>parts.includes(k);
    const r=simulate({sect,seed,mode:'formations',standard:has('standard')},(ctx,options,row)=>{
        const g=ctx.run('game');
        const p=options.policy;
        p.formations=['qiPillar',has('circle')?'wardCircle':'absorptionAltar','breakthroughAltar'];
        if (has('noAbsorb')||has('noJadeAltar')) p.formations=p.formations.filter(k=>
            !(k==='absorptionAltar' && has('noAbsorb') || k==='breakthroughAltar' && has('noJadeAltar')));
        if (has('merchant')) p.bodies=['merchant_son','peasant'];
        if (has('noForge')) p.artifactForge=false;
        const native=()=>g.sect?.id===sect;
        if (has('normalLoot')) {
            const perks=g.getActiveBodyPerks;
            g.getActiveBodyPerks=function(...args) {
                const out=perks.apply(this,args);
                return out.artifactQualityRolls ? {...out,artifactQualityRolls:1} : out;
            };
        }
        if (has('noHalf')) {
            const risk=g.getEffectiveDemonChance;
            g.getEffectiveDemonChance=function(protection) {return risk.call(this,protection,false);};
        }
        if (has('without')) g.canOfferDemonChoice=()=>false;
        const dao=g.getDaoBonus, art=g.getArtifactBonus, tech=g.getTechBonus;
        g.getDaoBonus=function(id,key) {
            const v=dao.call(this,id,key);
            if (id!==sect) return v;
            if (key==='breakthroughBonus') {
                if (has('zero')) return Math.min(0,v);
                if (has('six')) return Math.min(.06,v);
            }
            if (key==='qi' && has('noQi') || key==='combatPower' && has('noCombat')) return 0;
            return v;
        };
        // Шанс прорыва оставляем прежним. Только для расчёта встречи с демоном
        // не используем второй раз положительную часть бонуса Пути Пустоты.
        if (has('single')) {
            const danger=g.getDemonChance;
            g.getDemonChance=function() {
                if (this.sect?.id!==sect) return danger.call(this);
                const view=Object.create(this);
                view.getSectBonus=k=>k==='breakthroughBonus' ? Math.min(0,this.getSectBonus(k)) : this.getSectBonus(k);
                return danger.call(view);
            };
        }
        if (has('noArmor')||has('noCharm')) g.getArtifactBonus=function(k) {
            if (this.sect?.id===sect && (k==='demonReduction' && has('noArmor') ||
                k==='breakthroughBonus' && has('noCharm'))) return 0;
            return art.call(this,k);
        };
        if (has('noVoid')) g.getTechBonus=function(k,opts={}) {
            if (k==='qi' && this.sect?.id===sect) opts={...opts,excludeIds:[...(opts?.excludeIds||[]),'void_absorption']};
            return tech.call(this,k,opts);
        };
        Object.assign(row,{pacts:0,refused:0,devoured:0,firstShield:0,spentShield:0,falls:0,cultFalls:0,
            joined:0,attempts:0,failed:0,afterDeal:0,fallsAfter:0,stage9:0,failed9:0,usesVoid:0,
            choices:[],first9:[],finishes:[],pactStages:[],joinStages:[],joinBodies:[]});
        const join=g.joinSect,resolve=g.resolveAbyssChoice,fall=g._applyDemonSetback,attempt=g.breakthrough;
        const life=()=>g.prestige.totalRebirths+1;
        const stage=()=>g.realmIndex+'.'+g.subLevel;
        g.joinSect=function(id){
            const ok=join.call(this,id);
            if (ok && this===g && native()) {
                assert.ok(g.realmIndex>=5 && life()>=3);
                row.joined++;
                row.joinStages.push(stage());
                row.joinBodies.push(g.prestige.lastBody);
                row.firstLife??=life();
                if (g.flags.demonFailsafeUsed) row.spentShield++;
            }
            return ok;
        };
        g.resolveAbyssChoice=function(decision) {
            const chosen=has('refuse')?'suppressed':has('devour')?'devoured':decision;
            const at=stage(), ok=resolve.call(this,chosen);
            if (ok && this===g && native()) {
                row.choices.push(chosen);
                row.pactStages.push(at);
                row[chosen==='accepted'?'pacts':chosen==='suppressed'?'refused':'devoured']++;
                // Только в этой серии остаётся отражение одной встречи без дальнейших условий сделки.
                if(has('once')) this.flags.abyssDemonChoice='suppressed';
            }
            return ok;
        };
        g._applyDemonSetback=function(...args) {
            if (this===g) {
                row.falls++;
                if (native()) {
                    row.cultFalls++;
                    if (g.flags.abyssDemonChoice==='accepted') row.fallsAfter++;
                }
            }
            return fall.apply(this,args);
        };
        let last9=0;
        g.breakthrough=function(...args) {
            if (this!==g || !native()) return attempt.apply(this,args);
            const shield=g.flags.demonFailsafeUsed, in9=g.realmIndex===9;
            const pact=g.flags.abyssDemonChoice==='accepted';
            const first=in9 && life()!==last9;
            if (!has('circle')) assert.ok(!g.isFormationSelected('wardCircle'));
            const snap=in9 && (first || g.subLevel===4) ? {
                at:stage(),life:life(),body:g.prestige.lastBody,dao:g.daoLevel,age:g.characterAge(),
                maxAge:g.maxAge(),pact:!!pact,shield:!!shield,chance:g.getBreakthroughChance(),
                natural:g.getBreakthroughChance(false),risk:g.getEffectiveDemonChance(),raw:g.getDemonChance(),
                ward:g.getFormationBonus('demonReduction'),armor:g.getArtifactBonus('demonReduction'),
                charm:g.getArtifactBonus('breakthroughBonus'),altar:g.getFormationBonus('breakthroughBonus'),
                tech:g.getTechBonus('breakthroughBonus'),sect:g.getSectBonus('breakthroughBonus'),
                equip:[...g.equippedTechniques],forms:{...g.formations}
            }:null;
            const result=attempt.apply(this,args);
            if (!['none','blocked'].includes(result.result)) {
                row.attempts++;
                if (first) {row.first9.push(snap);last9=life();}
                if (snap?.at==='9.4') row.finishes.push({...snap,result:result.result});
                if (in9) row.stage9++;
                if (g.isTechEquipped('void_absorption')) row.usesVoid++;
                if (!shield && g.flags.demonFailsafeUsed) row.firstShield++;
                if (['fail','demon','abyssChoice'].includes(result.result)) {
                    row.failed++;
                    if(in9) row.failed9++;
                    if(pact) row.afterDeal++;
                }
            }
            return result;
        };
    });
    if (r.stop==='target') assert.equal(r.lastSect,sect);
    assert.equal(r.falls,r.demons+r.refused);
    return {...r,variant};
}
module.exports={run};
if (require.main===module && !isMainThread) parentPort.on('message',x=>parentPort.postMessage(run(x)));
else if(require.main===module){
    const [names='base,without,circle',count=20,parallel=8,first=1]=process.argv.slice(2);
    const tasks=[];
    for(let seed=+first;seed<+first+(+count);seed++) for(const variant of names.split(',')) tasks.push({seed,variant});
    for(let i=0,total=Math.min(+parallel,tasks.length);i<total;i++) {
        const worker=new Worker(__filename);
        worker.on('message',r=>{
            console.log(JSON.stringify(r));
            if(tasks.length) worker.postMessage(tasks.shift());
            else worker.terminate();
        });
        worker.postMessage(tasks.shift());
    }
}
