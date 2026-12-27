// Прогноз по открытым данным. Не делаем пробных бросков и не заглядываем в RNG.
function chooseTrip(hero, locations, reserve = {}, { farm = false, preferred = [], gear = false } = {}) {
    const required = hero.getRequiredDaoLevel();
    let remaining = -hero.daoProgress;
    for (let i = hero.daoLevel; i < required; i++) remaining += hero.daoNeeded(i);
    const dao = Math.max(0, remaining);
    const gap = (key, owned) => Math.max(0, (reserve[key] || 0) - owned);
    const dust = gap('dust', hero.artifactDust), essence = gap('essence', hero.daoEssence);
    const pills = gap('pills', hero.pills);
    if (!dao && !farm) return;
    const yearsLeft = hero.maxAge() - hero.characterAge();
    const power = hero.getCombatPower();
    const training = hero.getDaoTrainingPerYear();
    const qi = Math.max(0, hero.qiNeeded() - hero.qi);
    const average = r => r ? (r.min + r.max) / 2 : 0;
    let best, high = 0;
    for (const loc of locations) {
        if (!hero.canStartExpedition(loc.id) || power < hero.getEffectiveDangerLevel(loc)) continue;
        const cost = hero.getExpeditionEntry(loc).cost;
        if (hero.stones - cost < (reserve.stones || 0) && cost > 0) continue;
        const reward = hero.getExpeditionCultivationReward(loc);
        const t = reward.duration;
        if (t >= yearsLeft) continue;
        const priority = preferred.indexOf(loc.id);
        // Если практики дома хватит до возвращения, поездка только за Дао бесполезна.
        const usefulDao = Math.min(Math.max(0, dao - hero.getDaoTrainingGain(t)), averageDao(reward));
        if (!farm && !usefulDao && !(dust || essence || pills)) continue;
        const mult = hero.getExpeditionRewardMultipliers(loc);
        const drops = loc.rewards;
        const item = hero.getExpeditionArtifactReward(loc);
        const items = item.firstChance + item.secondChance + Number(item.extraArtifact);
        const salvage = hero.getDisassembleReward({tier:item.minTier || 'common'});
        const material = (key, need) => {
            const direct = average(drops[key]) * mult.resources;
            // Разбор оцениваем по нижней границе качества, лучший предмет может остаться у героя.
            const amount = direct + items * salvage[key] * .5;
            return Math.min(need, amount) / Math.max(1, need);
        };
        const resources = material('dust', dust) + material('essence', essence)
            + Math.min(pills, average(drops.pills) * mult.pills) / Math.max(1, pills);
        const artifact = gear && hero.hasArtifactSpace() ? items : 0;
        const qiFraction = Math.min(qi, reward.qi) / Math.max(1, reward.meditationQi);
        // Время сэкономленной практики и доля закрываемого заказа за год.
        // Аукцион уместен только за припасами или предметом, Дао за него нет.
        if (!usefulDao && !resources && !farm) continue;
        let score = usefulDao / Math.max(1, training) / t + qiFraction
            + (resources * 20 + artifact * 3) / t;
        if (farm) score += (average(drops.stones) * mult.stones - cost) / (100 * t)
            + average(drops.pills) * mult.pills / (10 * t);
        if (priority >= 0) score += 100 * (preferred.length - priority);
        if (score > high) { high = score; best = loc; }
    }
    return best;
}
function averageDao(reward) { return (reward.daoMin + reward.daoMax) / 2; }

function moonCost(g, recipes) {
    const sum = key => recipes.reduce((n,r) => n + (r[key] || 0), 0);
    const missing = Math.max(0, sum('refined') - g.refinedPills);
    return {pills: missing * g.getRefineCount(), dust: sum('dust') + missing * g.getRefineCost(1),
        essence: sum('essence')};
}

function nextMoonRecipe(g) {
    if (g.realmIndex < 5 || g.sect?.id !== 'moon_lake' && g.getMirrorSect() !== 'moon_lake') return;
    const s = g.getMoonReserve();
    if (s.queue.length < s.capacity) return 'return';
    if (s.native && g.realmIndex >= 6 && g.qi < g.qiNeeded() * .85) return 'full';
}

function brewMoonPills(g) {
    // Заново оцениваем рецепт и его цену после каждого клика.
    for (let i = 0; i < 5; i++) {
        const id = nextMoonRecipe(g);
        if (!id || id === 'full' && g.daoLevel < g.getRequiredDaoLevel()) return;
        const r = g.getMoonRecipe(id);
        const cost = moonCost(g,[r]);
        if (!r.available || g.pills < cost.pills || g.artifactDust < cost.dust) return;
        while (g.refinedPills < r.refined) {
            const before = g.refinedPills;
            if (!g.canRefinePill(1)) return;
            g.refinePillTier(1);
            if (g.refinedPills <= before) return;
        }
        if (!g.craftMoonPill(id)) return;
    }
}

module.exports = { chooseTrip, moonCost, nextMoonRecipe, brewMoonPills };
