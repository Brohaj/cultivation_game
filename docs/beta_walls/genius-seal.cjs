'use strict';
// Подбор вызывается только по истечении штатной минутной задержки.
// Порог запоминаем до конца жизни. Повторно снимать пару из-за падения
// числа освоенных после замены не нужно.
module.exports=function sealPlan(meta,afterFirst=null) {
    const log=meta.sealLog={};
    return function pinSect(g) {
        if(g.prestige.lastBody!=='sect_genius'||(g.sect&&g.sect.id!=='hidden_hermit'))return [];
        const life=g.prestige.totalRebirths+1;
        // В гибриде Печать обязательна только при первом выборе тела.
        // В следующих жизнях действует тот же подбор, что в серии hold2.
        if(afterFirst && life!==meta.receivedLife) return afterFirst(g);
        const r=log[life]??={};
        const mirror=g.hasTechnique('dao_heart_mirror');
        const mastery=g.getHiddenMastery();
        const mark=()=>({age:g.characterAge(),at:g.realmIndex+'.'+g.subLevel,mastery,
            slots:g.getMaxTechSlots(),rolls:meta.trace?.[life-1]?.attempts.length??0});
        if(mastery>=4) r.four??=mark();
        if(!mirror) return ['body_sect_prodigy'];
        r.mirror??=mark();
        if(!r.four||!g.hasTechnique('solitude_breath'))return [];
        r.lock??=mark();
        return ['solitude_breath','dao_heart_mirror'];
    };
};
