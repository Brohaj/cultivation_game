'use strict';
// Наблюдение за расходами и фактически сработавшими бонусами. Без дополнительных бросков.
module.exports=function geniusTrace(ctx,meta) {
    const g=ctx.run('game'),levels=ctx.run('CULT_FORMATIONS.find(f=>f.id==="wardCircle")');
    const events=meta.geniusLog={};
    const detailed=meta.geniusStudy?.prioritySecond;
    const hero=()=>g.prestige.lastBody==='sect_genius';
    const current=()=>events[g.prestige.totalRebirths+1]??={rolls:0,one:0,two:0,rankAtEntry:null,
        circlePaid:0,circleCost:0,circleMax:0,circleRolls:0,active16:0,unlockedAt:null,
        accepted:0,devoured:0,suppressed:0,protected:0};
    const join=g.joinSect;
    g.joinSect=function(...args) {
        const ok=join.apply(this,args);
        if(ok && hero()) {
            const r=current();
            r.rankAtEntry=g.getSectRankIndex();
            r.advanced=g.hasTechnique(g.getSectTechniques()[1].id);
            if(g.prestige.unlockedFormations.includes('wardCircle'))r.unlockedAt=g.characterAge();
        }
        return ok;
    };
    const sync=g._ensureSectFormations;
    g._ensureSectFormations=function(...args) {
        const changed=sync.apply(this,args);
        if(changed && hero() && g.prestige.unlockedFormations.includes('wardCircle'))
            current().unlockedAt??=g.characterAge();
        return changed;
    };
    const buy=g.buyFormation;
    g.buyFormation=function(id,...args) {
        const price=id==='wardCircle'?g.getFormationUpgradeCost(id):0;
        const ok=buy.call(this,id,...args);
        if(ok && id==='wardCircle' && hero()) {
            const r=current();
            r.circlePaid=g.formations[id];
            r.circleCost+=price;
        }
        return ok;
    };
    const resolve=g.resolveAbyssChoice;
    g.resolveAbyssChoice=function(action) {
        const ok=resolve.call(this,action);
        if(ok&&hero()) current()[action]++;
        return ok;
    };
    const hold=()=>meta.geniusStudy.holdFrom!=null && hero() && g.sect?.id===meta.geniusStudy.sect &&
        g.getBodyAscensionLevel('sect_genius')>=meta.geniusStudy.holdFrom;
    if(meta.geniusStudy.holdFrom!=null || meta.sealLog) {
        const remove=g.unequipTechnique;
        g.unequipTechnique=function(id,...args) {
            const useSeal=meta.sealLog && (meta.geniusStudy.mode==='seal' || g.prestige.totalRebirths+1===meta.receivedLife);
            const pinned=useSeal ? hero() && (
                (id==='body_sect_prodigy' && !g.hasTechnique('dao_heart_mirror')) ||
                (meta.sealLog[g.prestige.totalRebirths+1]?.lock && ['solitude_breath','dao_heart_mirror'].includes(id))
            ) : hold() && g.getSectTechniques().some(t=>t.id===id);
            const ok=remove.call(this,id,...args);
            if(ok && pinned)current().released=(current().released||0)+1;
            return ok;
        };
    }
    const bt=g.breakthrough;
    g.breakthrough=function(...args) {
        if(!hero()) return bt.apply(this,args);
        const r=current();
        const mastery=Math.round((g.getGeniusMasteryBonus?.()||0)/.04);
        const active=g.isFormationSelected('wardCircle')?g.getActiveFormationLevel(levels):0;
        const safe=!!g.flags.demonFailsafeUsed;
        const rolled=detailed && g.realmIndex>=3;
        const atWall=rolled && g.realmIndex>=7;
        const techs=rolled && hold()?g.getSectTechniques():null;
        const both=techs?.length===2 && techs.every(t=>g.hasTechnique(t.id));
        const worn=both && techs.every(t=>g.isTechEquipped(t.id));
        const result=bt.apply(this,args);
        if(!['none','blocked'].includes(result.result)) {
            r.rolls++;
            if(techs) {
                const h=r.hold??={ids:techs.map(t=>t.id),known:0,worn:0,late:0,lateWorn:0};
                if(both) h.known++;
                if(worn) h.worn++;
                if(atWall && both) h.late++;
                if(atWall && worn) h.lateWorn++;
            }
            if(rolled) {
                const b=r.mastery??={all:[0,0,0],wall:[0,0,0]};
                b.all[mastery]++;
                if(atWall)b.wall[mastery]++;
            }
            if(mastery) r[mastery===1?'one':'two']++;
            if(!safe && g.flags.demonFailsafeUsed) r.protected++;
            if(active) {
                r.circleRolls++;
                r.circleMax=Math.max(r.circleMax,active);
                if(active===16)r.active16++;
            }
        }
        return result;
    };
};
