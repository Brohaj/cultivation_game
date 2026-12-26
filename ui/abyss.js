// Нативное окно исключает действия с фоновыми панелями до решения, в том числе с клавиатуры.
function syncAbyssChoiceUI() {
    const dialog = document.getElementById("abyss-choice");
    if (!dialog) return;
    if (game.flags.abyssDemonChoice !== "pending" || game.pendingRebirth || game.gameOver) {
        if (dialog.open) dialog.close();
        return;
    }
    const next = game.getDemonSetback();
    const removed = game.equippedTechniques.length - next.slots;
    const losses = [
        `«${REALMS[game.realmIndex].name}» → «${REALMS[next.realmIndex].name}», первый подуровень. Ци обнулится.`,
        `Сила −${game.strength - next.strength}, дух −${game.spirit - next.spirit}, удача −${game.luck - next.luck}.`
    ];
    if (next.daoLoss) losses.push(`Дао −${next.daoLoss} ур.`);
    if (removed) losses.push(`Придётся снять ${removed} ${_plural(removed, "технику", "техники", "техник")}.`);
    document.getElementById("abyss-setback").textContent = losses.join(" ");
    const age = document.getElementById("abyss-age");
    const lethal = game.characterAge() >= next.maxAge;
    age.classList.toggle("abyss-fatal", lethal);
    age.textContent = `Возраст ${game.characterAge()}, предел жизни после отката ${next.maxAge}.`
        + (lethal ? " Без продления жизни вы умрёте в следующем году." : "");
    const percent = chance => (chance * 100).toLocaleString("ru-RU", {maximumFractionDigits: 2}) + "%";
    const reduced = game.getEffectiveDemonChance(game.getDemonProtection(), true);
    document.getElementById("abyss-risk").textContent =
        `Риск при текущих условиях ${percent(game.getEffectiveDemonChance())} → ${percent(reduced)}.`;
    if (!dialog.open) dialog.showModal();
}
