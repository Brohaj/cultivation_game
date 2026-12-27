// Один ход игрока до годовых тиков. Время, броски и точку остановки задаёт прогон.
const JADE = 'jade_purity';
const { createTechniqueSelector, prepareHiddenSet } = require('./playtest-techniques');
const { planRebirth } = require('./playtest-rebirth');
const { createArtifactManager } = require('./playtest-artifacts');
const { manageSectEconomy } = require('./playtest-mentorship');
const { chooseTrip, moonCost, nextMoonRecipe, brewMoonPills } = require('./playtest-economy');

function createStrategy(ctx, { sect = JADE, route = 'dao', fromSave = false, farm = true,
    policy, history, reached = () => false, onAttempt = () => {}, onPill = () => {}, plan = null, soul = null,
    respectPracticePlan = false, select = createTechniqueSelector(ctx, policy) } = {}) {
    const g = ctx.run('game');
    const gear = createArtifactManager(ctx, policy, reserve);
    const pillDiscount = ctx.run('MOON_ASCEND_DISCOUNT');
    const { locations, adventures, schools, subLevels } = ctx.run(`({
        locations: LOCATIONS,
        adventures: ADVENTURES, schools: SECTS, subLevels: SUB_LEVELS
    })`);
    const school = schools.find(s => s.id === sect);
    if (!school) throw new Error('Неизвестная секта: ' + sect);
    if (!['early', 'dao'].includes(route)) throw new Error('Неизвестный маршрут: ' + route);

    // Уходим только из временной школы, куда бот сам вступил в этой жизни.
    let temporaryJade = false;
    let importedLife = fromSave;
    function joinSchool() {
        if (temporaryJade && g.sect?.id === JADE && g.meetsSectRequirements(sect)) {
            if (g.leaveSect()) temporaryJade = false;
        }
        if (g.sect) return;
        if (g.canJoinSect(sect)) g.joinSect(sect);
        else if (g.canJoinSect(JADE)) temporaryJade = g.joinSect(JADE);
    }

    function manageAdventures() {
        if (g.expedition) return;
        for (const rumor of [...g.adventureRumors]) {
            if (g.activeAdventures.length || g.acceptAdventure(rumor.id)) break;
        }
        const adventure = g.activeAdventures[0];
        if (!adventure?.awaitingChoice) return;
        const { steps } = adventures.find(a => a.id === adventure.id);
        // За один визит пройти доступные мгновенные шаги, оставив ожидание игре.
        for (let i = 0; i < steps.length && g.activeAdventures[0] === adventure && adventure.awaitingChoice; i++) {
            if (soul && adventure.id === 'demon_lair' && adventure.currentStep === 1 && g.isSoulTainted()) {
                if (!soul.altar()) break;
                continue;
            }
            const { choices } = steps[adventure.currentStep];
            if (!choices.some((_, index) => g.chooseAdventureOption(0, index))) break;
        }
    }

    const secondsPerYear = ctx.run('GAME_SECONDS_PER_YEAR');
    const techniques = ctx.run('TECHNIQUES');
    const xpBase = ctx.run('TIER_XP_BASE');
    let nextChange = -Infinity;
    const defend = () => policy.sectDefense && !plan && policy.mode === 'adaptive' && g.sect?.id === sect;
    const sealYears = ctx.run('JADE_PREPARATION.yearsPerPoint');
    function pinDefense(chosen) {
        if (!defend() || !chosen.length || g.maxAge()-g.characterAge() <= 10) return;
        const mirror = sect === 'hidden_hermit' && g.flags.mirrorChoice;
        if (!mirror && !g.flags.demonFailsafeUsed) return;
        const id = mirror ? 'dao_heart_mirror' : sect === JADE ? 'jade_barrier'
            : sect === 'crimson_flame' ? 'flame_tempering' : null;
        if (!id || !g.hasTechnique(id)) return;
        if (!chosen.includes(id)) chosen[chosen.length-1]=id;
        if (sect !== 'crimson_flame' || chosen.length < 2 || !g.canBreakthrough()) return;
        const power = t=>t.effects.combatPower*(g.techLevels[t.id] || 1);
        const strike = techniques.filter(t=>t.effects?.combatPower && g.hasTechnique(t.id))
            .sort((a,b)=>power(b)-power(a))[0];
        if (strike && !chosen.includes(strike.id)) {
            const last=chosen.length-1;
            chosen[chosen[last]===id ? last-1 : last]=strike.id;
        }
    }
    function waitForSeal(yearsLeft) {
        if (!defend() || !g.flags.demonFailsafeUsed || g.realmIndex < 6 || g.getEffectiveDemonChance() <= .05)
            return false;
        const seal=g.getJadeSeal();
        if (!seal.equipped || seal.used || yearsLeft <= (seal.cost-seal.points)*sealYears+5) return false;
        if (!seal.canSeal) return true;
        g.bindJadeSeal();
        return false;
    }
    const worldSeconds = () => Math.round((g.years + g.getYearTimerProgress()) * secondsPerYear * 1000) / 1000;
    function equipTechniques() {
        if (g.gameOver || g.pendingRebirth || g.flags.abyssDemonChoice === 'pending') return;
        if (policy.artifactSets) {
            const ready = g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel();
            gear.equip(ready ? 'breakthrough' : g.expedition || g.qi >= g.qiNeeded() ? 'dao' : 'qi');
        }
        // Минутный интервал действует только для бота. Один подбор может
        // изменить несколько мест. Каждое снятие и надевание — отдельный клик.
        if (worldSeconds() < nextChange) return;
        const { chosen, reason, pinned } = select();
        plan?.adjustTechniques(chosen);
        if (sect === 'hidden_hermit' && policy.prepareHidden && policy.sectDefense &&
            !plan && policy.mode === 'adaptive' && reason !== 'age' &&
            (temporaryJade || g.sect?.id === sect)) {
            prepareHiddenSet(g, techniques, chosen);
        }
        pinDefense(chosen);
        // Защита и подбор освоенных техник могут заменить последние места.
        // Возвращаем обязательные техники до штатных снятий и надеваний.
        if (pinned?.length) {
            const next = [...new Set([...pinned, ...chosen])].slice(0, chosen.length);
            chosen.splice(0, chosen.length, ...next);
        }
        const replacing = chosen.some(id => !g.isTechEquipped(id))
            || g.equippedTechniques.some(id => !chosen.includes(id));
        for (const id of [...g.equippedTechniques]) {
            if (!chosen.includes(id)) g.unequipTechnique(id);
        }
        for (const id of chosen) {
            // За секунду между снятием и надеванием события могут выдать
            // новую технику и занять освободившееся место автоматически.
            if (!g.isTechEquipped(id) && g.equippedTechniques.length >= g.getMaxTechSlots()
                && g.equippedTechniques.some(key => !chosen.includes(key))) break;
            if (!g.isTechEquipped(id) && !g.equipTechnique(id)) throw new Error('Не удалось выбрать технику ' + id);
        }
        if (replacing) nextChange = worldSeconds() + 60;
        history.record(reason);
    }

    // Не отдаём третий слот временной школе, пока не открыт целевой чертёж.
    const special = { moon_lake:'alchemyFurnace', abyss_cult:'wardCircle',
        hidden_hermit:'realmGate', crimson_flame:'bladeArena' };
    const defaults = ['qiPillar', special[sect], 'breakthroughAltar'].filter(Boolean);
    const preferredFormations = () => plan?.formations?.() || policy.formations ||
        (plan ? [...new Set([...defaults,'wardCircle', ...school.formations])] : defaults);
    function reserve() {
        const order = plan?.reserve?.();
        if (order) return order;
        if (soul?.moon()) {
            const { pills, dust, essence } = g.getSoulCleansing().moon;
            return { pills, dust, essence, stones: 0 };
        }
        const stock = {essence:plan?.reserveEssence?.() || 0, dust:0, pills:0, stones:0};
        if (plan?.keepPills?.()) stock.pills = g.pills;
        if (plan) return stock;
        if (g.maxAge() - g.characterAge() > 30) {
            const rumor = g.adventureRumors.find(r => r.id.startsWith('ascend'));
            const cost = rumor && adventures.find(a => a.id === rumor.id)?.ascendCost;
            if (cost) Object.assign(stock, cost);
            else if (g.realmIndex === 5 && Object.values(g.expeditionCompletions || {}).some(n => n > 0)) {
                // Короткий запас для первого испытания при активных походах.
                stock.dust = stock.essence = 100;
            }
            const id = nextMoonRecipe(g) || (g.sect?.id === 'moon_lake' && g.realmIndex >= 6 ? 'full' : null);
            if (id) {
                const cost = moonCost(g,[g.getMoonRecipe(id)]);
                stock.dust += cost.dust;
                stock.pills = cost.pills;
            }
            if (g.realmIndex >= 3 && g.daoLevel < g.getRequiredDaoLevel()) stock.stones = Math.max(30,stock.stones);
        }
        return stock;
    }
    function manageFormations() {
        // Как в renderFormations и updateUI, ждём Золотого Ядра и открытия панели.
        if (g.realmIndex < 3) return;
        for (const id of preferredFormations()) {
            if (!g.prestige.unlockedFormations.includes(id)) continue;
            if (!g.isFormationSelected(id)) g.selectFormation(id);
            if (g.isFormationSelected(id) && g.stones - (reserve().stones || 0) >= g.getFormationUpgradeCost(id))
                g.buyFormation(id);
        }
    }

    function ascendTechnique() {
        if (!policy.ascendTechniques || g.realmIndex < 3 ||
            (g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel())) return;
        const available = g.daoEssence - (reserve().essence || 0);
        let best;
        for (const id of g.equippedTechniques) {
            let info = g.getTechAscendInfo(id);
            if (!info || info.locked || info.lethal) continue;
            const usePill = info.essence >= pillDiscount && g.getMoonSupply('ascend', id) > 0;
            if (usePill) info = g.getTechAscendInfo(id, true);
            if (info.essence > available) continue;
            const tech = techniques.find(t => t.id === id);
            const effects = g.getTechniqueEffects(tech);
            // Сброс до первого уровня временно ослабляет технику. Оцениваем
            // срок повторного обучения без одноразового ускорения памяти.
            let xp = 0;
            for (let level = 1; level < tech.maxLevel; level++)
                xp += Math.floor(xpBase[info.to] * level * Math.pow(1.2, level));
            const years = xp * g.getTechniqueMemoryMultiplier(id) / (g.techXpPerTick(id) * secondsPerYear);
            if ((info.ageAfter ?? g.maxAge()) - g.characterAge() <= years + 10) continue;
            const focus = g.daoLevel < g.getRequiredDaoLevel() ? 'daoSpeed' : 'qi';
            const priority = effects[focus] ? 3 : effects.breakthroughBonus || effects.techXpSpeed ? 2 : 1;
            const score = priority / Math.sqrt(Math.max(1, info.essence));
            if (!best || score > best.score) best = { id, score, usePill };
        }
        if (best) g.ascendTechnique(best.id, best.usePill);
    }

    function manageResources() {
        if (!plan && !soul?.moon() && policy.artifactFusion && g.sect?.id === 'moon_lake' && g.flags.moonTempered &&
            !g.getMoonSupply('extract') && g.artifacts.some(a=>a.enhance===10 && !a.transcend)) {
            const w=g.getMoonWorkshop();
            const extract=w.recipes.find(r=>r.id==='extract');
            const keep=reserve();
            if (w.sealed.some(b=>b.id==='extract') || (extract.canCraft &&
                g.daoEssence >= keep.essence + extract.essence &&
                g.artifactDust >= keep.dust + extract.totalDust && g.pills >= keep.pills + extract.pills &&
                g.craftMoonBatch('extract'))) g.openMoonExtracts();
        }
        ascendTechnique();
        gear.manage();
        if (!plan?.busy()) manageAdventures();
        if (!plan?.saveStones()) manageFormations();
        if (g.pills > (reserve().pills || 0) && g.qi < g.qiNeeded() * .7 && !plan?.keepPills?.()) {
            const before = g.qi;
            g.usePill();
            onPill(g.qi - before);
        }
    }

    function startTrip() {
        if (g.isTravelBusy() || g.realmIndex < 2) return;
        const order = plan?.trip?.() || (soul?.moon() && (g.flags.moonRuins || 0) < 3
            ? { farm:true, preferred:['forgotten_ruins'] } : null);
        if (!order && g.daoLevel >= g.getRequiredDaoLevel()) return;
        // Маршрут dao использует любую нехватку Дао. На early дополнительно
        // ждём пустую шкалу после попытки прорыва, чтобы поместилась награда.
        if (route === 'early' && g.qi >= g.qiNeeded() * .3) return;
        const hero = gear.previewCombat();
        const keep = reserve();
        const dest = chooseTrip(hero, locations, {...keep, stones:keep.stones > 30 && !order ? keep.stones : 0},
            {gear:policy.artifactFusion, ...order});
        // Награды зафиксированы при отправлении, но первый тик практики ещё впереди.
        if (dest) {
            gear.equip('combat');
            if (g.getCombatPower() >= g.getEffectiveDangerLevel(dest) && g.startExpedition(dest.id)) equipTechniques();
        }
    }

    function act() {
        if (g.gameOver || g.pendingRebirth || g.flags.abyssDemonChoice === 'pending') return;
        soul?.cleanse(gear);
        if (plan) plan.join();
        else joinSchool();
        if (defend() && sect === 'hidden_hermit' && !g.flags.mirrorChoice) {
            const choices=g.getMirrorChoices();
            const id=['moon_lake','crimson_flame','jade_purity','abyss_cult'].find(k=>choices.includes(k));
            if (id) g.chooseMirror(id);
        }
        if (reached()) { equipTechniques(); return; }
        const spend = g.characterAge() % 5 === 0;
        const targetRank = plan?.targetRank?.() || (soul?.moon() ? 2 : 0);
        manageSectEconomy(ctx, reserve(), {allowSpending:spend, temporary:temporaryJade || plan?.temporary?.(),
            saveStones:!!plan?.saveStones(),fastRank:!!targetRank,targetRank:targetRank || 4});
        if (!plan && !soul?.moon()) brewMoonPills(g);
        if (spend) manageResources();
        equipTechniques();
        // Пилюля и награда за поручение могли подготовить целевую попытку.
        if (reached()) return;

        // Требования к телу проверяются на момент рассеивания. После отката
        // от демона достигнутый ранее пик сам по себе тело не откроет.
        const canRetire = g.realmIndex >= 3 && g.characterAge() >= 150;
        const yearsLeft = g.maxAge() - g.characterAge();
        if (farm && policy.bodies.length && !importedLife && canRetire && yearsLeft > 5 && g.prestige.lastBody !== policy.bodies[0] &&
            (g.isBodyUnlocked(policy.bodies[0]) || (g.prestige.totalRebirths < 5 && g.realmIndex >= 6))) {
            gear.equip('legacy');
            return 'retire';
        }

        if (g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel()) {
            // Последняя стена беты. До выполнения требования по числу жизней
            // победа во временном Нефрите не завершает маршрут выбранной школы.
            if (farm && !plan && !importedLife && temporaryJade && canRetire &&
                g.realmIndex === 9 && g.subLevel === subLevels &&
                g.prestige.totalRebirths < (school.requirement.rebirths || 0)) {
                gear.equip('legacy');
                return 'retire';
            }
            const blocked = g.subLevel === subLevels && !g.meetsRealmRequirement(g.realmIndex + 1);
            if (blocked && (!farm || canRetire)) {
                gear.equip('legacy');
                return farm ? 'retire' : 'blocked';
            }
            const prepare = plan?.prepare() || (!blocked && waitForSeal(yearsLeft)) || (g.sect?.id === JADE && g.realmIndex >= 6 && yearsLeft > 50 &&
                g.getBreakthroughChance() < .5 && g.getJadePreparation().points < 7);
            if (!blocked && !prepare) {
                if (policy.artifactSets) gear.equip('breakthrough');
                const realm = g.realmIndex, sub = g.subLevel;
                const outcome = g.breakthrough();
                onAttempt(realm, sub, outcome.result);
                if (g.flags.abyssDemonChoice === 'pending') return;
                if (plan && reached()) return;
                equipTechniques();
                if (reached()) return;
            }
        }
        startTrip();
        // Ручное назначение даже того же занятия отменяет расписание.
        if (respectPracticePlan && g.practicePlan?.enabled) return;
        const needsDao = g.daoLevel < g.getRequiredDaoLevel();
        if (plan?.trainForTrip?.() && !needsDao && g.qi >= g.qiNeeded()) g.setActivity('body');
        else if (!g.expedition && needsDao && g.sect && g.flags.karmaChoices?.flow === 'dao')
            g.setActivity(g.getSectPracticeActivity());
        else if (!g.expedition && (g.qi < g.qiNeeded() || !needsDao)) g.setActivity('meditation');
        else if (needsDao) g.setActivity(g.getSectPracticeActivity());
        else g.setActivity(g.strength < g.spirit ? 'body' : 'dao');
    }

    function rebirth() {
        const meta = planRebirth(g, policy, soul);
        nextChange = -Infinity;
        gear.reset();
        temporaryJade = false;
        importedLife = false;
        return meta;
    }

    return { act, rebirth, equipTechniques, gear };
}

module.exports = { createStrategy };
