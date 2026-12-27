// Одинаковая подготовка для двух школ. Все траты и передачи делает сама игра.
const assert = require('node:assert/strict');
const {createStrategy} = require('../../tools/playtest-strategy');
const {moonCost} = require('../../tools/playtest-economy');

module.exports = function createLake(ctx, options, meta) {
    const {g, recipes, abyss, techniques} = ctx.run(`({
        g:game, recipes:MOON_BATCHES, abyss:LOCATIONS.find(l=>l.id==='demon_abyss'), techniques:TECHNIQUES
    })`);
    const lake = 'moon_lake', jade = 'jade_purity', alch = 'alchemist_heir', hero = 'wandering_warrior';
    const orders = ['breath','dao','ascend'];
    const {policy} = options;
    const {formations} = policy;
    let active, trip, waiting, finishing, elapsed = 0, born = g.years;
    const life = () => g.prestige.totalRebirths+1;
    const cooking = () => !meta.receivedLife && g.prestige.lastBody === alch;
    const age = () => g.characterAge();
    const sealed = () => g.flags.moonSealed || [];
    const remaining = () => orders.filter(id => !sealed().some(b => b.id === id));
    const reserve = () => ({...moonCost(g,remaining().map(id=>recipes[id])),stones:300});
    meta.uses = {};
    meta.cookLives = 0;
    const spend = g.spendMoonSupply;
    g.spendMoonSupply = function(id,tech) {
        const ok = spend.call(this,id,tech);
        if (ok) meta.uses[id] = (meta.uses[id] || 0)+1;
        return ok;
    };
    const apply = g._applyDemonSetback;
    g._applyDemonSetback = function(...args) {
        const before = g.equippedArtifacts.treasure?.secondBreath;
        const res = apply.apply(this,args);
        if (before && g.flags.secondBreath) meta.uses.breath = 1;
        return res;
    };

    function joinLake() {
        if (g.sect?.id === lake) return;
        if (g.meetsSectRequirements(lake)) {
            if (g.sect?.id === jade) g.leaveSect();
            if (!g.sect) g.joinSect(lake);
        } else if (g.canJoinSect(jade)) g.joinSect(jade);
    }

    // Углубления и случайные траты в этой жизни уступают месту заказу.
    const plan = {
        join:joinLake, reserve, busy:()=>true, keepPills:()=>true, saveStones:()=>false,
        targetRank:()=>g.sect?.id===lake ? 4 : 0, temporary:()=>g.sect?.id!==lake,
        formations:()=>['qiPillar','alchemyFurnace','breakthroughAltar'],
        trip:()=>trip, prepare:()=>waiting, trainForTrip:()=>waiting && finishing!=null,
        adjustTechniques(chosen) {
            if (!chosen.length || finishing==null || g.flags.moonAbyss>=3) return;
            if (!waiting && g.expedition?.locationId!=='demon_abyss') return;
            const score=t=>t.effects.combatPower*(g.techLevels[t.id] || 1);
            const pick=techniques.filter(t=>t.effects?.combatPower && g.hasTechnique(t.id))
                .sort((a,b)=>score(b)-score(a))[0];
            if (pick && !chosen.includes(pick.id)) chosen[chosen.length-1]=pick.id;
        }
    };
    function prepare() {
        trip = null;
        waiting = false;
        if (g.sect?.id!==lake) return;
        if (!g.flags.moonAscended) {
            const pick = g.techniques.map(id=>({id,info:g.getTechAscendInfo(id)}))
                .filter(p=>p.info && !p.info.locked && !p.info.lethal)
                .sort((a,b)=>a.info.essence-b.info.essence)[0];
            if (pick && g.daoEssence>=pick.info.essence) g.ascendTechnique(pick.id);
        }
        // Местная защита у Алхимика предохраняет от потери всего заказа.
        if (g.realmIndex>=5 && !g.getMoonReserve().queue.length) {
            const r = g.getMoonRecipe('return');
            const cost = g.getMoonRecipeCost(r);
            if (g.pills>=cost.pills && g.artifactDust>=cost.totalDust) {
                while (g.refinedPills<r.refined && g.canRefinePill(1)) {
                    const n=g.refinedPills;
                    g.refinePillTier(1);
                    if (g.refinedPills<=n) break;
                }
                if (g.getMoonRecipe('return').canCraft) g.craftMoonPill('return');
            }
        }
        const need = reserve();
        const funded = g.pills>=need.pills && g.artifactDust>=need.dust && g.daoEssence>=need.essence;
        const eligible = g.getSectRankIndex()===4 && g.isBodyUnlocked(hero);
        const ruins = !(g.flags.moonRuins>=3), deep = !(g.flags.moonAbyss>=3);
        if (eligible && funded && !deep && !ruins && g.flags.moonAscended) {
            const choices = g.getMoonWorkshop().techniques;
            const tech = ['stone_meditation','basic_breathing'].find(id=>choices.some(t=>t.id===id));
            for (const id of remaining()) {
                if (!g.craftMoonBatch(id,id==='ascend' ? tech : undefined)) break;
            }
            if (!remaining().length) return true;
        }
        const needAbyss = eligible && funded && deep && g.realmIndex>=abyss.minRealm;
        if (needAbyss) finishing ??= age();
        waiting = g.isBodyUnlocked(hero) && g.maxAge()-age()>60 &&
            ((needAbyss && (g.expedition?.locationId==='demon_abyss' || age()-finishing<12*abyss.duration))
             || (g.realmIndex>=7 && g.subLevel===4));
        if (g.realmIndex>=3 && !g.isTravelBusy() &&
            (!funded || g.getSectRankIndex()<4 && g.realmIndex>=7 || ruins || deep && g.realmIndex>=6)) {
            const preferred = [];
            if (ruins) preferred.push('forgotten_ruins');
            if (deep) preferred.push('demon_abyss');
            trip={farm:true,preferred};
        }
    }
    function begin() {
        waiting=false; trip=null; finishing=null;
        if (cooking()) meta.cookLives++;
        const sect = meta.receivedLife ? options.sect : cooking() ? lake : jade;
        policy.formations = meta.receivedLife ? formations : null;
        policy.bodies = [meta.receivedLife ? hero : alch,'merchant_son','peasant'];
        active = createStrategy(ctx,{...options,sect,plan:cooking() ? plan : null,farm:!!meta.receivedLife});
    }
    function act() {
        if (g.gameOver || g.pendingRebirth || g.flags.abyssDemonChoice==='pending') return;
        if (!meta.receivedLife) {
            const canRetire = g.realmIndex>=3 && age()>=150;
            if (cooking()) joinLake();
            if ((cooking() ? prepare() : g.realmIndex>=6) && canRetire) {
                active.gear.equip('legacy');
                return 'retire';
            }
        } else if (meta.receivedLife===life()) {
            if (g.realmIndex>=7 && g.daoLevel<g.getRequiredDaoLevel() && g.qi>=g.qiNeeded() && g.getMoonSupply('dao'))
                g.drinkMoonDao();
        }
        return active.act();
    }
    function rebirth() {
        elapsed += g.years-born;
        const delivery = cooking() && g.getRebirthInheritance(hero).moon.length===orders.length;
        if (delivery) {
            assert.ok(g.isBodyUnlocked(hero));
            policy.bodies=[hero,'merchant_son','peasant'];
            meta.supplies = Object.fromEntries(sealed().map(b=>[b.id,b.count]));
            meta.ascendTarget = sealed().find(b=>b.id==='ascend').techId;
        }
        const result = active.rebirth();
        born=g.years;
        if (delivery) {
            assert.equal(result.body,hero);
            assert.ok(g.equippedArtifacts.treasure?.secondBreath);
            assert.equal(g.getMoonSupply('dao'),3);
            assert.equal(g.getMoonSupply('ascend',meta.ascendTarget),1);
            meta.receivedLife=life();
            meta.prepYears=elapsed;
        }
        begin();
        return result;
    }
    begin();
    return {act,rebirth,equipTechniques:()=>active.equipTechniques(),get gear(){return active.gear;}};
};
