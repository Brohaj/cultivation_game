// Кармические разрешения: наследие, пересмотр формации и расписание практики.
Object.assign(game, {
    getStartingRealmForBody(bodyId) {
        const body = REBIRTH_BODIES.find(b => b.id === bodyId);
        const asc = BODY_ASCENSIONS[bodyId]?.[this.getBodyAscensionLevel(bodyId) - 1];
        const path = [0, 1, 2, 3][this.prestige.karmaUpgrades.pathMemory || 0] || 0;
        return Math.max(body?.startRealm || 0, asc?.perkUpgrade?.startRealm || 0, path);
    },
    hasWorldRootPage() {
        return this.prestige.permanentMilestones.includes('completed_adventure_ascend2_spirit_forest');
    },
    getInheritedTechniqueOptions(bodyId = this.pendingRebirth?.bodyId || 'peasant') {
        const gifted = REBIRTH_BODIES.find(b => b.id === bodyId)?.startTechniques || [];
        // Свиток даёт обычный выбор на одно перерождение. Пройденное приключение
        // оставляет страницу навсегда, даже если в этой жизни техника не изучена.
        const ids = new Set(this.techniques);
        if (this.hasWorldRootPage()) ids.add('wood_rejuvenation');
        return Array.from(ids, id => TECHNIQUES.find(t => t.id === id)).filter(tech =>
            tech && !['sect', 'body', 'adventure'].includes(tech.source)
            && !gifted.includes(tech.id)
        ).map(tech => ({id: tech.id, name: TECHNIQUES_ORIGINAL_NAMES[tech.id] || tech.name,
            tier: this.getBookTier(tech.id), required: tech.requirement?.realm || 0}));
    },
    getBookTier(id) {
        const tier = TECHNIQUES_ORIGINAL_TIERS[id];
        // Повышенное качество при рождении само по себе права на новый бонус не даёт.
        if (this.prestige.karmaUpgrades.pastLifeBook >= 2 && this.hasTechnique(id)
            && this.flags.ascendedTechniques?.[id] === true) {
            return TECH_ASCEND_TABLE.find(row => row.from === tier)?.to || tier;
        }
        return tier;
    },
    getSelectedInheritance(bodyId) {
        // Техника, которую дарит новое тело, не занимает страницу Книги.
        const id = this.pendingRebirth?.pastLifeTechniqueId;
        if (!id || id === 'basic_breathing' || !(this.prestige.karmaUpgrades.pastLifeBook >= 1)) return 'basic_breathing';
        return this.getInheritedTechniqueOptions(bodyId).some(t => t.id === id) ? id : 'basic_breathing';
    },
    chooseInheritedTechnique(techId, bodyId) {
        if (!this.pendingRebirth || !(this.prestige.karmaUpgrades.pastLifeBook >= 1)) return false;
        if (techId !== 'basic_breathing' && !this.getInheritedTechniqueOptions(bodyId).some(t => t.id === techId)) return false;
        this.pendingRebirth.pastLifeTechniqueId = techId;
        saveGame();
        return true;
    },
    prepareBookPage(bodyId) {
        const id = this.pendingRebirth?.pastLifeTechniqueId;
        if (!id || !(this.prestige.karmaUpgrades.pastLifeBook >= 1) || id !== this.getSelectedInheritance(bodyId)) return null;
        return {id, improved: this.getBookTier(id) !== TECHNIQUES_ORIGINAL_TIERS[id]};
    },
    applyBookPage(page) {
        if (!page) return;
        this.flags.bookPage = page;
        const tech = TECHNIQUES.find(t => t.id === page.id);
        if (this.realmIndex >= (tech.requirement?.realm || 0)) this.startingTechniqueId = page.id;
    },
    openBookPage() {
        const page = this.flags.bookPage;
        if (!page || this.pendingRebirth || this.gameOver || this.flags.abyssDemonChoice === 'pending') return false;
        const tech = TECHNIQUES.find(t => t.id === page.id);
        if (!tech || this.realmIndex < (tech.requirement?.realm || 0)) return false;

        const breath = 'basic_breathing';
        if (page.id !== breath && this.hasTechnique(breath)) {
            if (this.isTechEquipped(breath)) this.unequipTechnique(breath);
            this.finishTechniqueMemory(breath);
            this.techniques.splice(this.techniques.indexOf(breath), 1);
            delete this.techLevels[breath];
            delete this.techXP[breath];
            if (this._pendingInsightXP) delete this._pendingInsightXP[breath];
            if (this.flags.ascendedTechniques) delete this.flags.ascendedTechniques[breath];
            Object.assign(TECHNIQUES.find(t => t.id === breath), {
                tier: TECHNIQUES_ORIGINAL_TIERS[breath], name: TECHNIQUES_ORIGINAL_NAMES[breath],
                description: TECHNIQUES_ORIGINAL_DESCRIPTIONS[breath]
            });
        }

        // Уже выученный свиток сохраняет уровень, опыт и лучшее качество.
        if (!this.hasTechnique(page.id)) this.learnTechnique(page.id);
        if (page.improved) {
            const tier = TECH_ASCEND_TABLE.find(row => row.from === TECHNIQUES_ORIGINAL_TIERS[page.id])?.to;
            if (TIER_ORDER[tier] > TIER_ORDER[tech.tier]) this._restoreAscendedTiers({[page.id]: tier});
        }
        this.startingTechniqueId = page.id;
        delete this.flags.bookPage;
        return true;
    },
    learnStartingTechnique() {
        if (!this.openBookPage() && !this.hasTechnique(this.startingTechniqueId)) {
            this.startingTechniqueId = 'basic_breathing';
            this.learnTechnique(this.startingTechniqueId);
        }
        return TECHNIQUES.find(t => t.id === this.startingTechniqueId);
    },
    canReplaceFormation(oldId, newId) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === 'pending'
            || !(this.prestige.karmaUpgrades.formationRespec >= 1)
            || this.flags.formationRespecUsed || oldId === newId || !this.isFormationSelected(oldId)
            || this.isFormationSelected(newId)) return false;
        const formation = CULT_FORMATIONS.find(f => f.id === newId);
        return !!formation && (!formation.sect || this.prestige.unlockedFormations.includes(newId));
    },
    replaceFormation(oldId, newId) {
        if (!this.canReplaceFormation(oldId, newId)) return false;
        const formation = CULT_FORMATIONS.find(f => f.id === newId);
        const credit = this.getFormationRespecAllowance(oldId);
        if (credit) this.flags.formationCredit = { id: newId, remaining: credit };
        if (this.flags.formationSpent) delete this.flags.formationSpent[oldId];
        this.flags.formationRespecUsed = true;
        this.selectedFormations[this.selectedFormations.indexOf(oldId)] = newId;
        delete this.formations[oldId];
        this.formations[newId] = Math.min(this.getActiveBodyPerks().formationBonus || 0, formation.maxLevel);
        saveGame();
        const hint = credit ? ` На её улучшение зачтено ${credit} ${_plural(credit, "камень", "камня", "камней")}.` : '';
        addLog(`После пересмотра пути активирована формация «${formation.name}».${hint}`, 'system');
        updateUI();
        return true;
    },
    setPracticePlan(stat, target) {
        if (this.gameOver || this.pendingRebirth || !(this.prestige.karmaUpgrades.practiceSchedule >= 1)
            || !['strength', 'spirit', 'luck'].includes(stat) || !Number.isSafeInteger(target)
            || target < 1 || target > 10000) return false;
        this.practicePlan = {enabled: true, stat, target};
        if (this.expedition) this.expedition.autoPractice = false;
        this.tickPracticePlan();
        saveGame();
        updateUI();
        return true;
    },
    stopPracticePlan() {
        if (!this.practicePlan?.enabled) return false;
        this.practicePlan.enabled = false;
        saveGame();
        updateUI();
        return true;
    },
    getSectPracticeActivity() {
        const path = SECTS.find(s => s.id === this.sect?.id)?.daoActivity;
        // Если школа принимает несколько занятий, первое — основное.
        return (Array.isArray(path) ? path[0] : path) || 'body';
    },
    getPracticePlanActivity() {
        const plan = this.practicePlan;
        if (!plan?.enabled || !(this.prestige.karmaUpgrades.practiceSchedule >= 1)) return null;
        if (!this.expedition && this.realmIndex < REALMS.length - 1 && this.qi < this.qiNeeded()) return 'meditation';
        const neededDao = this.getRequiredDaoLevel();
        if (neededDao > 0 && this.sect && this.daoLevel < neededDao) {
            return this.getSectPracticeActivity();
        }
        const activity = {strength: 'body', spirit: 'dao', luck: 'fate'}[plan.stat];
        if (this[plan.stat] < plan.target || this.expedition || this.realmIndex >= REALMS.length - 1) return activity;
        return 'meditation';
    },
    tickPracticePlan() {
        if (this.gameOver || this.pendingRebirth) return;
        const activity = this.getPracticePlanActivity();
        if (activity && activity !== this.currentActivity) {
            this.currentActivity = activity;
            updateUI();
        }
    },
});
