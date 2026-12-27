'use strict';
// Обёртки считывают состояние до принятого броска. Нет дополнительных действий или бросков.
module.exports=function trace(ctx,meta) {
    const g=ctx.run('game'), school='hidden_hermit';
    const log=meta.trace=[];
    const id=()=>g.prestige.totalRebirths+1;
    const stage=()=>g.realmIndex+'.'+g.subLevel;
    function current() {
        const n=id();
        return log[n-1]??=( {life:n,joins:[],attempts:[],setbacks:[]} );
    }
    const join=g.joinSect;
    g.joinSect=function(sect) {
        const ok=join.call(this,sect);
        if(ok) current().joins.push({sect,age:g.characterAge(),stage:stage(),dao:g.daoLevel,slots:g.getMaxTechSlots(),
            body:g.prestige.lastBody,stars:g.getBodyAscensionLevel(g.prestige.lastBody),
            wealth:g.prestige.karmaUpgrades.wealth||0,karma:g.prestige.karma});
        return ok;
    };
    const start=g.rebirth;
    g.rebirth=function(...args) {
        const ok=start.apply(this,args);
        if(ok) {
            const r=current();
            r.body=g.prestige.lastBody;
            r.stars=g.getBodyAscensionLevel(r.body);
            r.karma=g.prestige.karma;
            r.levels={...g.prestige.karmaUpgrades};
        }
        return ok;
    };
    const set=g._applyDemonSetback;
    g._applyDemonSetback=function(...args) {
        const x={sect:g.sect?.id,age:g.characterAge(),at:stage(),mastery:g.getHiddenMastery(),
            dao:g.daoLevel,mirror:g.getMirrorSect(),techs:[...g.equippedTechniques],max:g.maxAge(),
            recovering:!!g.getHiddenRecovery(),used:!!g.flags.hiddenGuardUsed};
        const result=set.apply(this,args);
        Object.assign(x,{to:stage(),lostDao:x.dao-g.daoLevel,after:g.maxAge(),guard:!!g.getHiddenAgeFloor(),
            spent:!x.used && !!g.flags.hiddenGuardUsed});
        current().setbacks.push(x);
        return result;
    };
    const bt=g.breakthrough;
    g.breakthrough=function(...args) {
        if(id()<4 || g.realmIndex<3) return bt.apply(this,args);
        const x={sect:g.sect?.id,age:g.characterAge(),at:stage(),max:g.maxAge(),slots:g.getMaxTechSlots(),
            dao:g.daoLevel,mastery:g.getHiddenMastery(),mirror:g.getMirrorSect(),choice:g.flags.mirrorChoice||'',
            techs:[...g.equippedTechniques],chance:g.getBreakthroughChance(),risk:g.getEffectiveDemonChance(),
            remaining:!g.flags.demonFailsafeUsed,retention:g.getQiRetentionOnFailure(),guard:!!g.flags.hiddenGuardUsed};
        if(meta.sealLog && g.prestige.lastBody==='sect_genius') {
            x.learnedMirror=g.hasTechnique('dao_heart_mirror');
            if(meta.geniusStudy.mode==='seal' || id()===meta.receivedLife)
                x.locked=!!meta.sealLog[id()]?.lock;
        }
        const result=bt.apply(this,args);
        if(!['none','blocked'].includes(result.result)) {
            x.result=result.result;
            x.defense=result.defense||'';
            current().attempts.push(x);
        }
        return result;
    };
};
