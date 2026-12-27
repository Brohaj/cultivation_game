// Сравнение цен и запаса Лунного Озера. Локальный изолированный старт с нуля,
// никогда не читает сохранения. Темп развития задаёт сама игра.
const {runPlaytest} = require('./playtest');
const {createStrategy} = require('./playtest-strategy');
const {moonCost} = require('./playtest-economy');
const assert = require('node:assert/strict');

const lake = 'moon_lake', jade = 'jade_purity';
const builds = {
    survival: ['breath', 'ascend'],
    forge: ['guard', 'extract'],
    practice: ['dao', 'ascend', 'ascend'],
    master: ['breath', 'dao', 'ascend'],
    quick: ['dao'],
    reserve: ['breath'],
    dual: ['breath','dao'],
};
const menu = {
    // Очищенные пилюли, пыль, эссенция за всю партию.
    ascend:[2,0,40], guard:[5,65,0], dao:[4,50,40], extract:[5,80,80], breath:[6,100,100]
};
const testMenu = {
    ascend:[4,0,65], guard:[8,100,0], dao:[7,80,60], extract:[8,120,120], breath:[16,300,300]
};
function configure(ctx, {price, capacity, doses, variant, breathPrice}) {
    const {g, recipes, places} = ctx.run('({g:game, recipes:MOON_BATCHES, places:MOON_CAPACITY})');
    g.secondBreathVariant = variant;
    if (capacity) places.splice(2, 3, ...capacity);
    for (const [id, r] of Object.entries(recipes)) {
        if (price) [r.refined,r.dust,r.essence] = price==='pilot' ? testMenu[id] : menu[id].map(n => Math.ceil(n * price));
        if (id==='breath' && breathPrice) [r.refined,r.dust,r.essence] = breathPrice;
        if (doses?.[id]) r.count = doses[id];
    }
    return {g, recipes, places};
}

function simulate({seed = 1, set = 'survival', variant = 'short', alchemist = false,
    sect = 'jade_purity', body = 'wandering_warrior', price, capacity, doses,
    stop = 'recipient', control = false, ...meta} = {}) {
    const orders = builds[set];
    const forge = set === 'forge';
    const out = {seed,set,variant,alchemist,sect,body,price,capacity,doses,control,...meta,
        ready:null, received:null, uses:{}, trigger:null, recovered:null, returned:null, prep:[]};
    function strategyFactory(ctx, options) {
        const {g, recipes, places} = configure(ctx, {price,capacity,doses,variant,breathPrice:meta.breathPrice});
        const abyssLocation = ctx.run("LOCATIONS.find(l => l.id === 'demon_abyss')");
        const techniques = ctx.run('TECHNIQUES');
        const space = orders.reduce((s,id) => s+recipes[id].slots,0);
        const rank = places.findIndex(n=>n>=space);
        assert.ok(rank>=2);
        let bot, life = 1, packed = 0, waiting = false, entry, trip;
        const now = () => g.characterAge();
        const step = () => g.realmIndex * 4 + g.subLevel - 1;
        const cooking = () => !out.received && (!alchemist || g.prestige.lastBody === 'alchemist_heir');
        // Снимок сразу после повышения и ДО расходов на варку, только первое
        // достижение каждого ранга в серии. Не предполагаем, что все рецепты открыты.
        const promote = g._syncSectRank;
        out.ranks = {};
        g._syncSectRank = function(...args) {
            const ok = promote.apply(this,args);
            if (cooking() && g.sect?.id===lake && g.sect.rank>=2 && !out.ranks[g.sect.rank]) {
                const w = g.getMoonWorkshop();
                out.ranks[g.sect.rank] = {life,age:now(),body:g.prestige.lastBody,pills:g.pills,refined:g.refinedPills,
                    year:g.years, recipientUnlocked:g.isBodyUnlocked(body),
                    dust:g.artifactDust,essence:g.daoEssence,rate:g.getRefineCount(),
                    available:w.recipes.filter(r=>r.unlocked).map(r=>r.id)};
            }
            return ok;
        };
        const follow = () => {
            const dest = cooking() ? lake : out.received ? sect : jade;
            // Условия приёма проверяем только при вступлении. Потеря ступени
            // после отката не вынуждает выйти из Культа и обнулить Дао.
            if (g.sect?.id === dest) return;
            const key = g.meetsSectRequirements(dest) ? dest : jade;
            if (g.sect?.id === key || !g.meetsSectRequirements(key)) return;
            if (g.sect) g.leaveSect();
            if (g.joinSect(key) && key === lake && cooking()) {
                entry = {life,age:now(),body:g.prestige.lastBody,events:[]};
                out.prep.push(entry);
            }
        };
        // Не даём Кругу скрыть срабатывания. Все прочие покупки штатные.
        const select = g.selectFormation;
        g.selectFormation = function(id, ...args) {
            return id !== 'wardCircle' && select.call(this,id,...args);
        };
        const spend = g.spendMoonSupply;
        g.spendMoonSupply = function(id,...args) {
            if (!spend.call(this,id,...args)) return false;
            out.uses[id] = (out.uses[id] || 0) + 1;
            return true;
        };
        const setback = g._applyDemonSetback;
        g._applyDemonSetback = function() {
            const origin = step(), before = g.flags.secondBreathGranted && g.equippedArtifacts.treasure?.secondBreath;
            const r = setback.call(this);
            if (out.received?.life===life && before && g.flags.secondBreath) {
                out.trigger = {life,age:now(),origin,after:step(),limit:g.naturalMaxAge()};
            }
            return r;
        };
        function reserve() {
            if (!cooking()) return {};
            const left = orders.slice(packed).map(id => recipes[id]);
            return {...moonCost(g,left), stones:300};
        }
        const plan = {
            join:follow, keepPills:cooking, busy:cooking, saveStones:()=>false, prepare:()=>waiting,
            reserve, targetRank:()=>cooking() && g.sect?.id===lake ? rank : 0,
            temporary:()=>cooking() && g.sect?.id!==lake,
            formations:()=>cooking() ? ['qiPillar','alchemyFurnace','breakthroughAltar'] : undefined,
            trip:()=>cooking() ? trip : null,
            trainForTrip:()=>waiting && !!entry?.finishing,
            adjustTechniques(chosen) {
                // Пока собираем последний ингредиент, оставляем боевую технику
                // и в походе. Иначе после оплаты маршрут может стать опасным.
                if (chosen.length && entry?.finishing && !(g.flags.moonAbyss>=3) &&
                    (waiting || g.expedition?.locationId === 'demon_abyss')) {
                    const score=t=>t.effects.combatPower*(g.techLevels[t.id] || 1);
                    const pick=techniques.filter(t=>t.effects?.combatPower && g.hasTechnique(t.id))
                        .sort((a,b)=>score(b)-score(a))[0];
                    if (pick && !chosen.includes(pick.id)) chosen[chosen.length-1]=pick.id;
                    if (pick) return;
                }
                if (g.flags.demonFailsafeUsed && g.canBreakthrough() && chosen.length) {
                    const id = g.sect?.id === jade ? 'jade_barrier' : 'flame_tempering';
                    if (g.hasTechnique(id) && !chosen.includes(id)) chosen[chosen.length-1] = id;
                }
            }
        };
        bot = createStrategy(ctx, {...options, plan});
        const {act,rebirth} = bot;
        bot.stopAfterLife = () => stop==='recipient' && !!out.received;
        function prepare() {
            trip = null;
            if (g.sect?.id !== lake) return;
            const f = g.flags;
            // Заточка и первое вознесение здесь сами открывают заказы.
            if (forge && !f.moonTempered) {
                const art = g.artifacts.find(a=>!a.transcend && a.enhance<5 && !['common','uncommon'].includes(a.tier));
                if (art) g.enhanceArtifact(art.id,art.enhance>=4 && g.stones>300);
            }
            if (orders.includes('ascend') && !f.moonAscended) {
                const pick = g.techniques.map(id=>({id, info:g.getTechAscendInfo(id)}))
                    .filter(({info})=>info && !info.locked && !info.lethal)
                    .sort((a,b)=>a.info.essence-b.info.essence)[0];
                if (pick) g.ascendTechnique(pick.id);
            }
            const need = reserve();
            const funded = g.pills>=need.pills && g.artifactDust>=need.dust && g.daoEssence>=need.essence;
            const eligible = g.getSectRankIndex()>=rank && g.isBodyUnlocked(body);
            const unlocked = eligible && orders.every(id=>g.getMoonWorkshop().recipes.find(r=>r.id===id).unlocked);
            if (unlocked) entry.unlocked ??= now();
            if (unlocked && funded) while (packed<orders.length) {
                const id = orders[packed];
                const w = g.getMoonWorkshop();
                const techId = id==='ascend' ? (w.techniques.find(t=>t.id==='basic_breathing') || w.techniques[0])?.id : undefined;
                if (!w.recipes.find(r=>r.id===id).canCraft) break;
                const event = {id,age:now(),rank:g.getSectRankIndex(),pills:g.pills,dust:g.artifactDust,essence:g.daoEssence};
                assert.ok(g.craftMoonBatch(id,techId));
                entry.events.push(event);
                packed++;
            }
            if (packed === orders.length && g.isBodyUnlocked(body)) {
                if (!out.ready) out.ready = {life,age:now(),rank:g.getSectRankIndex(),realm:g.realmIndex,
                    dust:g.artifactDust,essence:g.daoEssence,pills:g.pills};
                return true;
            }
            const abyss = (orders.includes('breath') && !(f.moonAbyss>=3)) || (forge && !f.moonTempered);
            const ruins = orders.includes('dao') && !(f.moonRuins>=3);
            // С открытым рангом можно закончить заказ, не рискуя на следующем
            // подуровне. Оставляем время на текущую поездку и три захода.
            const needAbyss = eligible && funded && orders.includes('breath') && !(f.moonAbyss>=3)
                && g.realmIndex >= abyssLocation.minRealm;
            if (needAbyss) entry.finishing ??= now();
            // Можно переждать временное усиление опасности или нарастить
            // боевую мощь. При затяжной нехватке силы продолжаем развитие.
            const finishTrips = needAbyss && (g.expedition?.locationId === 'demon_abyss' ||
                now()-entry.finishing < 12*abyssLocation.duration);
            waiting = g.isBodyUnlocked(body) && g.maxAge()-now()>60 &&
                (finishTrips || (g.realmIndex >= (rank===4 ? 7 : 6) && g.subLevel===4));
            const missingRank = g.getSectRankIndex()<rank && g.realmIndex >= (rank===4?7:rank===3?5:4);
            if (g.realmIndex>=3 && !g.isTravelBusy() && (!funded || missingRank || ruins || abyss && g.realmIndex>=6
                    || orders.includes('guard') && !(f.moonSalvaged>=3))) {
                const ids = [];
                if (ruins) ids.push('forgotten_ruins');
                if (abyss) ids.push('demon_abyss');
                if (forge && !f.moonTempered) ids.push('immortal_palace');
                trip = {farm:true, preferred:ids};
            }
            return false;
        }
        bot.act = () => {
            if (g.gameOver || g.pendingRebirth || g.flags.abyssDemonChoice==='pending') return;
            follow();
            const canRetire = g.realmIndex>=3 && now()>=150;
            if (!out.received && !cooking() && canRetire && g.realmIndex>=6) return 'retire';
            if (cooking() && prepare() && canRetire) {
                bot.gear.equip('legacy');
                return stop==='prep' ? 'prepared' : 'retire';
            }
            if (out.received) {
                if (out.trigger?.life===life) {
                    if (g.naturalMaxAge()>now()+1) out.recovered ??= now()-out.trigger.age;
                    if (step()>=out.trigger.origin) out.returned ??= now()-out.trigger.age;
                }
                if (g.realmIndex>=7 && g.daoLevel<g.getRequiredDaoLevel() && g.qi>=g.qiNeeded() && g.getMoonSupply('dao')) g.drinkMoonDao();
                const seal = g.getJadeSeal();
                if (g.flags.demonFailsafeUsed && seal.canSeal && g.getEffectiveDemonChance()>.05) g.bindJadeSeal();
            }
            const offer=g.getCoreTechniqueOffer();
            if (offer?.affordable && (!offer.cost || g.daoEssence >= offer.cost+(reserve().essence||0)))
                g.learnCoreTechnique(offer.ids.includes('stone_meditation')?'stone_meditation':offer.ids[0]);
            return act();
        };
        bot.rebirth = () => {
            if (entry) Object.assign(entry,{end:now(),packed,rank:g.getSectRankIndex(),realm:g.realmIndex,abyss:g.flags.moonAbyss});
            const ready = out.ready?.life===life && g.getRebirthInheritance().moon.length===orders.length;
            options.policy.bodies = ready || out.received ? [body,'merchant_son','peasant']
                : alchemist ? ['alchemist_heir','merchant_son','peasant'] : ['merchant_son','peasant'];
            if (ready && control) assert.ok(orders.includes('breath'));
            const meta=rebirth();
            life++; packed=0; waiting=false; entry=null;
            if (ready) {
                assert.equal(meta.body,body);
                out.received = {life,dust:g.artifactDust,essence:g.daoEssence,body:meta.body};
                if (orders.includes('breath')) {
                    assert.ok(g.equippedArtifacts.treasure?.secondBreath);
                    // Те же расходы и подготовка, сокровище осталось в сумке.
                    if (control) assert.ok(g.unequipArtifact('treasure'));
                }
            }
            return meta;
        };
        return bot;
    }
    const {result:r} = runPlaytest({seed, target:'10.1', lives:20, years:60000, sect, decisionSeconds:1,
        strategyFactory, farm:false, strategy:{artifactSets:true, artifactForge:forge, artifactFusion:forge,
        ascendTechniques:true, bodies:['merchant_son','peasant']}});
    const rec = out.received && r.lives[out.received.life-1];
    for (const point of Object.values(out.ranks)) {
        const current = r.lives[point.life-1];
        point.elapsed = r.lives.slice(0,point.life).reduce((n,l)=>n+l.years,0) - (current.year-point.year);
    }
    if (out.ready) out.ready.time = r.lives.slice(0,out.ready.life).reduce((n,r)=>n+r.years,0);
    return {...out,elapsed:r.elapsed,stop:stop==='recipient' && rec ? rec.reason : r.stop,lives:r.lives.length,won:r.reached,clicks:r.input.clicks,
        recipient:rec && {age:rec.age,peak:rec.peak,end:rec.end,reason:rec.reason,sect:rec.sect,fusions:rec.artifactStats.fusions}};
}
module.exports = {simulate, builds};
if (require.main === module) console.log(JSON.stringify(simulate(JSON.parse(process.argv[2]||'{}')),null,2));
