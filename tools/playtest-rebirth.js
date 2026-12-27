// Перерождение бота проходит через тот же выбор, что и у игрока.
function planRebirth(g, policy, soul) {
    const pending = g.beginRebirth(g.gameOver);
    if (!pending) throw new Error('Нельзя закрыть жизнь до выбора в Бездне');

    // При автоматическом открытии меню игра уже подставляет Крестьянина.
    // Учитываем сделанный выбор тела и связанный с ним выбор из Книги.
    const selected = pending.bodyId && (pending.bodyId !== 'peasant' || pending.pastLifeTechniqueId);
    const body = selected && g.isBodyUnlocked(pending.bodyId) ? pending.bodyId
        : policy.bodies.find(id => g.isBodyUnlocked(id)) || 'peasant';
    const karmaBefore = g.prestige.karma;
    // Учитываем реальный остаток после начисления кармы за жизнь и доли демона.
    const reserve = soul?.karmaReserve() || 0;
    const ascended = policy.ascendBodies && (!reserve || karmaBefore - g.getBodyAscendCost(body) >= reserve) &&
        g.ascendBody(body);
    const ascensionCost = karmaBefore - g.prestige.karma;
    const purchases = [];
    for (const id of policy.karma) {
        if (id === 'techSlots' && (!policy.buySlots ||
            (policy.maxSlots != null && g.getMaxTechSlots() >= policy.maxSlots))) continue;
        const before = g.prestige.karma;
        if (reserve && before - g.getUpgradeCost(id) < reserve) continue;
        if (g.buyKarmaUpgrade(id)) {
            purchases.push({ id, level: g.prestige.karmaUpgrades[id], cost: before - g.prestige.karma });
        }
    }

    // Уровни, купленные в этом меню, сразу открывают выбор на новую жизнь.
    // Для неуказанных параметров сохраняем решения игрока из загруженного меню.
    let karmaSelections = 0;
    const defaults = g.getPendingKarmaChoices(body);
    for (const [key, value] of Object.entries(policy.karmaChoices || {})) {
        if (defaults[key] !== value && g.setKarmaChoice(key, value, body)) karmaSelections++;
    }

    // Если нужная ступень ещё впереди, до неё герой получит временное Дыхание.
    // В Книге обычное Дыхание доступно даже после жизни с другим стартовым свитком.
    const inheritOptions = g.prestige.karmaUpgrades.pastLifeBook
        ? [...new Set(['basic_breathing', ...g.getInheritedTechniqueOptions(body).map(tech => tech.id)])] : [];
    if (!pending.pastLifeTechniqueId) {
        const id = policy.inherit.find(id => inheritOptions.includes(id));
        if (id) g.chooseInheritedTechnique(id, body);
    }
    if (!g.rebirth(body, pending.naturalDeath)) throw new Error('Перерождение недоступно для тела ' + body);
    const root = [...g.getAvailableRoots()].sort((a, b) => b.qiMultiplier - a.qiMultiplier)[0];
    if (!root || !g.selectSpiritualRoot(root.id)) throw new Error('Не удалось выбрать духовный корень');
    const startingTechnique = g.learnStartingTechnique().id;
    const karmaAfter = g.prestige.karma;
    return {
        body, root: root.id, startingTechnique, inheritOptions, techSlots: g.getMaxTechSlots(),
        karmaChoices: {...g.flags.karmaChoices}, karmaSelections,
        ascended, ascensionCost, purchases, karmaBefore, karmaAfter, karmaSpent: karmaBefore - karmaAfter
    };
}

module.exports = { planRebirth };
