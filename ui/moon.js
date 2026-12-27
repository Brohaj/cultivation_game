// Три независимых запаса — защита Озера, расходники и запечатанные партии.
function secondBreathDescription(variant = game.getSecondBreathVariant()) {
    const time = variant === "adaptive"
        ? "200 лет и ещё по 50 за каждый впервые восстановленный подуровень до прежней отметки"
        : variant === "long" ? "500 лет" : "300 лет";
    return `При смертельном откате демона надетое сокровище рассыплется. Потери останутся, но у вас будет ${time}, чтобы восстановить предел жизни. Как только срока жизни снова хватит, отсрочка закончится.`;
}

function updateSecondBreathTimer() {
    const timer = document.getElementById("second-breath-timer");
    if (!timer) return;
    const active = !game.gameOver && !game.pendingRebirth && game.getSecondBreath();
    timer.hidden = !active;
    if (!active) return;
    const years = active.until - game.years;
    timer.textContent = `Второе Дыхание · ${years} ${_plural(years, "год", "года", "лет")}`;
    timer.title = `Восстановите обычный предел жизни с запасом хотя бы в два года. Сейчас он составляет ${game.naturalMaxAge()} лет.`
        + (active.variant === "adaptive" ? " Каждый впервые восстановленный подуровень до прежней отметки добавляет 50 лет." : "");
}

function moonBatchName(batch) {
    const technique = batch.techId ? ` · «${TECHNIQUES_ORIGINAL_NAMES[batch.techId]}»` : "";
    return MOON_BATCHES[batch.id].name + technique + (batch.count > 1 ? ` ×${batch.count}` : "");
}

function moonBatchEffect(id) {
    switch (id) {
        case "ascend": return `Сначала изучите выбранную технику заново. Пилюля сэкономит до ${MOON_ASCEND_DISCOUNT} эссенции при её вознесении.`;
        case "guard": return "Заменяет камни за защиту заточки. Одна доза за попытку, даже при успехе. Шанс успеха прежний.";
        case "dao": return "Одна доза даёт до половины шкалы текущего уровня Дао. Предел ступени сохраняется.";
        case "extract": return "На каждое слияние помимо пыли и эссенции нужен один экстракт. Второй артефакт исчезнет.";
        case "breath": return secondBreathDescription();
    }
}

function moonStockHTML() {
    const stock = game.getMoonStock();
    if (!stock.length) return "";
    const closed = game.gameOver || game.pendingRebirth || game.flags.abyssDemonChoice === "pending";
    const rows = stock.map(item => {
        const label = `<strong>${moonBatchName(item)}</strong>`;
        const hint = moonBatchEffect(item.id);
        if (item.id !== "dao") return `<p title="${hint}">${label}</p>`;
        const gain = game.getMoonDaoGain();
        const effect = gain > 0 ? game.formatDaoGain(gain) : !game.sect || game.realmIndex < 3
            ? "Нужны секта и Золотое Ядро" : "Достигнут предел Дао";
        return `<div class="moon-recipe" title="${hint}"><div>${label}<br>${effect}</div>
            <button type="button" class="btn btn-tiny btn-secondary" id="moon-drink-dao"
                onclick="game.drinkMoonDao()" ${closed || !gain ? "disabled" : ""}>Выпить</button></div>`;
    });
    return `<section class="moon-recipes" id="moon-stock"><strong>Припасы Озера · до конца этой жизни</strong>${rows.join("")}</section>`;
}

function moonOrdersHTML(workshop) {
    const { sealed } = workshop;
    const [core, elder, head] = MOON_CAPACITY.slice(2);
    const qualified = game.pendingRebirth?.qualifiedLife ?? game.isCurrentLifeQualified();
    const note = qualified ? "При уходе из Озера запечатанные партии пропадут."
        : "Для передачи припасов достигните Золотого Ядра и совершите хотя бы один прорыв за жизнь. Останьтесь в Озере до перерождения.";
    let html = `<p>Места · Ядровой Ученик ${core} / Старейшина ${elder} / Глава ${head}</p>
        <p class="moon-active">${note}</p>`;
    if (sealed.length) html += `<p><strong>Запечатано</strong> · ${sealed.map(moonBatchName).join(", ")}.</p>`;
    if (sealed.some(b => b.id === "extract")) {
        const blocked = game.getMoonSupply("extract") > 0;
        const disabled = blocked || game.gameOver || game.pendingRebirth || game.flags.abyssDemonChoice === "pending";
        html += `<div class="moon-recipe">
            <span>${blocked ? "Сначала израсходуйте открытые экстракты." : "Если вскрыть партию сейчас, места освободятся. Экстракты останутся только на эту жизнь."}</span>
            <button class="btn btn-tiny btn-secondary" type="button" id="moon-open-extracts"
                onclick="game.openMoonExtracts()" ${disabled ? "disabled" : ""}>Распечатать экстракты</button></div>`;
    }
    return html + '<p class="v2-muted">Цена за всю партию. Если очищенных пилюль не хватит, мастер очистит обычные. Расход пыли уже учтён.</p>';
}

function moonBatchHTML(recipe, workshop) {
    const { id, name, slots, count, limit, unlocked, requirement, canCraft } = recipe;
    const made = workshop.sealed.filter(b => b.id === id).length;
    const full = made >= limit;
    const price = [
        [Math.min(game.refinedPills, recipe.refined), "очищ.", game.refinedPills], [recipe.pills, "обычных", game.pills],
        [recipe.totalDust, "пыли", game.artifactDust], [recipe.essence, "эссенции", game.daoEssence]
    ].filter(([n]) => n).map(([n, word, have]) => n > have
        ? `<span class="moon-shortage" title="В наличии ${have}">${n} ${word}</span>` : n + " " + word).join(" · ");
    const reason = !unlocked ? requirement : full ? ""
        : workshop.used + slots > workshop.capacity ? "Не хватает мест в мастерской"
        : id === "ascend" && !workshop.techniques.length ? "Нет подходящих техник"
        : !canCraft && !game.gameOver && !game.pendingRebirth ? "Не хватает ресурсов" : "";
    const select = id === "ascend" && unlocked && workshop.techniques.length && !full
        ? `<select id="moon-technique" aria-label="Техника для Пилюли Вознесения">
            ${workshop.techniques.map(t => `<option value="${t.id}">${t.name}</option>`).join("")}</select>` : "";
    const action = id === "ascend" ? "game.craftMoonBatch('ascend', document.getElementById('moon-technique')?.value)"
        : `game.craftMoonBatch('${id}')`;
    return `<div class="moon-recipe" data-moon-order="${id}" title="${moonBatchEffect(id)}">
        <div><strong>${name}${count > 1 ? " ×" + count : ""}</strong>${limit > 1 ? ` · ${made}/${limit}` : ""}
            ${unlocked && !full ? `<div>${id === "breath" ? "Займёт ячейку сокровища. При смертельном откате даст время вернуть утраченный предел жизни." : moonBatchEffect(id)}</div>` : ""}${select}
            ${!full ? `<div class="v2-muted">${price}</div>` : ""}
            ${reason ? `<div class="moon-active">${reason}</div>` : ""}</div>
        <div>${slots} ${_plural(slots, "место", "места", "мест")}
            <br><button class="btn btn-tiny btn-secondary" type="button" aria-label="Запечатать · ${name}"
                data-moon-batch="${id}" onclick="${action}" ${canCraft ? "" : "disabled"}>${full ? "Запечатано" : "Запечатать"}</button></div></div>`;
}

function updateMoonWorkshop() {
    const panel = document.getElementById("moon-workshop");
    if (!panel || deferUIRender(updateMoonWorkshop)) return;
    panel.hidden = game.sect?.id !== "moon_lake";
    if (panel._sect !== game.sect) {
        panel._sect = game.sect;
        panel.open = false;
        panel.ontoggle = updateMoonWorkshop;
        panel.querySelector("#moon-batches").replaceChildren();
        panel._batches = "";
    }
    if (panel.hidden) return;
    const workshop = game.getMoonWorkshop();
    const summary = panel.querySelector("summary");
    const title = workshop.capacity ? `На следующую жизнь · занято ${workshop.used}/${workshop.capacity}`
        : "На следующую жизнь · с ранга Ядрового Ученика";
    if (summary.textContent !== title) summary.textContent = title;
    if (!panel.open) return;
    const orders = moonOrdersHTML(workshop);
    if (panel._orders !== orders) {
        panel.querySelector("#moon-orders").innerHTML = orders;
        panel._orders = orders;
    }
    const batches = workshop.recipes.map(recipe => moonBatchHTML(recipe, workshop)).join("");
    if (panel._batches !== batches) {
        const selected = document.getElementById("moon-technique")?.value;
        panel.querySelector("#moon-batches").innerHTML = batches;
        panel._batches = batches;
        const select = document.getElementById("moon-technique");
        if (select && workshop.techniques.some(t => t.id === selected)) select.value = selected;
    }
}
