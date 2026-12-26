// Разовая помощь во дворе секты. Письмо приходит после первого поручения.

Object.assign(game, {
    _getDiscipleEventLearners() {
        if (!this.sect || !this.getDiscipleCapacity() || this.gameOver || this.pendingRebirth || this.disciplesState?.sectId !== this.sect.id) return [];
        return this.disciplesState.roster.filter(d => this._isDiscipleAlive(d) && d.level < DISCIPLE_CONFIG.maxLevel);
    },

    _grantDiscipleEventXP(discipleId, amount) {
        if (!Number.isSafeInteger(amount) || amount <= 0) return false;
        const disciple = this._getDiscipleEventLearners().find(d => d.id === discipleId);
        if (!disciple) return false;
        return this._addDiscipleLearningXp(disciple, amount);
    },

    canTriggerDiscipleHelpEvent() {
        return !this.expedition && !this.flags.discipleHelpEventSeen && this._getDiscipleEventLearners().length > 0;
    },

    triggerDiscipleHelpEvent(discipleId = null) {
        if (!this.canTriggerDiscipleHelpEvent()) return false;
        const learners = this._getDiscipleEventLearners();
        const disciple = discipleId ? learners.find(d => d.id === discipleId) : learners[Math.floor(Math.random() * learners.length)];
        if (!disciple || !this._grantDiscipleEventXP(disciple.id, 5)) return false;
        this.flags.discipleHelpEventSeen = true;
        this.flags.discipleHelpTargetId = disciple.id;
        saveGame();
        if (typeof renderDisciples === "function") renderDisciples();
        const reply = this.flags.discipleLetterAuthorId === disciple.id
            ? "«Помните моё письмо про шаги? А теперь слышу и ваше дыхание». К концу работы вы поднимаете связки без единой команды."
            : "«Ещё раз?» На этот раз канат даже не скрипнул.";
        return `${disciple.name} берётся за другой конец. ${reply} +5 опыта.`;
    },

});
