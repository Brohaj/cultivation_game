// Строки для подсказок прорыва. Вероятности в расчётах хранятся в долях единицы.
function breakthroughTipRows(id) {
    if (game.realmIndex < 3) return [];

    const row = (label, value, topic, tone = "base", children) => {
        const result = { label, value, topic, tone };
        if (children?.length) result.children = children;
        return result;
    };
    const pct = (fraction, digits = 1) => {
        const percent = Math.abs(fraction) * 100;
        if (percent > 0 && percent < (digits === 2 ? 0.01 : 0.1)) return digits === 2 ? "<0,01%" : "<0,1%";
        return formatUiPercent(percent, digits);
    };
    const signed = (amount, digits) => (amount < 0 ? "−" : "+") + pct(amount, digits);
    const points = amount => (amount < 0 ? "−" : "+") + _percentNumber.format(Math.abs(amount) * 100) + " п. п.";
    const body = game.getActiveBodyPerks();
    const bodyName = REBIRTH_BODIES.find(b => b.id === game.prestige.lastBody)?.name || "Происхождение";
    const stars = game.getBodyAscensionLevel(game.prestige.lastBody);
    const bodyLabel = stars ? `${bodyName} ★${stars}` : bodyName;
    const sect = SECTS.find(s => s.id === game.sect?.id);
    const chance = game.getBreakthroughChance();
    const retention = game.getQiRetention();
    const statLoss = game.realmIndex >= 10 ? 2 : game.realmIndex >= 7 ? 1 : 0;
    const failureLoss = key => game[key] > statLoss ? statLoss : 0;
    const rows = [];
    const sources = {
        technique: ["Техники", "techniques/stack"],
        artifact: ["Артефакты", "artifacts/wear"],
        formation: ["Формации", "formations/schools"]
    };
    function addSource(list, kind, key, amount) {
        if (!amount) return;
        const [label, topic] = sources[kind];
        const techLuck = key === "luck" && kind === "technique";
        const value = key === "luck" && !techLuck
            ? "+" + amount.toLocaleString("ru-RU")
            : signed(amount, techLuck ? 2 : 1);
        list.push(row(techLuck ? "Удача техник" : label, value, topic, "good", modifierSources(kind, key, topic)));
    }

    if (id === "tip-demon") {
        const threshold = game.getDemonThreshold();
        const permanent = game.getBreakthroughChance(false);
        const base = game.getDemonChance();
        const thresholdParts = threshold > 0.65 ? [
            row("Исходный порог", "65%", "demon/threshold"),
            row("Дао · ур. " + game.daoLevel, signed(threshold - 0.65), "demon/threshold", "bad")
        ] : [];
        const parts = [
            row("Порог встречи", pct(threshold), "demon/threshold", "base", thresholdParts),
            row("Шанс без разовых прибавок", pct(permanent), "demon/threshold", "good")
        ];
        if (base && game.bodyLegacy?.combatPower) parts.push(row("Дар Сосуда", "+5 п. п.", "legacy/gift", "bad"));
        if (base === 0.8) parts.push(row("Предел риска", "80%", "demon/threshold"));
        rows.push(row("Базовый риск", pct(base), "demon/threshold", base ? "bad" : "base", parts));
        if (body.demonReduction) rows.push(row(bodyLabel, points(-body.demonReduction), "origins/body-" + game.prestige.lastBody, "good"));
        const hidden = game.getSectBonus("demonReduction");
        if (hidden) rows.push(row("Путь Свободы · опыт Культа", signed(-hidden), "sects/hidden_hermit", "good"));
        addSource(rows, "formation", "demonReduction", -game.getFormationBonus("demonReduction"));
        addSource(rows, "artifact", "demonReduction", -game.getArtifactBonus("demonReduction") * 0.01);
        const accepted = game.flags.abyssDemonChoice === "accepted";
        if (accepted) {
            rows.push(row("Сделка с демоном", "×0,6", "demon/pact", "good",
                [row("Карма за жизнь", "−40%", "demon/pact", "bad"), row("Скорость постижения Дао", "−15%", "demon/pact", "bad")]));
        }
        if (game.isSoulTainted() && game.getFormationBonus("demonReduction"))
            rows.push(row("Скверна · сила Круга", "×0,5 уже учтено", "demon/soul", "bad"));
        // Если нечего вычитать, сразу показываем откуда взялся процент на плашке.
        return rows.length === 1 ? parts : rows;
    }

    if (id === "tip-failure") {
        const spent = game.flags.demonFailsafeUsed;
        const offer = game.canOfferDemonChoice();
        const overall = (1 - chance) * game.getEffectiveDemonChance();
        const qiRetention = game.getQiRetentionOnFailure();
        if (qiRetention) rows.push(row("Удержание ци", pct(qiRetention, 2), "breakthrough/failure", "good",
            heroTipRows("tip-retention")));
        if (game.getSpringLevel() >= 3) rows.push(row("Вечная Весна · опыт Дао", "100%", "origins/body-" + game.prestige.lastBody, "good"));
        else if (qiRetention > retention) rows.push(row("Сохранение опыта Дао", pct(retention, 2), "breakthrough/failure", "good"));
        if (statLoss) {
            for (const [key, name] of [["strength", "Сила"], ["spirit", "Дух"]]) {
                if (failureLoss(key)) rows.push(row(name, "−" + statLoss, "breakthrough/failure", "bad"));
            }
            if (retention) rows.push(row("Защита характеристик", pct(retention, 2), "breakthrough/failure", "good"));
        }
        rows.push(row("Первая встреча", spent ? "Защита исчерпана" : "Защита готова", "demon/fall", spent ? "bad" : "good", [
            row("Вероятность провала", pct(1 - chance), "breakthrough/chance"),
            row("Встреча за всю попытку", pct(overall), "demon/risk", overall ? "bad" : "good")
        ]));
        if (offer) {
            const mirror = game.getMirrorSect() === "abyss_cult";
            const choices = [row("Поглощение · предел жизни", "−25%", "demon/pact", "bad"),
                row("Поглощение · ци", mirror ? "+15%" : "+25%", "demon/pact", "good")];
            if (!mirror) choices.push(row("Принятие · карма за жизнь", "−40%", "demon/pact", "bad"),
                row("Принятие · скорость постижения Дао", "−15%", "demon/pact", "bad"),
                row("Принятие · риск следующих встреч", "×0,6", "demon/pact", "good"));
            if (!mirror && game.getLifePeakRealm() < 10)
                choices.push(row("При смерти или рассеивании до бессмертия", "Скверна", "demon/soul", "bad"));
            rows.push(row("Сделка с демоном", spent ? "При встрече" : "После первой защиты", "demon/pact", "base", choices));
        }
        if (!spent || !overall) return rows;
        if (game.getJadeSeal().ready) {
            rows.push(row("Нефритовая печать", "Сохранит подуровень и уровни Дао", "sects/jade_purity", "good"));
            return rows;
        }
        const battle = game.getFlameBattle();
        if (battle.enabled) rows.push(row("Бой с демоном", pct(battle.chance) + " победы до потерь силы", "sects/crimson_flame", "good"));
        const moon = game.getReadyMoonDefense();
        if (moon === "return") {
            rows.push(row("Лунное Возвращение", "Отразит демона", "alchemy/moon", "good"));
            return rows;
        }
        if (moon === "soul") rows.push(row("Сохранение Души", "Откат на одну ступень, защита на 500 лет", "alchemy/moon", "good"));

        // Обычный откат предшествует демону. Удержание может спасти силу и дух.
        // Обе развилки считаем на проекции героя, не разыгрывая саму попытку.
        const failed = Object.create(game);
        failed.strength -= failureLoss("strength");
        failed.spirit -= failureLoss("spirit");
        const fall = failed.getDemonSetback();
        if (fall.hiddenDao) rows.push(row("Четыре освоенные техники", fall.hiddenGuardMastery === 4
            ? "Сохранят уровни Дао и предел жизни до восстановления" : "Сохранят уровни Дао", "sects/hidden_hermit", "good"));
        if (fall.hiddenGuardMastery === 5) rows.push(row("Пять освоенных техник", "Сохранят предел жизни до восстановления", "sects/hidden_hermit", "good"));
        if (fall.secondBreath) rows.push(row("Второе Дыхание", `Сокровище исчезнет · ${fall.secondBreath.until - game.years} лет на восстановление`, "alchemy/workshop", "good"));
        const spared = retention && statLoss ? game.getDemonSetback() : fall;
        const losses = [
            row("Ци", "−100%", "demon/fall", "bad"),
            row("Ступень после отката", REALMS[fall.realmIndex].name, "demon/fall", "bad")
        ];
        if (fall.daoLoss) losses.push(row("Дао", "−" + fall.daoLoss + " ур.", "demon/fall", "bad"));
        if (fall.hiddenDao) losses.push(row("Опыт текущего уровня Дао", "−100%", "sects/hidden_hermit", "bad"));
        for (const [key, name] of [["strength", "Сила"], ["spirit", "Дух"], ["luck", "Удача"]]) {
            const min = game[key] - spared[key];
            const max = game[key] - fall[key];
            if (max) losses.push(row(name, min === max ? "−" + max : "−" + min + "…−" + max, "demon/fall", "bad"));
        }
        const fatal = game.characterAge() >= fall.maxAge;
        losses.push(row(fatal ? "Гибель от старости" : "Предел жизни", fall.maxAge + " лет", "cultivation/time", "bad"));
        const label = offer ? "Откат при отказе" : battle.enabled ? "При поражении" : "Откат с демоном";
        const change = fall.spring ? `Весна IV · подуровень ${game.subLevel} → ${fall.subLevel}`
            : "−" + fall.lost + (fall.lost === 1 ? " ступень" : " ступени");
        rows.push(row(label, change, "demon/fall", "bad", losses));
        return rows;
    }

    // Воспроизводим порядок из getBreakthroughChance: Нефрит применяется после нижней границы.
    const realmPenalty = Math.min(game.realmIndex - 3, 7) * 10 + Math.max(0, game.realmIndex - 10) * 15;
    const levelPenalty = (game.subLevel - 1) * 2.5;
    const base = (70 - realmPenalty - levelPenalty) / 100;
    const baseParts = [];
    if (realmPenalty || levelPenalty) baseParts.push(row("Исходный шанс", "70%", "breakthrough/chance"));
    if (realmPenalty) baseParts.push(row(REALMS[game.realmIndex].name, signed(-realmPenalty / 100), "breakthrough/chance", "bad"));
    if (levelPenalty) baseParts.push(row(SUB_LEVEL_NAMES[game.subLevel - 1], signed(-levelPenalty / 100), "breakthrough/chance", "bad"));
    rows.push(row("Основа", base < 0 ? signed(base) : pct(base), "breakthrough/chance", base < 0 ? "bad" : "base", baseParts));
    const luck = game.getTotalLuck();
    if (luck) {
        const luckParts = [row("Удача героя", game.luck.toLocaleString("ru-RU"), "attributes/luck")];
        addSource(luckParts, "formation", "luck", game.getFormationBonus("luck"));
        addSource(luckParts, "artifact", "luck", game.getArtifactBonus("luck"));
        rows.push(row("Удача", signed(Math.sqrt(luck) * 0.006), "attributes/luck", "good", luckParts));
    }
    addSource(rows, "technique", "breakthroughBonus", game.getTechBonus("breakthroughBonus"));
    addSource(rows, "artifact", "breakthroughBonus", game.getArtifactBonus("breakthroughBonus") * 0.01);
    const sectBonus = game.getSectPathBonus("breakthroughBonus");
    if (sectBonus) rows.push(row(sect.name, signed(sectBonus), "sects/" + sect.id, sectBonus < 0 ? "bad" : "good"));
    addSource(rows, "technique", "luck", game.getTechBonus("luck") * 0.01);
    addSource(rows, "formation", "breakthroughBonus", game.getFormationBonus("breakthroughBonus"));
    if (body.breakthroughBonus) rows.push(row(bodyLabel, points(body.breakthroughBonus), "origins/body-" + game.prestige.lastBody, "good"));
    const mastery = game.getGeniusMasteryBonus();
    if (mastery) {
        const skills = game.getMasteredSectTechniques()
            .map(t => row(t.name, points(body.masteryBonus), "origins/genius", "good"));
        rows.push(row(bodyLabel, points(mastery), "origins/genius", "good", skills));
    }
    if (game.flags.prophetic_dream) rows.push(row("Пророческий сон", "+5%", "breakthrough/chance", "good"));
    if (game.flags._pillBreakthroughBonus) rows.push(row("Духовная пилюля", signed(game.flags._pillBreakthroughBonus), "alchemy/pills", "good"));
    const jade = game.getJadePreparation().points * 0.01;
    if (chance === 0.01 + jade) rows.push(row("Минимум до подготовки", "1%", "breakthrough/chance"));
    if (jade) rows.push(row("Подготовка Нефрита", signed(jade), "sects/jade_purity", "good"));
    if (game.flags.flameVictory) rows.push(row("Победа над демоном", "+5%", "sects/crimson_flame", "good"));
    if (chance === game.getEraBreakthroughCap()) rows.push(row("Предел эпохи", pct(chance), "eras/cap"));
    return rows;
}
