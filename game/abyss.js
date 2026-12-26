// Последствия внутреннего демона одинаковы при обычной встрече и при отказе от сделки.
Object.assign(game, {
    getDemonSetback() {
        const lost = Math.min(this.getDemonRealmLoss(), this.realmIndex);
        const percent = this.getActiveBodyPerks().demonStatPct || 0;
        const flat = Math.min(Math.floor(lost * 1.5) + 1, 6);
        const remaining = value => Math.max(1, percent ? Math.floor(value * (1 - percent)) : value - flat);
        // Новый предел жизни учитывает техники, которые снимутся вместе со слотами.
        const after = Object.create(this);
        after.realmIndex = this.realmIndex - lost;
        after.subLevel = 1;
        after.equippedTechniques = this.equippedTechniques.slice(0, after.getMaxTechSlots());
        return {
            lost, realmIndex: after.realmIndex, slots: after.equippedTechniques.length,
            maxAge: after.maxAge(), daoLoss: Math.min(this.daoLevel, Math.max(0, lost - 1)),
            strength: remaining(this.strength), spirit: remaining(this.spirit), luck: remaining(this.luck)
        };
    },

    _applyDemonSetback() {
        const setback = this.getDemonSetback();
        const oldRealm = REALMS[this.realmIndex].name;
        const newRealm = REALMS[setback.realmIndex].name;
        // Текст демона зависит от пути Дао
        const demonSect = this.sect ? SECTS.find(s => s.id === this.sect.id) : null;
        const demonPath = demonSect ? demonSect.daoPath : null;
        const demonTexts = {
            water: "Зачем бороться? Позволь течению унести тебя. Растворись...",
            sword: "Если всё можно рассечь — зачем что-то оставлять? Режь. Всё.",
            alchemy: "Если всё можно изменить — существует ли вообще «настоящее»?",
            void: "Если тебя нет — кто культивирует? Кто сейчас думает эту мысль?",
            freedom: "Если нет обязательств — зачем продолжать путь? Остановись. Навсегда."
        };
        const demonVoice = demonPath && demonTexts[demonPath] ? demonTexts[demonPath] : "Ваш разум атакован!";
        addLog(`\u2620 ВНУТРЕННИЙ ДЕМОН! ${demonVoice}`, "danger");
        addLog(`Культивация рухнула! ${oldRealm} → ${newRealm} (-${setback.lost} ступеней)`, "danger");
        addLog(`Демон пожрал основание: -${this.strength - setback.strength} сила, -${this.spirit - setback.spirit} дух, -${this.luck - setback.luck} удача`, "danger");
        this.realmIndex = setback.realmIndex;
        this.subLevel = 1;
        this.qi = 0;
        this.strength = setback.strength;
        this.spirit = setback.spirit;
        this.luck = setback.luck;
        if (setback.daoLoss > 0) {
            const oldDao = this.daoLevel;
            this.daoLevel -= setback.daoLoss;
            this.daoProgress = 0;
            addLog(`Постижение Дао пошатнулось: ${oldDao} → ${this.daoLevel} (-${setback.daoLoss})`, "danger");
        }
        addLog("Основание нужно восстанавливать заново...", "danger");
        for (const tid of this.equippedTechniques.slice(setback.slots)) {
            this.unequipTechnique(tid);
            const tech = TECHNIQUES.find(t => t.id === tid);
            addLog(`Техника "${tech ? tech.name : tid}" снята — слоты утрачены.`, "danger");
        }
        const age = this.characterAge();
        if (age >= setback.maxAge) {
            addLog(`Предел жизни рухнул до ${setback.maxAge} лет... Вам уже ${age}. Тело не выдержит.`, "danger");
        } else {
            this.flags.survivedDemon = true;
            if (setback.maxAge - age <= 20) {
                addLog(`⚠ Предел жизни упал до ${setback.maxAge} лет! Осталось всего ${setback.maxAge - age} лет!`, "danger");
            }
        }
    },

    resolveAbyssChoice(decision) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice !== "pending"
            || this.sect?.id !== "abyss_cult" || !["suppressed", "accepted"].includes(decision)) return false;
        this.flags.abyssDemonChoice = decision;
        const resume = this.flags.abyssResume;
        delete this.flags.abyssResume;
        if (decision === "accepted") {
            addLog("Вы приняли внутреннего демона и сохранили ступень. В этой жизни риск встречи снижен вдвое. Демону достанется 40% итоговой кармы.", "event");
        } else {
            this._applyDemonSetback();
        }
        this.checkMilestones();
        if (resume) this.start();
        saveGame();
        syncAbyssChoiceUI();
        updateUI();
        return true;
    },
});
