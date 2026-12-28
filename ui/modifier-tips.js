// В данных подсказки нет HTML. Текстовые подписи и переходы рисует один и тот же список.
const tipNumber = value => _precisePercentNumber.format(value);
const signedTip = (value, percent = false) => (value < 0 ? "−" : "+") +
    (Math.abs(value) < .01 && value !== 0 ? "<0,01" : tipNumber(Math.abs(value))) + (percent ? "%" : "");

function modifierSources(kind, key, topic) {
    const items = [];
    const reduceRisk = key === "demonReduction";
    function append(label, amount, percent, target = topic) {
        if (!amount) return;
        const value = signedTip(reduceRisk ? -amount : amount, percent);
        items.push({ label, value, topic: target, tone: amount > 0 ? "good" : "bad" });
    }
    if (kind === "artifact") {
        const percent = !["combatPower", "spirit", "strength", "luck"].includes(key);
        let total = 0;
        for (const slot of ARTIFACT_SLOTS) {
            const art = game.equippedArtifacts[slot];
            if (!art?.effects[key]) continue;
            const amount = art.effects[key] * game.getArtifactEffectMult(art);
            total += amount;
            append(art.name, amount, percent);
        }
        const difference = game.getArtifactBonus(key) - total;
        if (difference < -1e-8) append("Ослабление бонуса", difference, percent, "artifacts/bonuses");
    } else if (kind === "technique") {
        const techniques = game.equippedTechniques.map(id => TECHNIQUES.find(t => t.id === id))
            .filter(t => t && game.getTechniqueEffects(t)[key]).map(t => ({ id: t.id, name: t.name, amount: game.getTechniqueEffectBonus(t, key) }))
            .sort((a, b) => b.amount - a.amount);
        techniques.forEach(({id, name, amount}, i) => {
            const weight = TECH_STACK_WEIGHTS[Math.min(i, TECH_STACK_WEIGHTS.length - 1)];
            append(name, amount * weight * (key === "luck" ? 1 : 100), true, "techniques/skill-" + id);
        });
    } else if (kind === "formation") {
        for (const f of CULT_FORMATIONS) {
            if (f.effectKey !== key || !game.isFormationSelected(f.id)) continue;
            const scale = key === "luck" ? 1 : 100;
            append(f.name, game.getFormationEffect(f, game.getActiveFormationLevel(f)) * scale, key !== "luck", "formations/drawing-" + f.id);
        }
    }
    return items;
}

function heroTipRows(id) {
    const rows = [];
    const row = (label, value, topic, tone = "base", children) => rows.push({label, value, topic, tone, children});
    const add = (label, amount, topic, percent = false, children) => {
        if (amount) row(label, signedTip(amount, percent), topic, amount > 0 ? "good" : "bad", children);
    };
    const artifacts = (key, percent = true, label = "Артефакты") => {
        const amount = game.getArtifactBonus(key);
        if (amount) add(label, amount, "artifacts/bonuses", percent, modifierSources("artifact", key, "artifacts/wear"));
    };
    const bonus = (key, {formation = true, technique = true, sect = true} = {}) => {
        if (technique && game.getTechBonus(key)) add("Техники", game.getTechBonus(key) * 100,
            "techniques/stack", true, modifierSources("technique", key, "techniques/stack"));
        if (sect && game.sect) add("Секта", game.getSectBonus(key) * 100, "sects/" + game.sect.id, true);
        if (formation && game.getFormationBonus(key)) add("Формации", game.getFormationBonus(key) * 100,
            "formations/schools", true, modifierSources("formation", key, "formations/schools"));
    };
    const body = game.getActiveBodyPerks();
    switch (id) {
        case "tip-strength":
        case "tip-spirit":
        case "tip-luck": {
            const key = id.slice(4);
            row("Основа", tipNumber(game[key]), "attributes/" + key);
            artifacts(key, false);
            if (key === "luck") {
                add("Формации", game.getFormationBonus(key), "formations/schools", false,
                    modifierSources("formation", key, "formations/schools"));
                row("Награды", "+" + formatUiPercent(game.getRewardLuckBonus() * 100), "resources/travel", "good");
                add("Шанс прорыва", Math.sqrt(game.getTotalLuck()) * .6, "breakthrough/chance", true);
            } else {
                const mult = key === "strength" ? game.getStrengthMultiplier() : game.getSpiritMultiplier();
                add("Медитация", (mult - 1) * 100, "attributes/meditation", true,
                    modifierSources("technique", key, "techniques/stack"));
                if (key === "spirit") add("Обучение техник", game.spirit * 2, "techniques/training", true);
            }
            break;
        }
        case "tip-combat":
            row("Сила", tipNumber(game.strength), "attributes/combat");
            artifacts("strength", false, "Сила от снаряжения");
            artifacts("combatPower", false, "Боевая мощь снаряжения");
            bonus("combatPower");
            if (body.combatMult && body.combatMult !== 1) row("Происхождение", "×" + tipNumber(body.combatMult), "origins/body-" + game.prestige.lastBody, "good");
            add("Наследие Сосуда", game.bodyLegacy?.combatPower, "legacy/gift");
            break;
        case "tip-lifespan":
            row(REALMS[game.realmIndex].name, game.maxAge(0) === Infinity ? "Бессмертие" : countedResource(game.maxAge(0), "years"), "cultivation/time");
            if (game.maxAge(0) !== Infinity) {
                bonus("lifespan", {formation: false, sect: false});
                artifacts("lifespan");
                if (game.getDevourBonus()) row("Поглощение демона · в основе", "−25%", "demon/pact", "bad");
                if (game.isSoulTainted()) row("Осквернение души · в основе", "−20%", "demon/soul", "bad");
                if (game.getSpringLevel()) row("Вечная Весна · в основе", "+30%", "origins/spring", "good");
            }
            break;
        case "tip-danger-reward":
            artifacts("dangerReward");
            bonus("dangerReward", {technique: false});
            add("Происхождение", body.dangerReward * 100, "origins/body-" + game.prestige.lastBody, true);
            if (game.getDangerRewardBonus() >= 3) row("Предел", "300%", "eras/modifiers");
            break;
        case "tip-retention": {
            artifacts("qiRetention");
            bonus("qiRetention", {formation: false});
            add("Происхождение", body.retention * 100, "origins/body-" + game.prestige.lastBody, true);
            const retention = game.getQiRetentionOnFailure();
            const beforeSpring = game.getQiRetentionOnFailure(false);
            const extra = beforeSpring - game.getQiRetention();
            if (extra > 0) {
                const charge = formatUiPercent(game.getIronBodyCharge() * 100);
                row(`Железное Тело · заряд ${charge}`, signedTip(extra * 100) + " п. п.", "techniques/skill-iron_body", "good");
            }
            if (!rows.length) row("Ци и опыт Дао при провале", "−100%", "breakthrough/failure", "bad");
            if (beforeSpring >= .95) row("Предел удержания", "95%", "breakthrough/failure");
            if (retention > beforeSpring) row("Вечная Весна · 35% потерь",
                signedTip((retention - beforeSpring) * 100) + " п. п.", "origins/spring", "good");
            break;
        }
        case "tip-karma": {
            const spent = game._getTotalKarmaSpent();
            row("За все жизни", tipNumber(game.prestige.karma + spent), "karma/total");
            add("Потрачено кармы", -spent, "karma/gifts");
            add("Медитация", (game.getKarmaQiMultiplier() - 1) * 100, "karma/total", true);
            break;
        }
        case "tip-rebirth": {
            const k = {};
            game.calculateKarma(false, k);
            add("Ступень", k.realm, "karma/earn");
            add("Прорывы", k.breakthroughs, "karma/earn");
            add("Прожитые годы", k.age, "karma/earn");
            add("Изученные техники", k.techniques, "karma/earn");
            add("Достижения", k.milestones, "karma/earn");
            add("Ранг", k.rank, "sects/rank");
            add("Вклад", k.contribution, "sects/rank");
            add("Происхождение", k.bodyKarmaBonus * 100, game.getSpringLevel() ? "origins/spring" : "origins/body-" + game.prestige.lastBody, true);
            add("Формации", k.formationKarmaBonus * 100, "formations/schools", true,
                modifierSources("formation", "karmaBonus", "formations/schools"));
            artifacts("karmaBonus");
            if (k.sectKarmaMult) add("Учение секты", (k.sectKarmaMult - 1) * 100, "karma/order", true);
            add("Бонус достижений", k.milestonePercent, "karma/earn", true);
            if (k.seed) add(seedKarmaSource(game.flags), 30, "karma/order", true);
            if (k.pact) add("Сделка с демоном", -40, "demon/pact", true);
            break;
        }
        case "tip-enhance": {
            const art = game.artifacts.find(a => a.id === _selectedArtifactId);
            const step = art && ENHANCE_TABLE[art.enhance];
            if (!step) return [];
            row("Заточка до +" + (art.enhance + 1), formatUiPercent(step.chance * 100), "forge/cost");
            add(ARTIFACT_TIERS[art.tier].name, -ENHANCE_TIER_PENALTY[art.tier] * 100, "forge/cost", true);
            add("Прошлые неудачи", game.enhanceFailstacks * 2, "forge/risk", true);
            add("Свитки Воли Дао", game.scrollFailstacksApplied * 2, "forge/risk", true);
            add("Дар Кузнеца", body.enhanceBonus * 100, "origins/body-" + game.prestige.lastBody, true);
            if (getEnhanceDowngradeChance(art.enhance) > 0 && art.enhance > (body.safeEnhance || 0)) {
                row("Защита камнями или эликсиром", "Сохраняет уровень", "forge/risk");
            }
            break;
        }
        default: return null;
    }
    return rows;
}

const resourceTips = {
    "tip-pills-all": ["Пилюли", "Восполняют ци", "pills"],
    "v2-tip-essence": ["Эссенция", "Техники и кузница", "essence"],
    "v2-tip-dust": ["Пыль артефактов", "Кузница и алхимия", "dust"],
    "v2-tip-scrolls": ["Свитки заточки", "+2 п. п. к шансу заточки", "scrolls"],
    "v2-tip-refined": ["Очищенные пилюли", "Ци и рецепты", "refined"],
    "v2-tip-spiritual": ["Духовные пилюли", "Ци, Дао и шанс прорыва", "spiritual"],
    "v2-tip-heavenly": ["Небесные пилюли", "Ци и характеристики", "heavenly"]
};

function tipRowsFor(source) {
    const id = source.classList.contains("tech-speed-tip") ? "tech-speed-tip" : source.id;
    if (resourceTips[id]) {
        const [label, value, key] = resourceTips[id];
        return [{label, value, tone: "base", topic: "resources/" + key}];
    }
    if (id === "tip-demon" || id === "tip-bt-chance" || id === "tip-failure") return breakthroughTipRows(id);
    if (["tip-qi-rate", "tip-tech-speed", "tech-speed-tip", "tip-dao-speed", "tip-dao-bar", "tip-stones"].includes(id)) {
        return practiceTipRows(id, source);
    }
    return heroTipRows(id);
}

// Текст для вспомогательных технологий остаётся у показателя, ссылки живут в общем слое.
function syncTipText(source) {
    if (!source) return;
    const rows = tipRowsFor(source);
    if (!rows) return;
    const text = rows.map(r => r.value ? r.label + ": " + r.value : r.label).join(" | ");
    if (source.textContent !== text) source.textContent = text;
}
