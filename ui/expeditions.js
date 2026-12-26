// Походы: условия, прогноз риска и компенсация за пропущенную медитацию.

function _expeditionRiskHtml(loc, years, underway = false) {
    const { annual, total } = game.getExpeditionRisk(loc, years);
    const pct = v => v > 0 && v < 0.001 ? "&lt;0,1" : v > 0.999 && v < 1 ? "&gt;99,9"
        : (100 * v).toLocaleString("ru-RU", {maximumFractionDigits: 1});
    return `<span class="expedition-danger ${annual > 0 ? "expedition-risky" : "expedition-safe"}" title="Оценка при неизменной мощи и опасности. Проверка повторяется каждый год. При провале вы теряете добычу и плату за вход.">Риск ${underway ? "до возвращения" : "за поход"}: ${pct(total)}% · ${pct(annual)}%/год</span>`;
}

function _artifactTierName(tier) {
    return ({ common: "смертного", uncommon: "духовного", rare: "мистического", epic: "небесного", legendary: "священного", divine: "божественного" })[tier] || tier;
}

function _artifactTierNameNom(tier) {
    return ({ common: "смертный", uncommon: "духовный", rare: "мистический", epic: "небесный", legendary: "священный", divine: "божественный" })[tier] || tier;
}

function _v2ExpeditionLore(description) {
    const sentences = description.match(/^.*?[.!?](?=\s|$)/)?.[0] || description;
    return sentences.length > 190 ? sentences.slice(0, 187).replace(/\s+\S*$/, "") + "…" : sentences;
}

function _v2ExpeditionTier(tier, genitive = false) {
    return `<b class="art-tier-${tier}">${genitive ? _artifactTierName(tier) : _artifactTierNameNom(tier)}</b>`;
}

function _expeditionQualityHint({qualityRolls, topTierChance, minTier, maxTier}) {
    if (!(qualityRolls > 1 && topTierChance > 0 && topTierChance < 1) || !maxTier || minTier === maxTier) return "";
    const chance = (topTierChance * 100).toLocaleString("ru-RU", {maximumFractionDigits: 2});
    return `<span class="v2-expedition-quality" title="Воин выбирает лучшее качество из ${qualityRolls} бросков. Шанс найти сам артефакт не меняется.">Воин · <b class="art-tier-${maxTier}">${chance}%</b> найденных артефактов — ${_artifactTierName(maxTier)} качества.</span>`;
}

function _v2ExpeditionLastRewardHtml(reward) {
    const text = String(reward);
    const types = [
        ["scrolls", /свиток|свитк/i], ["stones", /^\+?\d+(?:[.,]\d+)?\s+кам/i],
        ["essence", /^\+?\d+(?:[.,]\d+)?\s+эссенц/i], ["dust", /^\+?\d+(?:[.,]\d+)?\s+пыл/i],
        ["pills", /^\+?\d+(?:[.,]\d+)?\s+пилю/i], ["dao", /постижение\s+Дао|опыт\s+пути\s+секты/i]
    ];
    const type = /артефакт|техника:/i.test(text) ? null : types.find(([, pattern]) => pattern.test(text))?.[0];
    const escaped = text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    return `<span class="v2-expedition-result${type ? ` v2-resource-${type}` : ""}">${escaped}</span>`;
}

function _v2ExpeditionAscensionProgress(loc, ascTier) {
    if (!ADVENTURES.some(adventure => adventure.id === `ascend_${loc.id}`)) return "";

    const completions = Math.max(0, Math.floor(Number(game.expeditionCompletions?.[loc.id]) || 0));
    const hasFinalAscension = ADVENTURES.some(adventure => adventure.id === `ascend2_${loc.id}`);

    if (ascTier >= 2 || (ascTier >= 1 && !hasFinalAscension)) {
        return '<div class="expedition-ascended">Вознесение завершено</div>';
    }

    const destinationTier = ascTier + 1;
    const required = game.getLocationAscensionRequirement(loc.id, destinationTier);
    const adventureId = destinationTier === 2 ? `ascend2_${loc.id}` : `ascend_${loc.id}`;
    const inProgress = game.activeAdventures.some(adventure => adventure.id === adventureId);
    const earned = inProgress || game.adventureRumors.some(rumor => rumor.id === adventureId);
    const progress = earned && completions < required
        ? `${completions} успешных походов`
        : `${Math.min(completions, required)}/${required} успешных походов`;
    const destination = destinationTier === 2 ? LOCATION_ASCENDED_2[loc.id]?.name : LOCATION_ASCENDED[loc.id]?.name;
    const status = inProgress ? "Испытание начато" : earned
        ? destinationTier === 2 ? "Высшее испытание доступно" : "Первое испытание доступно"
        : `до «${destination || loc.name}»`;
    const details = [];
    if (destinationTier === 1 && hasFinalAscension) {
        details.push(`Затем «${LOCATION_ASCENDED_2[loc.id].name}» (${game.getLocationAscensionRequirement(loc.id, 2)})`);
    }
    if (loc.id === "spirit_forest") {
        details.push(game.hasTechnique("wood_rejuvenation") ? "Техника уже изучена" : "Награда высшего испытания — «Восстановление Древесной Ци»");
    }
    const summary = earned
        ? `<button type="button" class="btn btn-tiny btn-secondary" onclick="showAdventureCard('${adventureId}')">${progress} · ${status} →</button>`
        : `${progress} · ${status}`;
    return `<div class="expedition-ascend-${earned ? "ready" : "progress"}">${summary}${details.length ? `<div>${details.join(" · ")}</div>` : ""}</div>`;
}

function expeditionPracticeHint() {
    if (game.practicePlan?.enabled) return "В походе занятия выбирает расписание.";
    if (!game.hasExpeditionPractice()) {
        const m = SEASONED_TRAVELER;
        const hint = game.currentActivity === "meditation"
            ? "В пути можно выбрать тренировку вручную."
            : "Выбранная тренировка продолжится и после похода.";
        return `${hint} «${m.name}» откроет автопрактику. Успешные походы за все жизни — ${m.progress(game)}/${m.target}.`;
    }
    const automatic = game.expedition ? game.expedition.autoPractice : game.currentActivity === "meditation";
    if (automatic) {
        const labels = { body: "тренировка силы", dao: "развитие духа", fate: "испытание судьбы" };
        return `В пути — ${labels[game.getSectPracticeActivity()]}. По возвращении — медитация. Ручной выбор отменяет возврат.`;
    }
    return game.currentActivity === "meditation"
        ? "Медитация возобновится после похода."
        : "В походе продолжится выбранная тренировка.";
}

// Обе дороги в Пещеру используют общую цену и одинаковую награду за культивацию.
function _crimsonRouteChoices(loc, regularDuration) {
    const regular = game.getExpeditionArtifactReward(loc, "regular");
    const huntDuration = game.getExpeditionDuration(loc, "hunt");
    const chance = (regular.firstChance * 100).toLocaleString("ru-RU", {maximumFractionDigits: 1});
    const free = ARTIFACT_MAX_INVENTORY - game.artifacts.length;
    const row = (mode, label, years, reward) => `
        <div class="v2-cave-option" data-mode="${mode}">
            <button type="button" class="btn btn-small ${mode === "hunt" ? "btn-secondary" : "btn-primary"}"
                onclick="startExpeditionUI('${loc.id}', '${mode}')" ${game.canStartExpedition(loc.id, mode) ? "" : "disabled"}>
                ${label} · ${years} ${_plural(years, "год", "года", "лет")}
            </button>
            <div class="v2-cave-terms">
                <span>${reward}</span>
                ${_expeditionRiskHtml(loc, years)}
            </div>
        </div>`;
    const bonus = !regular.extraArtifact ? "" : free >= 2 ? "Дитя Небес даёт ещё один предмет." :
        "Для второго предмета Дитя Небес нужно два свободных места.";
    return `<div class="v2-cave-routes">
        ${row("regular", "Поход", regularDuration, free > 0 ? `Артефакт · ${chance}%` : "Нет места для артефакта")}
        ${row("hunt", "Охота", huntDuration, free > 0 ? "Артефакт · 100%" : "Освободите место для трофея")}
        <div class="v2-cave-note">Обе дороги дают по одной победе при успехе. Охота гарантирует трофей. Ци и Дао — как за обычный поход. ${bonus}</div>
    </div>`;
}

function renderExpeditions() {
    if (deferUIRender(renderExpeditions)) return;
    const container = document.getElementById("expeditions-list");
    if (!container) return;
    container.innerHTML = "";

    const guide = document.createElement("p");
    guide.className = "v2-section-intro";
    guide.textContent = expeditionPracticeHint() + " Возврат ци зависит от царства. Риск рассчитан при нынешней мощи и опасности. При провале добыча и плата за вход потеряны.";
    container.appendChild(guide);

    if (game.expedition) {
        const loc = LOCATIONS.find(l => l.id === game.expedition.locationId);
        if (loc) {
            const pct = (game.getExpeditionProgress() * 100).toFixed(0);
            const timeLeft = game.getExpeditionTimeLeft();
            const activeDiv = document.createElement("div");
            activeDiv.className = "expedition-active";
            activeDiv.style.borderColor = loc.color;
            activeDiv.innerHTML = `
                <div class="expedition-header"><span class="expedition-active-name" style="color:${loc.color}">${game.getExpeditionName(loc.id, game.expedition.mode)}</span><span class="expedition-in-progress">В пути</span></div>
                ${_expeditionRiskHtml(loc, timeLeft, true)}
                <div class="expedition-bar-container">
                    <div class="expedition-bar" style="width:${pct}%; background:${loc.color}"></div>
                    <span class="expedition-bar-text">${pct}% — осталось ${timeLeft} ${_plural(timeLeft, "год", "года", "лет")}</span>
                </div>`;
            container.appendChild(activeDiv);
        }
    }

    if (game.lastExpeditionReward && !game.expedition) {
        const lr = game.lastExpeditionReward;
        const lastDiv = document.createElement("div");
        lastDiv.className = "expedition-last-reward";
        lastDiv.innerHTML = `<div class="expedition-last-header">Последний поход: ${lr.locationName} (год ${lr.year})</div><div class="expedition-last-items">${lr.rewards.map(_v2ExpeditionLastRewardHtml).join("")}</div>`;
        container.appendChild(lastDiv);
    }

    const header = document.createElement("h3");
    header.textContent = game.expedition ? "Другие походы" : "Куда отправиться";
    container.appendChild(header);

    if (game.getActiveBodyPerks().autoExpedition) {
        const autoEnabled = game._autoExpeditionEnabled !== false;
        const autoBtn = document.createElement("button");
        autoBtn.className = `btn btn-small ${autoEnabled ? "btn-primary" : "btn-secondary"}`;
        autoBtn.textContent = autoEnabled ? "Автоматические походы: включены" : "Автоматические походы: выключены";
        autoBtn.title = "После успеха вы повторите выбранный маршрут, если сможете оплатить вход и выполнить требования. Для охоты нужны членство в Ордене и место в рюкзаке.";
        autoBtn.disabled = !!(game.gameOver || game.pendingRebirth);
        autoBtn.onclick = () => {
            if (game.gameOver || game.pendingRebirth) return;
            game._autoExpeditionEnabled = !autoEnabled;
            saveGame();
            renderExpeditions();
        };
        container.appendChild(autoBtn);
    }

    const sorted = [...LOCATIONS].sort((a, b) => a.minRealm - b.minRealm);
    let shownNextLocked = false;
    const grid = document.createElement("div");
    grid.className = "v2-expedition-grid";
    container.appendChild(grid);

    for (const loc of sorted) {
        const isActive = game.expedition?.locationId === loc.id;
        const isHunt = isActive && game.expedition.mode === "hunt";
        const chooseRoute = !game.expedition && game.hasHuntRoute(loc.id);
        const ascTier = game.getExpeditionDepth(loc.id);
        const locName = game.getExpeditionName(loc.id, isHunt ? "hunt" : "regular");
        const locDesc = game.getLocationDescription(loc.id, ascTier);
        if (game.realmIndex < loc.minRealm) {
            if (shownNextLocked) continue;
            shownNextLocked = true;
            const card = document.createElement("div");
            card.className = "expedition-card expedition-locked";
            card.dataset.location = loc.id;
            card.innerHTML = `${renderSceneryImage(getExpeditionScenery(loc.id, game.ascendedLocations[loc.id] || 0, game.sect?.id), "expedition-scenery")}<div class="expedition-header"><span class="expedition-name">${locName}</span></div><p class="expedition-desc v2-expedition-lore">${_v2ExpeditionLore(locDesc)}</p><div class="expedition-req">Откроется на ступени «${REALMS[loc.minRealm]?.name || loc.minRealm}»</div>`;
            grid.appendChild(card);
            continue;
        }

        const canStart = game.canStartExpedition(loc.id);
        const duration = isActive ? game.getAdjustedExpeditionDuration() : game.getExpeditionDuration(loc);
        const entry = isActive && game.expedition.entry || game.getExpeditionEntry(loc);
        const entryCost = entry.cost;
        const power = game.getCombatPower();
        const rankName = loc.requiresSectRank ? SECT_RANKS.find(rank => rank.id === loc.requiresSectRank)?.name || loc.requiresSectRank : "";
        const meetsSect = !loc.requiresSectRank || (game.sect && game.getSectRankIndex() >= SECT_RANKS.findIndex(rank => rank.id === loc.requiresSectRank));
        const unmet = [];
        if (loc.combatCheck && power < loc.combatCheck) unmet.push(`Нужно ${loc.combatCheck} боевой мощи`);
        if (!meetsSect) unmet.push(`Нужен ранг «${rankName}»`);
        if (!isActive && game.stones < entryCost) unmet.push("Не хватает камней");

        const r = loc.rewards;
        const mainRewards = [];
        for (const [key, label] of [
            ["stones", "Камни"], ["essence", "Эссенция"],
            ["dust", "Пыль"], ["pills", "Пилюли"]
        ]) {
            if (!r[key] || r[key].max <= 0) continue;
            mainRewards.push(`<span class="reward-item v2-resource-${key}">${label}</span>`);
        }
        const daoReward = game.getExpeditionDaoReward(loc);
        const cultivationReward = game.getExpeditionCultivationReward(loc);
        if (cultivationReward.qi > 0) {
            const meditationQi = cultivationReward.meditationQi * duration / cultivationReward.duration;
            const share = !chooseRoute && meditationQi > 0
                ? ` · ${(100 * cultivationReward.qi / meditationQi).toLocaleString("ru-RU", {maximumFractionDigits: 2})}% медитации` : "";
            mainRewards.push(`<span class="reward-item v2-resource-qi" title="Доля обычной медитации за тот же срок. При успехе ци заполнит только свободное место на шкале.">До ${Math.floor(cultivationReward.qi).toLocaleString("ru-RU")} ци${share}</span>`);
        } else {
            mainRewards.push('<span class="reward-item">Без возврата ци</span>');
        }
        if (daoReward.max > 0) {
            const room = game.getDaoProgressRoom();
            const amount = value => Math.min(value, room).toLocaleString("ru-RU", {maximumFractionDigits: 2});
            const low = amount(daoReward.min), high = amount(daoReward.max);
            const range = low === high ? low : `${low}–${high}`;
            mainRewards.push(`<span class="reward-item v2-resource-dao" title="При текущем запасе места и сохранении секты до возвращения.">${room > 0 ? `Опыт Дао: ${range}` : "Дао на пределе"}</span>`);
        } else if (isActive && cultivationReward.daoMax > 0) {
            mainRewards.push('<span class="reward-item">Дао недоступно после смены секты</span>');
        }

        let artifactPreview = "";
        if (r.artifactChance) {
            const reward = game.getExpeditionArtifactReward(loc);
            let tier = "";
            if (reward.minTier && reward.maxTier && reward.minTier !== reward.maxTier) tier = `${_v2ExpeditionTier(reward.minTier)} — ${_v2ExpeditionTier(reward.maxTier)}`;
            else if (reward.minTier && reward.minTier === reward.maxTier) tier = _v2ExpeditionTier(reward.minTier);
            else if (reward.maxTier) tier = `до ${_v2ExpeditionTier(reward.maxTier, true)}`;
            else if (reward.minTier) tier = `от ${_v2ExpeditionTier(reward.minTier, true)}`;
            if (tier) artifactPreview = `<div class="v2-expedition-artifact-preview">Артефакт: ${tier}${_expeditionQualityHint(reward)}</div>`;
            if (isHunt) {
                const extra = reward.extraArtifact ? game.hasArtifactSpace()
                    ? " Дитя Небес даёт второй предмет." : " Для второго предмета Дитя Небес нужно ещё одно место." : "";
                artifactPreview += `<div class="v2-cave-note">Место для трофея зарезервировано.${extra}</div>`;
            }
        }
        const scrollReward = game.getExpeditionScrollReward(loc);
        if (scrollReward.guaranteed || scrollReward.chance) mainRewards.push('<span class="reward-item v2-resource-scrolls">Свитки заточки</span>');
        if (r.techniqueChance && game.getRewardTechniquePool().length) mainRewards.push('<span class="reward-item">Техники</span>');

        const ascensionProgress = _v2ExpeditionAscensionProgress(loc, game.ascendedLocations[loc.id] || 0);
        const actions = chooseRoute ? _crimsonRouteChoices(loc, duration)
            : isActive ? '<span class="expedition-in-progress">В пути…</span>'
            : canStart ? `<button class="btn btn-small btn-primary" onclick="startExpeditionUI('${loc.id}')">Отправиться</button>`
            : game.expedition ? '<span class="expedition-busy">Уже в походе</span>' : '<span class="expedition-unavailable">Недоступно</span>';

        const card = document.createElement("div");
        card.className = `expedition-card${isActive ? " expedition-current" : ""}`;
        card.dataset.location = loc.id;
        card.style.borderColor = loc.color;
        card.innerHTML = `
            ${renderSceneryImage(getExpeditionScenery(loc.id, ascTier, game.sect?.id), "expedition-scenery")}
            <div class="expedition-header"><span class="expedition-name" style="color:${loc.color}">${locName}</span>${chooseRoute ? "" : `<span class="expedition-duration">${duration} ${_plural(duration, "год", "года", "лет")}</span>`}</div>
            <p class="expedition-desc v2-expedition-lore">${_v2ExpeditionLore(locDesc)}</p>
            <div class="v2-expedition-facts">
                <span class="expedition-cost">Вход: <b class="v2-resource-stones">${entryCost ? `${entryCost} камней` : "бесплатно"}</b>${entry.credit ? ` · Дитя Небес −${entry.credit}` : ""}</span>
                ${chooseRoute ? "" : _expeditionRiskHtml(loc, isActive ? game.getExpeditionTimeLeft() : duration, isActive)}
            </div>
            <div class="expedition-rewards v2-expedition-main-rewards">${mainRewards.join("")}</div>
            ${artifactPreview}
            ${ascensionProgress}
            ${unmet.length ? `<div class="expedition-req">${unmet.join(" · ")}</div>` : ""}
            <div class="v2-expedition-footer">
                ${chooseRoute ? actions : `<div class="expedition-actions">${actions}</div>`}
            </div>`;
        grid.appendChild(card);
    }
}

function startExpeditionUI(locationId, mode = "regular") {
    if (game.startExpedition(locationId, mode)) saveGame();
    renderExpeditions();
}

function ascendLocationUI(locationId) {
    if (game.ascendLocation(locationId)) renderExpeditions();
}
