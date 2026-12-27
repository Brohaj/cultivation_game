'use strict';
// Только архивные сравнения меняют таблицу внутри своей игровой VM.
// Серии с приоритетом II используют игровые цены и формулы без надбавок.
const assert=require('node:assert/strict');
const id='sect_genius';
function install(ctx,study={}) {
    const legacy=study.legacy || study.mode==='legacy';
    if(!legacy && !['normal','save','fast'].includes(study.mode)) return;
    const levels=ctx.run('BODY_ASCENSIONS.sect_genius');
    const prices=legacy?[80,160,300]:[40,80,160];
    for(const [i,tier] of levels.entries()) {
        tier.cost=prices[i];
        if(legacy) {
            tier.perkUpgrade.contributionMult=[1.75,2,2.5][i];
            delete tier.perkUpgrade.returnRealm;
            delete tier.perkUpgrade.masteryBonus;
        }
    }
}
// Между I и II. В том же меню после покупки II оставляем остаток
// обычной очереди. Никаких покупок звёзд на промежуточные тела.
function prepareSecond(g,soul) {
    assert.equal(g.getBodyAscensionLevel(id),1);
    assert.ok(g.beginRebirth(g.gameOver));
    const before=g.prestige.karma, reserve=soul.karmaReserve(),price=g.getBodyAscendCost(id);
    const eligible=g.canAscendBody(id);
    let spent=0;
    if(eligible && before-price>=reserve) {
        assert.ok(g.ascendBody(id));
        spent=before-g.prestige.karma;
        assert.equal(spent,price);
        assert.equal(g.getBodyAscensionLevel(id),2);
    }
    return {before,reserve,price,eligible,spent};
}
module.exports={install,prepareSecond};
