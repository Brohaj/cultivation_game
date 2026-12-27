// Все действия проходят через игровой инвентарь. Примерка не меняет героя и не делает бросков.
function createArtifactManager(ctx, policy, reserveResources = () => ({})) {
    const g = ctx.run('game');
    const { tiers, slots, max, cap } = ctx.run('({tiers:ARTIFACT_TIERS,slots:ARTIFACT_SLOTS,max:ENHANCE_MAX,cap:TRANSCEND_MAX})');
    const sets = policy.artifactSets;
    const forge = policy.artifactForge || policy.artifactFusion;
    const closed = () => g.gameOver || g.pendingRebirth || g.flags.abyssDemonChoice === 'pending';
    const preview = Object.create(g);
    const stats = {};
    function reset() {
        Object.assign(stats, {equips:0, swaps:0, byMode:{}, attempts:0, successes:0, protected:0,
            scrolls:0, donatedDust:0, maxed:0, fusions:0, firstFusion:null, disassembled:0});
    }
    reset();

    // Исходная оценка для контроля и разрешения равенств.
    function general(a) {
        const e = a.effects;
        return g.getArtifactEffectMult(a) * (tiers[a.tier].mult
            + 30 * (e.lifespan || 0) + 30 * (e.breakthroughBonus || 0)
            + 3 * (e.strength || 0) + 3 * (e.qi || 0) + 2 * (e.spirit || 0));
    }
    function wear(a, mode) {
        const old = g.equippedArtifacts[a.slot];
        if (old?.secondBreath === true || old?.id === a.id || !g.equipArtifact(a.id)) return;
        stats.equips++;
        if (old) stats.swaps++;
        stats.byMode[mode] = (stats.byMode[mode] || 0) + 1;
    }

    // Для каждой роли сравниваем предметы одного слота на общей базе.
    // Соседние слоты выбираем в фиксированном порядке, в том числе при равенстве.
    function choose(items, key) {
        let best, high = 0;
        for (const a of items) {
            const value = key(a);
            if (value > high) { high = value; best = a; }
        }
        return best;
    }
    function targetLevel(a) {
        if (forge) return max;
        const e = a.effects;
        return e.lifespan || e.breakthroughBonus || e.demonReduction ? 8 : 5;
    }
    function plans(atMax = false) {
        const all = {};
        for (const slot of slots) {
            let items = g.artifacts.filter(a => a.slot === slot && a.secondBreath !== true);
            if (!items.length) continue;
            // Сравниваем потенциал при целевой заточке отдельно от силы сейчас.
            // В инвентарь и выбор игрока возвращаются только настоящие предметы.
            if (atMax) items = items.map(a => a.transcend || a.enhance >= targetLevel(a)
                ? a : {...a, enhance:targetLevel(a)});
            const fallback = choose(items, general);
            const p = all[slot] = { fallback };
            if (!sets || items.length === 1) continue;
            items.sort((a,b) => general(b) - general(a));
            const best = key => choose(items, a => g.getArtifactEffectMult(a) * (a.effects[key] || 0));
            const metric = read => {
                preview.equippedArtifacts = {};
                const base = read();
                return choose(items, a => {
                    preview.equippedArtifacts = { [slot]: a };
                    return read() - base;
                });
            };
            p.qi = metric(() => preview.getStrengthMultiplier() * preview.getSpiritMultiplier()
                * (1 + preview.getArtifactBonus('qi') / 100));
            if (slot === 'armor') {
                p.lifespan = best('lifespan');
                p.ward = best('demonReduction');
                p.retention = best('qiRetention');
                p.breakthrough = p.retention || p.lifespan;
            } else if (slot === 'accessory') {
                p.breakthrough = metric(() => preview.getBreakthroughChance()
                    + preview.getArtifactBonus('breakthroughBonus') * 1e-8);
                p.dao = best('luck');
                p.legacy = best('karmaBonus');
            } else if (slot === 'treasure') {
                p.dao = metric(() => preview.getDaoTrainingPerYear()) || best('techXpSpeed');
                p.combat = best('daoSpeed') || p.qi;
            } else if (slot === 'weapon') {
                p.combat = metric(() => preview.getCombatPower());
            }
        }
        if (atMax) {
            const inventory = new Map(g.artifacts.map(a => [a.id,a]));
            for (const p of Object.values(all)) {
                for (const key of Object.keys(p)) if (p[key]) p[key] = inventory.get(p[key].id);
            }
        }
        return all;
    }

    // Учитываем защиту тела, секты и Круга, а также шанс прорыва с выбранным
    // аксессуаром. При одинаковом риске важнее удержание ци, затем долголетие.
    function breakthroughArmor(selected) {
        preview.equippedArtifacts = {...selected};
        let best, risk = Infinity, retention = 0, age = 0;
        for (const a of g.artifacts) {
            if (a.slot !== 'armor') continue;
            preview.equippedArtifacts.armor = a;
            const nextRisk = preview.getEffectiveDemonChance();
            if (nextRisk > risk) continue;
            const nextRetention = preview.getQiRetentionOnFailure();
            const nextAge = preview.maxAge();
            if (nextRisk < risk || nextRetention > retention ||
                (nextRetention === retention && nextAge > age)) {
                best = a;
                risk = nextRisk;
                retention = nextRetention;
                age = nextAge;
            }
        }
        return best;
    }

    function outfit(mode, choices = plans()) {
        const selected = {};
        // Сравниваем с пределом без сменных бонусов. При переодевании техник
        // или откате не снимаем броню, которая спасает от смерти на следующем тике.
        preview.equippedArtifacts = {};
        preview.equippedTechniques = [];
        const urgent = preview.maxAge() <= g.characterAge() + 10;
        delete preview.equippedTechniques;
        for (const [slot, p] of Object.entries(choices)) {
            let a = p[mode] || p.qi || p.fallback;
            if (mode === 'legacy') {
                a = p.legacy || p.fallback;
                if (g.prestige.karmaUpgrades.artifactMemory &&
                    (p.fallback.transcend > a.transcend || p.fallback.enhance > a.enhance)) a = p.fallback;
            }
            if (slot === 'weapon' && (g.expedition || mode === 'dao') && p.combat) a = p.combat;
            if (slot === 'armor' && urgent && p.lifespan) a = p.lifespan;
            selected[slot] = a;
        }
        for (const a of Object.values(g.equippedArtifacts)) {
            if (a?.secondBreath === true) selected[a.slot] = a;
        }
        if (mode === 'breakthrough' && choices.armor?.ward && !(urgent && choices.armor.lifespan)) {
            selected.armor = breakthroughArmor(selected);
        }
        return selected;
    }

    function equip(mode, choices) {
        if (!sets || closed()) return;
        for (const a of Object.values(outfit(mode, choices))) wear(a, mode);
    }

    function previewCombat() {
        if (!sets) return g;
        const hero = Object.create(g);
        hero.equippedArtifacts = outfit('combat');
        return hero;
    }

    function budget() {
        const {essence = 0, dust = 0, stones = 0} = reserveResources();
        return {essence:g.daoEssence - essence, dust:g.artifactDust - dust, stones:g.stones - Math.max(1500, stones)};
    }
    function enhancementPlan(a, focused) {
        if (closed()) return;
        const cost = g.getEnhanceCost(a);
        if (!cost) return;
        const free = budget();
        if (free.essence < cost.essence || free.dust < cost.dust) return;
        const high = a.enhance >= 7;
        const safe = a.enhance < 4 || a.enhance <= (g.getActiveBodyPerks().safeEnhance || 0)
            || g.getEnhanceChance(a) >= 1;
        const useGuard = !safe && high && g.getMoonSupply('guard') > 0;
        const protect = useGuard || (!safe && (focused || a.enhance >= 6) && free.stones >= cost.croneStones);
        if (high && !safe && !protect) {
            if (!g.daoScrolls) return;
            const projected = Object.create(g);
            projected.scrollFailstacksApplied = Math.min(10, g.scrollFailstacksApplied + g.daoScrolls);
            if (projected.getEnhanceChance(a) < 1) return;
        }
        return {protect, useGuard, free};
    }
    function enhance(a, focused) {
        let plan = enhancementPlan(a, focused);
        if (!plan) return;
        if (a.enhance >= 7) {
            // Лишнюю пыль можно пожертвовать за шанс на свиток. Саму заточку
            // и запас под слияние оставляем оплачиваемыми даже при неудаче.
            const surplus = plan.free.dust - plan.free.essence - 200;
            const missing = 10 - g.scrollFailstacksApplied - g.daoScrolls;
            const donation = Math.min(missing * 100, Math.floor(surplus / 100) * 100);
            if (focused && g.sect && donation > 0 && g.getEnhanceChance(a) < 1 && g.donateDust(donation)) stats.donatedDust += donation;
            while (g.daoScrolls && g.scrollFailstacksApplied < 10 && g.getEnhanceChance(a) < 1 && enhancementPlan(a, focused)) {
                if (!g.useDaoScroll()) break;
                stats.scrolls++;
            }
            // После каждого действия проходит игровое время. Проверяем заново
            // резерв, цену и необходимость защиты после применения свитков.
            plan = enhancementPlan(a, focused);
            if (!plan) return;
        }
        const {protect, useGuard} = plan;
        const result = g.enhanceArtifact(a.id, protect, useGuard);
        if (result.reason) return;
        stats.attempts++;
        if (protect) stats.protected++;
        if (result.success) {
            stats.successes++;
            if (a.enhance === max) stats.maxed++;
        }
    }

    function fuse(keep, reserve) {
        if (!policy.artifactFusion || !g.canFuseArtifact(keep.id)) return false;
        const cost = g.getFusionCost(keep);
        const free = budget();
        if (free.essence < cost.essence || free.dust < cost.dust) return false;
        const donor = g.getFusionCandidates(keep.id).find(a =>
            !reserve.has(a) && g.equippedArtifacts[a.slot]?.id !== a.id);
        if (!donor || !g.fuseArtifacts(keep.id, donor.id)) return false;
        stats.fusions++;
        stats.firstFusion ??= {year:g.years, at:g.realmIndex+'.'+g.subLevel, slot:keep.slot, name:keep.name};
        return true;
    }

    function manage() {
        if (closed()) return;
        const choices = plans();
        if (sets) equip(g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel()
            ? 'breakthrough' : g.expedition || g.qi >= g.qiNeeded() ? 'dao' : 'qi', choices);
        else for (const p of Object.values(choices)) wear(p.fallback, 'fixed');
        const worn = Object.values(g.equippedArtifacts).filter(a => a && a.secondBreath !== true);
        const members = plans => Object.values(plans).flatMap(p => Object.values(p).filter(Boolean));
        const projects = plans(true);
        const future = new Set(members(projects));
        const reserve = new Set([...worn, ...members(choices), ...future]);
        if (sets && choices.armor?.ward) reserve.add(outfit('breakthrough', choices).armor);
        const spare = g.artifacts.filter(a => a.secondBreath !== true && !reserve.has(a));
        // На +10 годится любой слот. У простого предмета самый низкий штраф заточки.
        const donor = forge && choose(spare.filter(a => !a.transcend), a => 10*a.enhance + 1/tiers[a.tier].mult);
        for (const a of spare) {
            if (forge && (a === donor || a.enhance === max || a.transcend)) continue;
            if (g.disassembleArtifact(a.id)) stats.disassembled++;
        }
        if (!forge) {
            // Не вкладываемся в заведомо более слабую вещь только потому,
            // что она успела получить несколько уровней до новой находки.
            const targets = worn.map(a => future.has(a) ? a : projects[a.slot].fallback);
            for (const a of targets.sort((a,b) => b.enhance - a.enhance)) {
                if (a.enhance < 7 && g.scrollFailstacksApplied) continue;
                if (a.enhance < targetLevel(a)) enhance(a, false);
            }
            return;
        }
        const targets = [...future].filter(a => (a.transcend || 0) < cap);
        const priority = a => (a.effects.breakthroughBonus ? 5 : a.effects.demonReduction ? 4 :
            a.effects.lifespan ? 3 : a.effects.qi || a.effects.strength || a.effects.spirit || a.effects.techXpSpeed ? 2 : 1);
        targets.sort((a,b) => priority(b) - priority(a) || general(b) - general(a));
        for (const a of targets) if (fuse(a, reserve)) return;
        // Если есть экстракт и готовая основа, закончить её пару выгоднее,
        // чем начинать ещё одну заточку. Без экстракта улучшаем сами комплекты.
        const pairing = donor && policy.artifactFusion && g.getMoonSupply('extract') > 0;
        const ready = pairing && targets.find(a => !a.transcend && a.enhance === max);
        const close = pairing && targets.find(a => !a.transcend && a.enhance === max - 1);
        const base = ready || close || targets.find(a => !a.transcend && a.enhance < max);
        if (!base) return;
        // Общие накопленные неудачи и свитки сбрасывает любой успех.
        // После дешёвых первых уровней сосредоточимся на одной паре.
        const project = base.enhance < max ? base : donor;
        if (!project || project.transcend || project.enhance >= max) return;
        if (project.enhance < 7 && !g.scrollFailstacksApplied && !g.enhanceFailstacks && !ready) {
            for (const a of worn) if (a !== project && future.has(a) && a.enhance < 3) enhance(a, false);
        }
        enhance(project, true);
        if (base.enhance >= max) fuse(base, reserve);
    }
    return { manage, equip, previewCombat, stats, reset };
}

module.exports = { createArtifactManager };
