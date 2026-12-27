// Скрытая Секта. Рекорды Дао доступны сразу, а Зеркало вспоминает
// продвинутые техники только после следующего рождения.
const MIRROR_PATHS = {
    jade_purity:   { effect: "qi",             amount: .10 },
    crimson_flame: { effect: "combatPower",    amount: .15 },
    moon_lake:     { effect: "pillEffect",     amount: .15 },
    abyss_cult:    { effect: "demonReduction", amount: .05 },
};
const MIRROR_TECHNIQUE = "dao_heart_mirror";
const HIDDEN_MASTERY_LIMIT = 5;

Object.assign(game, {
    getHiddenDaoLimit(sectId = this.sect?.id) {
        if (sectId !== "hidden_hermit") return 0;
        const best = this.prestige.daoLevels || {};
        return Math.max(best.jade_purity || 0, best.crimson_flame || 0,
            best.moon_lake || 0, best.abyss_cult || 0);
    },

    getDaoPracticeMemory(level = this.daoLevel) {
        if (level < this.getHiddenDaoLimit()) return 3;
        return level < this.getDaoMemoryLimit() ? 1.5 : 1;
    },

    getHiddenPathBonus(id) {
        const best = this.prestige.daoLevels?.[id] || 0;
        return MIRROR_PATHS[id].amount * (best >= 20 ? 2 : best >= 12 ? 1 : 0);
    },

    getHiddenSectBonus(key) {
        switch (key) {
            case "qi": return this.getHiddenPathBonus("jade_purity")
                + (this.getHiddenRecovery() ? this.getHiddenMastery() * .1 : 0);
            case "combatPower": return this.getHiddenPathBonus("crimson_flame");
            case "pillEffect": return this.getHiddenPathBonus("moon_lake");
            case "demonReduction": return this.getHiddenPathBonus("abyss_cult");
            default: return 0;
        }
    },

    recordMirrorLesson(id) {
        if (!Object.hasOwn(MIRROR_PATHS, id)) return;
        const lessons = this.flags.mirrorLessons ||= [];
        if (!lessons.includes(id)) lessons.push(id);
    },

    commitMirrorLessons() {
        if (!this.flags.mirrorLessons?.length) return;
        this.prestige.mirrorLessons = [...new Set([...(this.prestige.mirrorLessons || []), ...this.flags.mirrorLessons])];
    },

    getMirrorChoices() {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending"
            || this.sect?.id !== "hidden_hermit" || this.flags.mirrorChoice || !this.hasTechnique(MIRROR_TECHNIQUE)) return [];
        return Object.keys(MIRROR_PATHS).filter(id => this.prestige.mirrorLessons?.includes(id));
    },

    chooseMirror(id) {
        if (!this.getMirrorChoices().includes(id)) return false;
        this.flags.mirrorChoice = id;
        const name = this.getMirrorTechnique().name;
        this.logPersonal("sect", `Вы ещё не подняли рук, а отражение уже выполняет «${name}». В Скрытой Секте активное Зеркало Сердца Дао даёт этот приём вместо ускорения обучения. Выбор сделан до конца жизни.`, "reward");
        saveGame();
        updateUI();
        return true;
    },

    // У выбранного отражения одно место в наборе — само Зеркало.
    // Снятие техники и уход из школы отключают его, сохраняя выбор.
    getMirrorSect() {
        return this.sect?.id === "hidden_hermit" && this.flags.mirrorChoice && this.isTechEquipped(MIRROR_TECHNIQUE)
            ? this.flags.mirrorChoice : null;
    },

    getMirrorTechnique(id = this.flags.mirrorChoice) {
        if (!id || !Object.hasOwn(MIRROR_PATHS, id)) return null;
        return SECT_TECHNIQUES[SECTS.find(s => s.id === id).advancedTechnique];
    },

    // Вознесение возвращает уровень к первому. Мастерство в этой жизни
    // остаётся у изученной техники, а бонусы действуют только в активном наборе.
    isMasteredTechnique(tech) {
        return this.techLevels[tech.id] >= tech.maxLevel || this.flags.ascendedTechniques?.[tech.id] === true;
    },

    getHiddenMastery() {
        if (this.sect?.id !== "hidden_hermit") return 0;
        let count = 0;
        for (const id of this.equippedTechniques) {
            const tech = TECHNIQUES.find(t => t.id === id);
            if (tech && this.isMasteredTechnique(tech) && ++count === HIDDEN_MASTERY_LIMIT) break;
        }
        return count;
    },

    getHiddenRecovery() {
        const target = this.flags.hiddenRecovery;
        if (!target || this.sect?.id !== "hidden_hermit") return null;
        return this.realmIndex < target.realm || (this.realmIndex === target.realm && this.subLevel < target.sub)
            ? target : null;
    },

    getHiddenAgeFloor() {
        return this.getHiddenRecovery()?.age || 0;
    },

    getHiddenRealmLoss(lost) {
        return lost > 1 && this.getHiddenMastery() >= 3 ? lost - 1 : lost;
    },

    // Прогноз не расходует защиту. Сначала считаем фактические потери
    // с учётом тела и нижнего порога, затем возвращаем часть характеристик.
    applyHiddenSetback(setback) {
        if (this.sect?.id !== "hidden_hermit") return setback;
        const count = this.getHiddenMastery();
        for (const stat of ["strength", "spirit", "luck"]) {
            setback[stat] += Math.round((this[stat] - setback[stat]) * count / 10);
        }
        if (count >= 4 && this.getSpringLevel() < 4) {
            setback.hiddenDao = true;
            setback.daoLoss = 0;
            // Четыре техники удерживают текущий предел только при новом падении
            // на пути назад. При пяти ждать повторного отката не требуется.
            if (!this.flags.hiddenGuardUsed && (count === HIDDEN_MASTERY_LIMIT || this.getHiddenRecovery())) {
                setback.hiddenGuard = true;
                setback.hiddenGuardMastery = count;
                setback.hiddenAge = this.maxAgeWithoutBreath();
                setback.maxAge = this.maxAge();
            }
        }
        return setback;
    },

    commitHiddenSetback(setback) {
        if (this.sect?.id !== "hidden_hermit") return;
        const target = this.getHiddenRecovery() || { realm: this.realmIndex, sub: this.subLevel };
        if (setback.hiddenDao) {
            this.daoProgress = 0;
            this.logPersonal("demon", "Путь Свободы помог удержать все уровни Дао. Опыт текущего уровня утрачен.", "reward");
        }
        if (setback.hiddenGuard) {
            this.flags.hiddenGuardUsed = true;
            target.age = setback.hiddenAge;
            const reason = setback.hiddenGuardMastery === 4
                ? "При повторном откате четыре освоенные техники" : "Пять освоенных техник";
            this.logPersonal("demon", `${reason} удержат предел жизни в ${target.age} лет до возвращения на ${target.realm}.${target.sub} или ухода из Скрытой Секты. Такая защита даётся раз за жизнь.`, "reward");
        }
        this.flags.hiddenRecovery = target;
    },
});
