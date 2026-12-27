// ============================================================
// GAME/FORMATIONS.JS — Культивационные формации (выбор до 3)
// Сбрасываются при перерождении. Хранятся в game.formations / game.selectedFormations
// Зависит от: game/state.js, data/formations.js
// ============================================================

Object.assign(game, {

    // === ВЫБОР ФОРМАЦИЙ ===

    selectFormation(formationId) {
        const formation = CULT_FORMATIONS.find(f => f.id === formationId);
        if (!formation || this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;

        // Проверка разблокировки через секту
        if (formation.sect && (!this.prestige.unlockedFormations || !this.prestige.unlockedFormations.includes(formationId))) {
            const sect = SECTS.find(s => s.id === formation.sect);
            const condition = sect.formations[0] === formationId
                ? "при вступлении"
                : `с ранга «${getSectRanks(sect.id)[this.getSectFormationRank()].name}»`;
            addLog(`«${sect.name}» выдаёт чертёж «${formation.name}» ${condition}.`, "danger");
            return false;
        }

        if (this.selectedFormations.includes(formationId)) {
            addLog("Эта формация уже выбрана!", "system");
            return false;
        }

        const karmaFormSlots = this.prestige.karmaUpgrades.formationSlot || 0;
        const eraFormSlots = this.getEraFormationSlotBonus();
        const maxSlots = MAX_FORMATION_SLOTS + (this.getActiveBodyPerks().formationSlots || 0) + karmaFormSlots + eraFormSlots;
        if (this.selectedFormations.length >= maxSlots) {
            addLog(`Можно выбрать не более ${maxSlots} формаций!`, "danger");
            return false;
        }

        this.selectedFormations.push(formationId);
        // Применить стартовый бонус уровней от тела
        const perks = this.getActiveBodyPerks();
        const inherited = this.bodyLegacy?.firstFormation;
        if ((perks.formationBonus || inherited) && !this.formations[formationId]) {
            this.formations[formationId] = Math.min(Math.max(perks.formationBonus || 0, inherited ? 1 : 0), formation.maxLevel);
        }
        if (inherited) delete this.bodyLegacy.firstFormation;
        addLog(`Формация "${formation.name}" активирована!`, "reward", { important: true });
        updateUI();
        return true;
    },

    isFormationSelected(formationId) {
        return this.selectedFormations.includes(formationId);
    },

    // === УЛУЧШЕНИЕ ===

    getFormationLevelPriceMult(formationId, nextLevel) {
        return nextLevel >= 17 ? 2 : nextLevel >= 13 ? 1.5 : 1;
    },

    getFormationBaseUpgradeCost(formationId) {
        const formation = CULT_FORMATIONS.find(f => f.id === formationId);
        if (!formation) return Infinity;
        const level = this.formations[formationId] || 0;
        if (level >= formation.maxLevel) return Infinity;
        const base = formation.baseCost + level * formation.costPerLevel;
        const discount = this.getActiveBodyPerks().formationDiscount || 0;
        return Math.ceil(base * this.getFormationLevelPriceMult(formationId, level + 1) * (1 - discount));
    },

    getFormationRespecAllowance(formationId) {
        if (!(this.prestige.karmaUpgrades.formationRespec >= 2) || this.flags.formationRespecUsed) return 0;
        return Math.floor((this.flags.formationSpent?.[formationId] || 0) / 2);
    },

    getFormationRespecCredit(formationId) {
        const credit = this.flags.formationCredit;
        return credit && credit.id === formationId ? credit.remaining : 0;
    },

    getFormationUpgradeQuote(formationId) {
        const price = this.getFormationBaseUpgradeCost(formationId);
        if (!Number.isFinite(price)) return { cost: Infinity, used: 0 };
        const used = Math.min(price, this.getFormationRespecCredit(formationId));
        return { cost: price - used, used };
    },

    getFormationUpgradeCost(formationId) {
        return this.getFormationUpgradeQuote(formationId).cost;
    },

    buyFormation(formationId) {
        const formation = CULT_FORMATIONS.find(f => f.id === formationId);
        if (!formation || this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;

        if (!this.isFormationSelected(formationId)) {
            addLog("Сначала выберите формацию!", "system");
            return false;
        }

        const level = this.formations[formationId] || 0;
        if (level >= formation.maxLevel) {
            addLog(`${formation.name} уже на максимальном уровне!`, "system");
            return false;
        }

        // Кап по текущему уровню Дао (любой путь)
        if (formation.sect) {
            const daoCap = this.daoLevel || 0;
            if (level >= daoCap) {
                addLog(`Для следующего уровня формации нужно Дао ${level + 1}. Ваш уровень Дао — ${daoCap}.`, "danger");
                return false;
            }
        }

        const { cost, used } = this.getFormationUpgradeQuote(formationId);
        if (this.stones < cost) {
            addLog(`Недостаточно камней! Нужно ${cost}.`, "danger");
            return false;
        }

        // Учитываем только уплаченные камни. Бесплатные уровни тела и
        // наследства, скидки и снижение Дао не меняют сумму платежей.
        if (cost) {
            const spent = this.flags.formationSpent ||= {};
            spent[formationId] = (spent[formationId] || 0) + cost;
            this.stones -= cost;
        }
        if (used) {
            this.flags.formationCredit.remaining -= used;
            if (!this.flags.formationCredit.remaining) delete this.flags.formationCredit;
        }
        this.formations[formationId] = level + 1;
        this.checkMilestonesById("first_formation");
        this.checkPowerMilestones();

        // Без лога в хрониках — видно в UI формации
        updateUI();
        return true;
    },


    // === БОНУСЫ ===

    // Оплаченные уровни Круга сохраняются после отката и смены школы.
    // В новом пути Дао их действие возвращается по мере постижения.
    getActiveFormationLevel(formation) {
        const level = Math.min(this.formations[formation.id] || 0, formation.maxLevel);
        return formation.id === "wardCircle" ? Math.min(level, this.daoLevel || 0) : level;
    },

    getFormationEffect(formation, level) {
        const effect = formation.effectAtLevel
            ? formation.effectAtLevel(Math.min(level, formation.maxLevel))
            : level * formation.effectPerLevel;
        return formation.id === "wardCircle" && this.isSoulTainted() ? effect / 2 : effect;
    },

    getFormationBonus(effectKey) {
        let total = 0;
        for (const formation of CULT_FORMATIONS) {
            if (formation.effectKey !== effectKey) continue;
            if (!this.isFormationSelected(formation.id)) continue;
            total += this.getFormationEffect(formation, this.getActiveFormationLevel(formation));
        }
        return total;
    },

    // Форматирование эффекта формации для UI
    _formatFormationEffect(formation, level) {
        const total = this.getFormationEffect(formation, level);
        if (formation.effectKey === "luck") {
            return `+${total} удача`;
        }
        if (formation.effectKey === "expeditionSpeed") {
            return `+${Math.round(total * 100)}% скорость экспедиций`;
        }
        if (formation.effectKey === "demonReduction") {
            return `−${(total * 100).toLocaleString("ru-RU", {maximumFractionDigits: 3})} п. п. риска демона`;
        }
        if (formation.effectKey === "breakthroughBonus") {
            return `+${(total * 100).toLocaleString("ru-RU", {maximumFractionDigits: 1})}% шанс прорыва`;
        }
        return `+${Math.round(total * 100)}%`;
    },
});
