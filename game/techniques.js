// ============================================================
// GAME/TECHNIQUES.JS — Управление техниками (слоты)
// Только экипированные техники дают бонусы и качаются
// Зависит от: game/state.js, data/core.js (getTechSlots)
// ============================================================

// Силовые бонусы растут быстрее поддержки: процентные пункты шанса,
// скорость обучения и время не должны повторять масштаб боевой мощи.
const TECH_POWER_TIER_MULTIPLIERS = {
    common: 1, uncommon: 1.5, rare: 2, epic: 2.75, legendary: 3.5, divine: 4.5,
};
const TECH_SUPPORT_TIER_MULTIPLIERS = {
    common: 1, uncommon: 1.25, rare: 1.5, epic: 1.8, legendary: 2.1, divine: 2.5,
};
const TECH_POWER_EFFECTS = new Set(["qi", "combatPower", "strength", "spirit", "statXpSpeed"]);
const HIDDEN_TRAINING_LIMIT = 4;

Object.assign(game, {
    // Учитываем долю каждого уровня, полученную именно от практики в Скрытой секте.
    // Перейти в школу за тик до повышения или купить уровень Озарениями недостаточно.
    recordHiddenTraining(techId, fraction) {
        if (this.sect?.id !== "hidden_hermit" || !(fraction > 0)) return;
        const training = this.flags.hiddenTraining ||= {};
        const previous = training[techId] || 0;
        // Повторная тренировка первого уровня после смены школы или вознесения
        // сама по себе не может открыть память второго и третьего перехода.
        const limit = Math.min(HIDDEN_TRAINING_LIMIT - 1, this.techLevels[techId] || 1);
        if (previous < limit) training[techId] = Math.min(limit, previous + fraction);
    },

    getHiddenTrainingRecord(techId) {
        const earned = Math.floor((this.flags.hiddenTraining?.[techId] || 0) + 1e-9);
        const previous = this.prestige.hiddenTechMemory?.[techId] || 1;
        return Math.min(HIDDEN_TRAINING_LIMIT, Math.max(previous, earned + 1));
    },

    commitHiddenTraining() {
        for (const id of Object.keys(this.flags.hiddenTraining || {})) {
            const level = this.getHiddenTrainingRecord(id);
            if (level > 1) (this.prestige.hiddenTechMemory ||= {})[id] = level;
        }
    },

    getHiddenTrainingTarget(techId) {
        if (this.flags.hiddenMemorySpent?.[techId]) return 0;
        const target = Math.min(HIDDEN_TRAINING_LIMIT, this.prestige.hiddenTechMemory?.[techId] || 0);
        return (this.techLevels[techId] || 1) < target ? target : 0;
    },

    getTechniqueMemoryMultiplier(techId) {
        const hidden = this.getHiddenTrainingTarget(techId) ? 2 : 1;
        return Math.max(hidden, this.getLegacyTrainingMultiplier?.(techId) || 1);
    },

    finishTechniqueMemory(techId) {
        if (this.prestige.hiddenTechMemory?.[techId] || this.bodyLegacy?.trainingId === techId) {
            (this.flags.hiddenMemorySpent ||= {})[techId] = true;
        }
    },

    trainEquippedTechnique(tech, tickFraction) {
        const id = tech.id;
        let level = this.techLevels[id] || 1;
        if (level >= tech.maxLevel) return;
        let gain = this.techXpPerTick(id) * tickFraction;
        let xp = this.techXP[id] || 0;
        while (gain > 0 && level < tech.maxLevel) {
            const needed = this.techXpNeeded(id);
            if (xp + gain < needed) {
                this.recordHiddenTraining(id, gain / needed);
                xp += gain;
                break;
            }
            this.recordHiddenTraining(id, Math.max(0, needed - xp) / needed);
            const multiplier = this.getTechniqueMemoryMultiplier(id);
            gain = xp + gain - needed;
            xp = 0;
            this.techLevels[id] = ++level;
            // Сверх порога оставшаяся часть тика снова идёт с обычной скоростью.
            if (multiplier > 1) gain *= this.getTechniqueMemoryMultiplier(id) / multiplier;
            if (level >= tech.maxLevel) {
                xp = gain;
                addLog(`Техника "${tech.name}" достигла максимума! Вознесение доступно.`, "breakthrough");
            }
            if (tech.effects.timeSpeed) this.refreshTimers();
        }
        this.techXP[id] = xp;
    },

    getTechniqueTierMultiplier(tier, effectKey) {
        const curve = TECH_POWER_EFFECTS.has(effectKey)
            ? TECH_POWER_TIER_MULTIPLIERS : TECH_SUPPORT_TIER_MULTIPLIERS;
        return curve[tier] || 1;
    },

    // Общий расчёт для игрового эффекта и карточки техники.
    getTechniqueEffectBonus(techOrId, effectKey, level = null) {
        const tech = typeof techOrId === "string" ? TECHNIQUES.find(t => t.id === techOrId) : techOrId;
        if (!tech || !tech.effects[effectKey]) return 0;
        const effectiveLevel = level ?? this.techLevels[tech.id] ?? 1;
        let bonus = tech.effects[effectKey] * effectiveLevel * this.getTechniqueTierMultiplier(tech.tier, effectKey);
        if (tech.element && this.spiritualRoot?.elements?.includes(tech.element)) bonus *= 1.25;
        return bonus;
    },
    hasTechnique(techId) {
        return this.techniques.includes(techId);
    },

    getRewardTechniquePool(tiers = null) {
        // Эксклюзивные техники выдаёт их собственный источник, а не случайный свиток.
        return TECHNIQUES.filter(tech =>
            !this.hasTechnique(tech.id)
            && !["sect", "body", "adventure"].includes(tech.source)
            && (!tiers || tiers.includes(tech.tier))
            && this.realmIndex >= (tech.requirement?.realm ?? 0)
        );
    },

    isTechEquipped(techId) {
        return this.equippedTechniques.includes(techId);
    },

    getMaxTechSlots() {
        const base = getTechSlots(this.realmIndex);
        const karmaSlots = this.prestige.karmaUpgrades.techSlots || 0;
        const freeLevel = this.getActiveBodyPerks().freeUpgradeLevel || 0;
        const eraBonus = this.getEraTechSlotBonus();
        return base + karmaSlots + freeLevel + eraBonus;
    },

    equipTechnique(techId) {
        if (this.gameOver || this.pendingRebirth) return false;
        if (!this.hasTechnique(techId)) return false;
        if (this.isTechEquipped(techId)) return false;
        if (this.equippedTechniques.length >= this.getMaxTechSlots()) return false;
        this.equippedTechniques.push(techId);
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (tech && tech.effects.timeSpeed) this.refreshTimers();
        return true;
    },

    unequipTechnique(techId) {
        if (this.gameOver || this.pendingRebirth) return false;
        const idx = this.equippedTechniques.indexOf(techId);
        if (idx === -1) return false;
        this.equippedTechniques.splice(idx, 1);
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (tech && tech.effects.timeSpeed) this.refreshTimers();
        return true;
    },

    learnTechnique(techId) {
        if (this.hasTechnique(techId)) return false;
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return false;
        this.techniques.push(techId);
        this.techLevels[techId] = 1;
        if (this.bodyLegacy?.familiarId === techId) {
            this.techLevels[techId] = Math.min(2, tech.maxLevel);
            delete this.bodyLegacy.familiarId;
        }
        this.techXP[techId] = 0;
        // Авто-экипировка если есть свободный слот
        if (this.equippedTechniques.length < this.getMaxTechSlots()) {
            this.equippedTechniques.push(techId);
        }
        if (tech.effects.timeSpeed && this.isTechEquipped(techId)) this.refreshTimers();
        return true;
    },

    getTechBonus(effectKey, preview = null) {
        // Собираем бонусы от каждой техники, сортируем по убыванию
        const bonuses = [];
        for (const techId of this.equippedTechniques) {
            if (preview?.excludeIds?.includes(techId)) continue;
            const tech = TECHNIQUES.find(t => t.id === techId);
            if (!tech || !tech.effects[effectKey]) continue;
            const projected = preview?.id === techId;
            bonuses.push(this.getTechniqueEffectBonus(projected ? { ...tech, tier:preview.tier } : tech,
                effectKey, projected ? preview.level : null));
        }
        // Diminishing returns: 1-я техника 100%, 2-я 60%, 3-я 40%, 4-я 25%, 5-я+ 15%
        const TECH_STACK_WEIGHTS = [1.0, 0.6, 0.4, 0.25, 0.15];
        bonuses.sort((a, b) => b - a); // сильнейшая первая
        let total = 0;
        for (let i = 0; i < bonuses.length; i++) {
            const w = i < TECH_STACK_WEIGHTS.length ? TECH_STACK_WEIGHTS[i] : 0.15;
            total += bonuses[i] * w;
        }
        return total;
    },
});
