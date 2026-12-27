// Личный журнал переживает смену тела. Дата относится к событию, а не к чтению.
const PERSONAL_HISTORY_LIMIT = 200;

Object.assign(game, {
    recordPersonalEvent(kind, text) {
        if (typeof kind !== "string" || !/^[a-z][a-zA-Z0-9_-]*$/.test(kind)
            || typeof text !== "string" || !text.trim()) return false;
        const history = this.prestige.personalHistory ??= [];
        const year = this.years;
        const life = this.prestige.totalRebirths + 1;
        text = text.trim().slice(0, 2000);
        if (history.some(entry => entry.year === year && entry.life === life
            && entry.kind === kind && entry.text === text)) return false;
        history.push({ year, life, kind, text });
        if (history.length > PERSONAL_HISTORY_LIMIT) history.splice(0, history.length - PERSONAL_HISTORY_LIMIT);
        return true;
    },

    logPersonal(kind, text, type = "event") {
        this.recordPersonalEvent(kind, text);
        addLog(text, type, { important: true });
    },

    _logLifeUpdate(age) {
        const seen = this.flags.personalAges ??= { ages: [], memories: [] };
        if (seen.ages.includes(age)) return;
        // Раньше в эти шесть дат была готовая фраза, в остальные полувековые
        // даты — один бросок. Сохраняем его даже после исчерпания миниатюр,
        // чтобы смена текстов не сдвигала случайные события и награды.
        const roll = age % 50 === 0 && ![50, 100, 500, 1000, 5000, 10000].includes(age)
            ? Math.random() : 0;
        const { milestones, memories } = CHRONICLE_LIFE;
        if (milestones[age]) {
            seen.ages.push(age);
            return this.logPersonal("age", milestones[age], "year");
        }
        const available = memories.filter(m => !seen.memories.includes(m.id));
        const general = available.filter(m => !m.when);
        const memory = available.find(m => m.when?.(this)) || general[Math.floor(roll * general.length)];
        if (!memory) return;
        const phrase = typeof memory.text === "function" ? memory.text(this) : memory.text;
        const text = `${phrase} [${age} лет, ${REALMS[this.realmIndex].name}]`;
        seen.memories.push(memory.id);
        seen.ages.push(age);
        this.recordPersonalEvent("memory", text);
        addLog(phrase, "year", { important: false });
    },
});
