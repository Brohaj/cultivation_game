// ============================================================
// GAME/TECHNIQUES.JS — Управление техниками (слоты)
// Только экипированные техники дают бонусы и качаются
// Зависит от: game/state.js, data/core.js (BASE_TECH_SLOTS)
// ============================================================

// Силовые бонусы растут быстрее поддержки: процентные пункты шанса,
// скорость обучения и время не должны повторять масштаб боевой мощи.
const TECH_POWER_TIER_MULTIPLIERS = {
    common: 1, uncommon: 1.5, rare: 2, epic: 2.75, legendary: 3.5, divine: 4.5,
};
const TECH_SUPPORT_TIER_MULTIPLIERS = {
    common: 1, uncommon: 1.25, rare: 1.5, epic: 1.8, legendary: 2.1, divine: 2.5,
};
const TECH_POWER_EFFECTS = new Set(["qi", "combatPower", "strength", "spirit"]);
const HIDDEN_TRAINING_LIMIT = 4;
const TECH_STACK_WEIGHTS = [1, 0.6, 0.4, 0.25, 0.15];

Object.assign(game, {
    // Учитываем уже изученные свитки, дар тела и выбор из Книги. Выбор
    // принадлежит жизни, поэтому повторное достижение Ядра его не обновляет.
    getCoreTechniqueOffer() {
        if (this.realmIndex < 3 || !this.spiritualRoot || this.gameOver || this.pendingRebirth
            || this.flags.abyssDemonChoice === "pending") return null;
        const ids = CORE_TECHNIQUES.filter(id => !this.hasTechnique(id));
        if (!ids.length) return null;
        const cost = this.flags.coreTechniqueChoice ? CORE_TECHNIQUE_PRICE : 0;
        return { ids, cost, price: CORE_TECHNIQUE_PRICE, affordable: this.daoEssence >= cost };
    },

    learnCoreTechnique(id) {
        const offer = this.getCoreTechniqueOffer();
        if (!offer?.affordable || !offer.ids.includes(id) || !this.learnTechnique(id)) return false;
        if (offer.cost) this.daoEssence -= offer.cost;
        else this.flags.coreTechniqueChoice = id;
        const { name, coreLesson } = TECHNIQUES.find(t => t.id === id);
        const price = offer.cost ? ` Потрачено ${offer.cost} эссенции Дао.` : "";
        const practice = this.isTechEquipped(id) ? "" : " Чтобы практиковать её, освободите место.";
        addLog(`Изучена техника «${name}».${price} ${coreLesson}${practice}`, "reward", { important: true });
        saveGame();
        updateUI();
        return true;
    },

    isBreathingBoostActive() {
        return this.realmIndex >= 3 && this.realmIndex < REALMS.length - 1
            && !this.flags.attemptedBreakthrough && this.isTechEquipped("basic_breathing");
    },

    isStoneMeditationActive(level = this.daoLevel) {
        return this.realmIndex >= 3 && !!this.sect && level < this.getRequiredDaoLevel()
            && this.qi >= this.qiNeeded() && this.isTechEquipped("stone_meditation");
    },

    getIronBodyCharge() {
        if (this.realmIndex < 3 || !this.flags.ironBodyShare) return 0;
        return Math.min(1, this.flags.ironBodyShare * this.qi / this.qiNeeded());
    },

    // Только ци. Сохранение опыта Дао и защита характеристик используют
    // исходное удержание. Техника должна быть активна и в момент броска.
    getQiRetentionOnFailure(includeSpring = true) {
        const base = this.getQiRetention();
        const charge = this.isTechEquipped("iron_body") ? this.getIronBodyCharge() : 0;
        const retained = Math.min(.95, base + (1 - base) * charge / 3);
        return includeSpring && this.getSpringLevel() >= 2 ? retained + (1 - retained) * .35 : retained;
    },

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
        this.commitMirrorLessons();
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
            if (this.flags.secondBreath && this.getTechniqueEffects(tech).lifespan) this.syncSecondBreath();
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

    // Зеркало остаётся техникой Ветра своего качества. Чужие значения
    // берём из каталога, не регистрируя технику другой школы в этой жизни.
    getTechniqueEffects(tech) {
        return tech.id === MIRROR_TECHNIQUE ? this.getMirrorTechnique()?.effects || tech.effects : tech.effects;
    },

    // Общий расчёт для игрового эффекта и карточки техники.
    getTechniqueEffectBonus(techOrId, effectKey, level = null) {
        const tech = typeof techOrId === "string" ? TECHNIQUES.find(t => t.id === techOrId) : techOrId;
        if (!tech) return 0;
        const source = tech.id === MIRROR_TECHNIQUE ? this.getMirrorTechnique() : null;
        const value = (source || tech).effects[effectKey];
        if (!value) return 0;
        const current = level ?? this.techLevels[tech.id] ?? 1;
        const effectiveLevel = source ? MIRROR_EFFECT * Math.min(source.maxLevel, current) : current;
        let bonus = value * effectiveLevel * this.getTechniqueTierMultiplier(tech.tier, effectKey);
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
        const slots = BASE_TECH_SLOTS + (this.prestige.karmaUpgrades.techSlots || 0);
        return this.isSoulTainted() ? Math.max(1, slots - 1) : slots;
    },

    equipTechnique(techId, slot = this.equippedTechniques.length) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;
        if (!this.hasTechnique(techId)) return false;
        if (this.isTechEquipped(techId)) return false;
        if (this.equippedTechniques.length >= this.getMaxTechSlots()) return false;
        this.equippedTechniques.splice(slot, 0, techId);
        if (this.flags.secondBreath) this.syncSecondBreath();
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (tech && tech.effects.timeSpeed) this.refreshTimers();
        this.checkPowerMilestones();
        return true;
    },

    unequipTechnique(techId) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;
        const idx = this.equippedTechniques.indexOf(techId);
        if (idx === -1) return false;
        this.equippedTechniques.splice(idx, 1);
        // Сгорает только незавершённая практика. Уровень, качество и память
        // уже освоенных уровней сохраняются, как и опыт остальных техник.
        this.techXP[techId] = 0;
        if (this._pendingInsightXP) delete this._pendingInsightXP[techId];
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (tech && tech.effects.timeSpeed) this.refreshTimers();
        return true;
    },

    // Перестановка внутри практики не прерывает обучение. При замене
    // проверяем обе техники до снятия, чтобы отмена не затрагивала опыт.
    moveTechnique(id, toPractice, target = null) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;
        if (!this.hasTechnique(id) || id === target) return false;
        const equipped = this.equippedTechniques;
        const from = equipped.indexOf(id);
        if (!toPractice) return from !== -1 && this.unequipTechnique(id);
        if (!target) return from === -1 && this.equipTechnique(id);
        const to = equipped.indexOf(target);
        if (to < 0 || !this.hasTechnique(target)) return false;
        if (from >= 0) {
            [equipped[from], equipped[to]] = [target, id];
            return true;
        }
        if (equipped.length > this.getMaxTechSlots()) return false;
        return this.unequipTechnique(target) && this.equipTechnique(id, to);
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
            if (this.flags.secondBreath) this.syncSecondBreath();
        }
        if (tech.effects.timeSpeed && this.isTechEquipped(techId)) this.refreshTimers();
        this.checkMilestonesById("first_technique", "three_techniques", "five_techniques", "ten_techniques");
        return true;
    },

    getTechBonus(effectKey, preview = null) {
        // Собираем бонусы от каждой техники, сортируем по убыванию
        const bonuses = [];
        for (const techId of this.equippedTechniques) {
            if (preview?.excludeIds?.includes(techId)) continue;
            const tech = TECHNIQUES.find(t => t.id === techId);
            if (!tech || !this.getTechniqueEffects(tech)[effectKey]) continue;
            const projected = preview?.id === techId;
            bonuses.push(this.getTechniqueEffectBonus(projected ? { ...tech, tier:preview.tier } : tech,
                effectKey, projected ? preview.level : null));
        }
        // Diminishing returns: 1-я техника 100%, 2-я 60%, 3-я 40%, 4-я 25%, 5-я+ 15%
        bonuses.sort((a, b) => b - a); // сильнейшая первая
        let total = 0;
        for (let i = 0; i < bonuses.length; i++) {
            const w = TECH_STACK_WEIGHTS[Math.min(i, TECH_STACK_WEIGHTS.length - 1)];
            total += bonuses[i] * w;
        }
        return total;
    },
});
