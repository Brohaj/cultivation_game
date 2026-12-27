// Источники действующих прибавок. Текущие итоги уже видны рядом со шкалами.
function practiceTipRows(id, source) {
    const rows = [];
    const sect = SECTS.find(s => s.id === game.sect?.id);
    const number = n => n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
    const percent = bonus => (bonus < 0 ? "−" : "+") + formatUiPercent(Math.abs(bonus) * 100, 2);
    const row = (label, value, topic, tone = "base", children) => ({
        label, value, topic, tone, ...(children?.length ? { children } : {})
    });
    const bonus = (label, amount, topic, children) => {
        if (amount) rows.push(row(label, percent(amount), topic, amount > 0 ? "good" : "bad", children));
    };
    const equipment = (key, prefix = "") => {
        for (const [kind, label, amount, topic] of [
            ["technique", "Техники", game.getTechBonus(key), "techniques/stack"],
            ["artifact", "Артефакты", game.getArtifactBonus(key) * .01, "artifacts/wear"],
            ["formation", "Формации", game.getFormationBonus(key), "formations/schools"]
        ]) {
            if (amount) bonus(prefix + label, amount, topic, modifierSources(kind, key, topic));
        }
    };
    const upgrade = (name, purchased, step) => {
        const free = game.getActiveBodyPerks().freeUpgradeLevel || 0;
        const children = [];
        if (purchased && free) {
            children.push(row("Карма", percent(purchased * step), "karma/gifts", "good"));
            children.push(row("Архат", percent(free * step), "origins/stars", "good"));
        }
        bonus(name, (purchased + free) * step, !purchased && free ? "origins/stars" : "karma/gifts", children);
    };

    if (id === "tip-qi-rate") {
        if (game.currentActivity !== "meditation") return [];
        if (game.expedition) return [row("В походе", "Медитация прервана", "expeditions/travel", "bad")];
        if (game._paused) rows.push(row("Ход времени", "Пауза", "saves/pause"));
        else if (game.qi >= game.qiNeeded()) rows.push(row("Меридианы", "Ци полна", "breakthrough/requirements"));
        rows.push(row(REALMS[game.realmIndex].name, (5 + game.realmIndex * 3) + " ци/с", "cultivation/numbers"));
        for (const [key, name, mult] of [
            ["spirit", "Дух", game.getSpiritMultiplier()],
            ["strength", "Сила", game.getStrengthMultiplier()]
        ]) {
            const factors = [row("Герой", number(game[key]), "attributes/" + key)];
            factors.push(...modifierSources("artifact", key, "artifacts/wear"),
                ...modifierSources("technique", key, "techniques/stack"));
            bonus(name, mult - 1, "attributes/meditation", factors.length > 1 ? factors : null);
        }
        const era = game.getCurrentEra();
        if (game.spiritualRoot) bonus(game.spiritualRoot.name, game.spiritualRoot.qiMultiplier - 1, "roots/root-" + game.spiritualRoot.id);
        bonus(era.name, era.qiMultiplier - 1, "eras/calendar");
        bonus("Поглощение демона", game.getDevourBonus(), "demon/pact");
        if (game.isSoulTainted()) rows.push(row("Осквернение души", "×0,7", "demon/soul", "bad"));
        if (game.worldEvent) bonus(game.worldEvent.name, (game.worldEvent.modifiers.qiMultiplier || 1) - 1, "eras");
        const flow = game.getQiUpgradeMultiplier() - 1;
        if (flow) bonus(KARMA_QI_UPGRADE.name, flow, "karma/practice");
        else if (game.flags.karmaChoices?.flow === "dao" && game.getKarmaPracticeLevel("enlightenment"))
            rows.push(row(KARMA_QI_UPGRADE.name, "Нужно Дао " + game.getRequiredDaoLevel(), "karma/practice", "bad"));
        equipment("qi");
        if (sect) bonus(sect.name, game.getSectBonus("qi"), "sects/" + sect.id);
        bonus("Накопленная карма", game.getKarmaQiMultiplier() - 1, "karma/total");
        const resonance = game.getElementalMultiplier() - 1;
        if (resonance) {
            const matches = TECHNIQUES.filter(t => game.equippedTechniques.includes(t.id)
                && t.element && game.spiritualRoot.elements.includes(t.element));
            bonus("Резонанс стихий", resonance, "roots/resonance",
                matches.map(t => row(t.name, "+12%", "techniques/skill-" + t.id, "good")));
        }
        bonus("Записи Юнь", game.getAdventureMeditationMultiplier() - 1, "adventures/waiting");
        if (game.isBreathingBoostActive()) bonus("Дыхание до первой попытки", .25, "techniques/skill-basic_breathing");
    }

    if (id === "tip-tech-speed" || id === "tech-speed-tip") {
        bonus("Дух", game.spirit * .02, "attributes/spirit");
        equipment("techXpSpeed");
        if (sect) bonus(sect.name, game.getSectBonus("techXpSpeed"), "sects/" + sect.id);
        upgrade("Врождённый Талант", game.prestige.karmaUpgrades.talent || 0, .10);
        if (id === "tip-tech-speed") return rows;
        const techId = source?.closest(".tech-card")?.id.slice("tech-card-".length);
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return [];
        if (tech.element && game.spiritualRoot?.elements?.includes(tech.element)) {
            bonus("Сродство стихий", .5, "roots/resonance");
        }
        // Ускорения памяти не складываются, действует более дальний предел.
        const hidden = game.getHiddenTrainingTarget(techId);
        const legacy = game.getLegacyTrainingMultiplier(techId) > 1 ? game.bodyLegacy.trainingTarget : 0;
        if (hidden || legacy) {
            const label = hidden && legacy ? "Память школы и Ученика" : hidden ? "Память Скрытой секты" : "Наследие Ученика";
            rows.push(row(label, `×${game.getTechniqueMemoryMultiplier(techId)} до ур. ${Math.max(hidden, legacy)}`,
                legacy > hidden ? "legacy/gift" : "sects/hidden_hermit", "good"));
        }
    }

    if (id === "tip-dao-speed" || id === "tip-dao-bar") {
        if (!sect) return id === "tip-dao-bar" ? [row("Секта", "Не выбрана", "sects/schools", "bad")] : [];
        if (id === "tip-dao-bar") {
            const rank = DAO_RANK_NAMES[sect.daoPath]?.[game.daoLevel - 1];
            const lore = DAO_LEVEL_DESCRIPTIONS[sect.daoPath]?.[game.daoLevel - 1];
            rows.push(row(sect.daoDisplayName, rank || `Ур. ${game.daoLevel}`, "sects/" + sect.id));
            if (lore) rows.push(row(lore, "", "sects/" + sect.id));
            const room = game.getDaoProgressRoom();
            rows.push(row("Предел Дао", `Ур. ${game.getDaoLevelCap()}`, "dao/limit", room > 0 ? "base" : "bad"));
            if (room <= 0) return rows;
            const training = sect.id === "hidden_hermit" ? "Любая тренировка" : _v2SectTrainingText(sect).replace(/\.$/, "");
            rows.push(row(training, "+3 опыта/год", "dao/growth"));
            equipment("techXpSpeed", "Практика · ");
            const limit = game.getDaoMemoryLimit();
            const hidden = game.getHiddenDaoLimit();
            if (game.daoLevel < hidden) rows.push(row("Путь Свободы", `×3 до ур. ${hidden}`, "sects/hidden_hermit", "good"));
            else if (game.daoLevel < limit) rows.push(row(limit > game.getBaseDaoMemoryLimit() ? "След прежнего Дао" : "Память Дао", `+50% до ур. ${limit}`, "dao/memory", "good"));
            if (game.isStoneMeditationActive()) bonus("Практика · Каменный Будда", .5, "techniques/skill-stone_meditation");
            if (sect.id === "moon_lake") {
                const min = Math.min(room, DISASSEMBLE_DAO.common);
                const max = Math.min(room, DISASSEMBLE_DAO.divine);
                const gain = min === max ? number(min) : number(min) + "–" + number(max);
                rows.push(row("Разбор артефактов", "+" + gain + " опыта", "artifacts/salvage", "good"));
            }
        }
        // В отличие от ускорения практики эти прибавки действуют и на задания.
        equipment("daoSpeed");
        if (game.flags.abyssDemonChoice === "accepted") rows.push(row("Сделка с демоном", "×0,85", "demon/pact", "bad"));
        if (game.getSpringLevel() >= 3) bonus("Вечная Весна · Вода", .30, "origins/spring");
        const achievements = [];
        let total = 0;
        for (const mid of game.milestones) {
            const m = MILESTONES.find(item => item.id === mid);
            if (m?.tier === "jade" || m?.tier === "secret") {
                const amount = m.tier === "jade" ? .02 : .05;
                total += amount;
                achievements.push(row(m.name, percent(amount), "dao/growth", "good"));
            }
        }
        bonus("Достижения", total, "dao/growth", achievements);
    }

    if (id === "tip-stones") {
        const income = (label, amount, topic) => {
            if (amount > 0) rows.push(row(label, "+" + amount.toLocaleString("ru-RU") + "/год", topic, "good"));
        };
        income(REALMS[game.realmIndex].name, Math.floor(1.3 ** game.realmIndex), "resources/realm-" + game.realmIndex);
        if (sect) income("Стипендия секты", DISCIPLE_CONFIG.stipends[game.getSectRankIndex()], "resources/stipend");
        if (game.currentActivity === "meditation") income("Медитация", 1, "resources/meditation");
        if (game.currentActivity === "dao") income("Развитие духа", 1, "resources/spirit");
        const art = game.getArtifactBonus("stoneIncome");
        if (art > 0) bonus("Артефакты", art * .01, "resources/artifacts", modifierSources("artifact", "stoneIncome", "resources/artifacts"));
        bonus("Сын Торговца", (game.getActiveBodyPerks().stoneIncomeMult || 1) - 1, "origins/body-" + game.prestige.lastBody);
        income("Золотая Эра", game.getEraStoneIncomeBonus(), "resources/golden");
        if (game.worldEvent) bonus(game.worldEvent.name, (game.worldEvent.modifiers.stoneIncome || 1) - 1, "eras/events");
        const share = game.getStoneIncomeMult("year", game.realmIndex, game.stones);
        if (share < 1) {
            const pct = (share * 100).toLocaleString("ru-RU", { maximumFractionDigits: 3 });
            rows.push(row("Большой запас камней", pct + "% дохода", "resources/reserve", "bad"));
        }
        income("Личный доход", game._calcStoneIncome(), "resources/income");
        // Не вызываем getDiscipleView — он может создать кандидатов при наведении.
        const state = game.disciplesState;
        if (sect && state?.sectId === sect.id && !game.gameOver && !game.pendingRebirth) {
            const rate = state.roster.reduce((sum, d) => sum + game.getDiscipleHouseholdRate(d), 0);
            income("Ученики", Math.min(game.getDiscipleHouseholdCap(), rate), "resources/household");
        }
    }
    return rows;
}
