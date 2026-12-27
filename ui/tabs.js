// ============================================================
// UI/TABS.JS — Рендер вкладок: Техники и Достижения
// ============================================================

function _techMemoryText(techId) {
    const target = game.getHiddenTrainingTarget(techId);
    const legacy = game.getLegacyTrainingMultiplier(techId) > 1 ? game.bodyLegacy.trainingTarget : 0;
    if (legacy && target) return `Память школы и Ученика · ×2 до ур. ${Math.max(legacy, target)}`;
    if (legacy) return `Наследие Ученика · ×2 до ур. ${legacy}`;
    if (target) return `Память Скрытой секты · ×2 до ур. ${target}`;
    const record = game.getHiddenTrainingRecord(techId);
    return record > (game.prestige.hiddenTechMemory?.[techId] || 1)
        ? `В следующих жизнях · ×2 до ур. ${record}` : "";
}

function insightPurchaseTip({count, cost}) {
    return `${count} ${_plural(count, "обучение", "обучения", "обучений")} за ${cost} эссенции.`;
}

// В том числе на первом тике после включения или нового уровня. Саму кнопку
// не заменяем, чтобы предупреждение не сбивало фокус и нажатие.
function updateTechniqueExperience(card, currentXP, neededXP) {
    const nums = card.querySelector(".tech-xp-nums");
    if (nums) {
        const xp = currentXP > 0 && currentXP < 1 ? "<1" : Math.floor(currentXP);
        const text = `${xp}/${neededXP}`;
        if (nums.textContent !== text) nums.textContent = text;
    }
    const loss = card.querySelector(".tech-xp-loss");
    if (!loss) return;
    const button = loss.parentElement;
    // У максимального уровня может остаться хвост тика, следующей шкалы уже нет.
    const warn = !!nums && currentXP > 0 && !button.disabled;
    if (loss.hidden === warn) loss.hidden = !warn;
    const hint = button.disabled ? "Жизнь завершена. Техники больше нельзя менять."
        : warn ? "Весь опыт до следующего уровня сгорит. Уровень и качество сохранятся."
        : "Уровень и качество сохранятся.";
    if (button.title !== hint) button.title = hint;
}

function updateTechniqueCondition(card, techId) {
    if (!V2_HELP.techniqueConditions[techId]) return;
    const status = card.querySelector(".tech-condition-status");
    if (!status) return;

    let active = false;
    let text;
    if (game.gameOver || game.pendingRebirth) text = "Жизнь завершена";
    else if (game.realmIndex < 3) text = "С Золотого Ядра";
    else if (game.realmIndex === REALMS.length - 1) text = "Вершина пути";
    else if (techId === "basic_breathing") {
        active = game.isBreathingBoostActive();
        text = active ? "Бонус действует" : game.flags.attemptedBreakthrough ? "Попытка уже была" : "Включите технику";
    } else if (techId === "stone_meditation") {
        active = game.isStoneMeditationActive();
        text = active ? "Бонус к практике действует" : !game.sect ? "Нужна секта"
            : game.daoLevel >= game.getRequiredDaoLevel() ? "Дао уже достаточно"
            : game.qi < game.qiNeeded() ? "Ци ещё не полна" : "Включите технику";
    } else if (techId === "iron_body") {
        const charge = game.getIronBodyCharge();
        const equipped = game.isTechEquipped(techId);
        const base = game.getQiRetention();
        const returned = equipped && charge ? (game.getQiRetentionOnFailure(false) - base) / (1 - base) : 0;
        active = returned > 0;
        const effect = active ? `возврат ${formatUiPercent(returned * 100)} потерь`
            : !equipped ? "для возврата включите технику" : charge ? "достигнут предел удержания" : "набирайте ци";
        text = `Заряд ${formatUiPercent(charge * 100)} · ${effect}`;
    }
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle("is-active", active);
}

function updateCoreTechniqueOffer(offer = game.getCoreTechniqueOffer()) {
    const panel = document.getElementById("core-technique-offer");
    if (!panel) return;
    if (!offer) {
        if (!panel.hidden) {
            panel.hidden = true;
            panel.replaceChildren();
            delete panel.dataset.offer;
        }
        return;
    }

    const { ids, cost, price, affordable } = offer;
    const full = game.equippedTechniques.length >= game.getMaxTechSlots();
    const key = [ids.join(","), cost, price, full].join("/");
    // При изменении запаса эссенции сохраняем кнопки и фокус.
    if (panel.dataset.offer !== key) {
        panel.dataset.offer = key;
        const action = cost ? `Изучить за ${cost} эссенции` : "Изучить бесплатно";
        const choices = ids.map(id => {
            const tech = TECHNIQUES.find(t => t.id === id);
            const level = game.bodyLegacy?.familiarId === id ? Math.min(2, tech.maxLevel) : 1;
            return `<div class="core-technique-option">
                <strong>${tech.name}</strong>
                <span class="core-technique-bonus">${formatTechEffects(tech, level)}</span>
                <span>${V2_HELP.techniqueConditions[id].effect}</span>
                <button type="button" class="btn btn-small" data-core-technique="${id}"
                    aria-label="${action} · ${tech.name}" onclick="game.learnCoreTechnique('${id}')">${action}</button>
            </div>`;
        });
        panel.innerHTML = `
            <div class="v2-section-heading">
                <h3>Техники Золотого Ядра</h3>
                <span class="core-technique-price"></span>
            </div>
            <div class="core-technique-options">${choices.join("")}</div>
            <p class="core-technique-essence" hidden>За эссенцией можно отправиться в Лес Духовных Трав или Пещеру Древнего Зверя.</p>
            <p class="v2-muted">${full ? "Все места заняты. Изученная техника останется неактивной."
                : "Изученная техника займёт свободное место."}</p>`;
        panel.hidden = false;
    }
    const note = panel.querySelector(".core-technique-price");
    const summary = !cost ? (ids.length > 1 ? `Одна на выбор бесплатно, вторая за ${price} эссенции` : "Доступно бесплатно")
        : affordable ? `В наличии ${game.daoEssence} эссенции` : `Не хватает ${cost - game.daoEssence} эссенции`;
    if (note.textContent !== summary) note.textContent = summary;
    const hint = panel.querySelector(".core-technique-essence");
    if (hint.hidden !== affordable) hint.hidden = affordable;
    const disabled = !affordable;
    for (const button of panel.querySelectorAll("button")) {
        if (button.disabled !== disabled) button.disabled = disabled;
    }
}

// === ТЕХНИКИ TAB ===
function renderTechniques() {
    if (deferUIRender(renderTechniques)) return;
    const container = document.getElementById("techniques-list");
    if (!container) return;
    container.innerHTML = "";

    const offer = game.getCoreTechniqueOffer();
    if (game.techniques.length === 0 && !offer) {
        container.innerHTML = '<p class="empty-msg">Пока нет изученных техник.</p>';
        return;
    }

    // Слоты + эссенция
    const closedLife = !!(game.gameOver || game.pendingRebirth);
    const maxSlots = game.getMaxTechSlots();
    const usedSlots = game.equippedTechniques.length;
    const countInfo = document.createElement("p");
    countInfo.className = "slots-info";
    countInfo.innerHTML = `Активных техник: <b>${usedSlots} из ${maxSlots}</b> · Изучено: ${game.techniques.length}`;
    if (game.isSoulTainted()) countInfo.append(" · Скверна отнимает одно место, последнее остаётся.");
    countInfo.title = "Дополнительные места даёт «Расширение Сознания» за карму. Одинаковые бонусы усиливают друг друга с убывающей отдачей.";
    container.appendChild(countInfo);
    if (game.flags.bookPage) {
        const tech = TECHNIQUES.find(t => t.id === game.flags.bookPage.id);
        if (tech?.requirement?.realm > game.realmIndex) {
            const note = document.createElement("p");
            note.className = "empty-msg";
            note.textContent = `Книга прошлых жизней · На ступени «${REALMS[tech.requirement.realm].name}» техника «${tech.name}» заменит временное Дыхание.`;
            container.appendChild(note);
        }
    }
    const offerPanel = document.createElement("section");
    offerPanel.id = "core-technique-offer";
    offerPanel.hidden = true;
    container.appendChild(offerPanel);
    updateCoreTechniqueOffer(offer);
    if (game.getActiveBodyPerks().autoAscendTech) {
        const enabled = game._autoAscendEnabled !== false;
        const toggle = document.createElement("button");
        toggle.id = "btn-auto-ascend";
        toggle.className = `btn btn-small ${enabled ? "btn-primary" : "btn-secondary"}`;
        toggle.textContent = `Автовознесение ${enabled ? "включено" : "выключено"}`;
        toggle.title = "Раз в год тратит эссенцию на повышение качества. Смертельно опасные улучшения пропускает.";
        toggle.setAttribute("aria-pressed", String(enabled));
        toggle.disabled = closedLife;
        toggle.onclick = () => {
            if (game.gameOver || game.pendingRebirth) return;
            game._autoAscendEnabled = !enabled;
            saveGame();
            renderTechniques();
        };
        container.appendChild(toggle);
    }
    // Свиток Озарения
    const insightDiv = document.createElement("div");
    insightDiv.className = "insight-section";
    const iCost = game.getInsightCost();
    const bulkPurchase = game.getInsightPurchaseInfo(10);
    const canBuy10 = game.canBuyInsight(10);
    insightDiv.innerHTML = `
        <button id="btn-insight" class="btn btn-small btn-secondary" onclick="game.buyInsight(); renderTechniques();" ${game.canBuyInsight() ? "" : "disabled"} title="+10% опыта текущего уровня активным техникам.">Обучить техники (${iCost} эссенции)</button>
        <button id="btn-insight-multi10" class="btn btn-small btn-secondary" onclick="game.buyInsight(10); renderTechniques();" ${canBuy10 ? "" : "disabled"} title="${insightPurchaseTip(bulkPurchase)}">До 10 раз (${bulkPurchase.cost} эссенции)</button>
    `;
    container.appendChild(insightDiv);

    const tierNames = { common: "Смертная", uncommon: "Духовная", rare: "Мистическая", epic: "Небесная", legendary: "Священная", divine: "Божественная" };
    const tierOrder = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, divine: 5 };

    // Сортировка: экипированные первыми, внутри — по рарности (высокая выше)
    const sorted = [...game.techniques].sort((a, b) => {
        const eqA = game.isTechEquipped(a) ? 0 : 1;
        const eqB = game.isTechEquipped(b) ? 0 : 1;
        if (eqA !== eqB) return eqA - eqB;
        const tA = TECHNIQUES.find(t => t.id === a);
        const tB = TECHNIQUES.find(t => t.id === b);
        return (tierOrder[tB?.tier] || 0) - (tierOrder[tA?.tier] || 0);
    });

    for (const techId of sorted) {
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) continue;
        const level = game.techLevels[techId] || 1;
        const atMax = level >= tech.maxLevel;
        const isEquipped = game.isTechEquipped(techId);

        // XP прогресс
        const currentXP = game.techXP[techId] || 0;
        const neededXP = game.techXpNeeded(techId);
        const xpPct = atMax ? 100 : Math.min(100, (currentXP / neededXP) * 100);
        const xpSpeed = game.techXpPerTick(techId);

        const card = document.createElement("div");
        card.className = `tech-card tech-${tech.tier}${isEquipped ? "" : " tech-unequipped"}`;
        card.id = `tech-card-${techId}`;
        card.dataset.lastLevel = level;

        // Элементный индикатор
        const elemData = tech.element ? ELEMENTS.find(e => e.id === tech.element) : null;
        const elemHtml = elemData
            ? `<span class="tech-elem-icon" title="Стихия: ${elemData.name}">${elemData.icon}</span> `
            : "";
        const hasAffinity = tech.element && game.spiritualRoot?.elements?.includes(tech.element);
        const affinityHint = techId === "stone_meditation"
            ? "Совпадение стихий даёт +25% к основному бонусу ци и +50% к обучению. Бонус к практике Дао остаётся прежним."
            : "Стихия техники совпадает со стихией корня. +25% к бонусам, +50% к обучению";

        // Ascend info — компактная кнопка
        const ascendInfo = game.getTechAscendInfo(techId);
        const ageWarning = Number.isFinite(ascendInfo?.ageAfter)
            ? ` Предел жизни ${ascendInfo.ageBefore} → ${ascendInfo.ageAfter} лет.${ascendInfo.lethal ? " Вы уже достигли этого предела!" : ""}` : "";
        let ascendHtml = "";
        if (ascendInfo && isEquipped && atMax) {
            const canAfford = !closedLife && game.daoEssence >= ascendInfo.essence;
            if (ascendInfo.locked) {
                const realmName = REALMS[ascendInfo.realmReq] ? REALMS[ascendInfo.realmReq].name : "ступень " + ascendInfo.realmReq;
                const reason = ascendInfo.closedLife ? "Жизнь завершена. Повысить качество уже нельзя."
                    : ascendInfo.insightPending ? "Дождитесь начисления оплаченного опыта"
                    : ascendInfo.eraLocked ? `Достигните эпохи «${ERAS.find(era => era.id === ascendInfo.eraReq)?.name || ascendInfo.eraReq}»`
                    : `Повысить качество можно со ступени «${realmName}»`;
                ascendHtml = `<span class="tech-ascend-inline ascend-locked" title="${reason}">${reason}</span>`;
            } else {
                const pills = game.getMoonSupply("ascend", techId);
                const hint = `${tierNames[ascendInfo.to]} · уровень 1, опыт 0.`;
                ascendHtml = `<button class="btn btn-small btn-ascend" onclick="event.stopPropagation();ascendTechniqueUI('${techId}')" ${canAfford ? "" : "disabled"} title="${hint}">${pills ? "Повысить без пилюли" : "Повысить качество"} (${ascendInfo.essence} эссенции)</button>`;
                if (pills) {
                    const cost = game.getTechAscendInfo(techId, true).essence;
                    ascendHtml += `<button class="btn btn-small btn-ascend btn-ascend-pill" onclick="event.stopPropagation();ascendTechniqueUI('${techId}', true)" ${game.daoEssence >= cost ? "" : "disabled"} title="${hint} ${MOON_BATCHES.ascend.name} сэкономит ${ascendInfo.essence - cost} эссенции.">Повысить с пилюлей (1 из ${pills}, ${cost} эссенции)</button>`;
                }
            }
        }

        // Кнопка экипировки
        let equipBtnHtml;
        if (isEquipped) {
            equipBtnHtml = `<button type="button" class="btn btn-small btn-unequip" onclick="event.stopPropagation();toggleTechEquip('${techId}')" ${closedLife ? 'disabled' : ''}>Отключить<span class="tech-xp-loss" hidden>Опыт сгорит</span></button>`;
        } else {
            const canEquip = !closedLife && usedSlots < maxSlots;
            equipBtnHtml = `<button class="btn btn-small btn-equip" onclick="event.stopPropagation();toggleTechEquip('${techId}')" ${canEquip ? "" : "disabled"} title="${closedLife ? "Жизнь завершена. Техники больше нельзя менять." : canEquip ? "Начать практику." : `Все ${maxSlots} мест заняты.`}">Активировать</button>`;
        }

        // XP текст для нижней строки
        let xpText;
        if (atMax) {
            xpText = `<span class="tech-xp-max">Максимальный уровень</span>`;
        } else if (isEquipped) {
            xpText = `Опыт: <span class="tech-xp-nums"></span> <span class="tech-xp-speed stat-with-tip" tabindex="0">+${xpSpeed.toFixed(1)}/с<span class="stat-tip tech-speed-tip"></span></span>`;
        } else {
            xpText = `Опыт: <span class="tech-xp-nums"></span>`;
        }

        const memory = _techMemoryText(techId);
        // Начальное предание хранится отдельно от подсказки с эффектами.
        const lore = tech.ascendDescriptions?.[tech.tier] || window.V2_HELP?.techniqueLore?.[tech.id] || tech.description;
        const condition = V2_HELP.techniqueConditions[techId];
        const school = techId === "stone_meditation" && SECTS.find(s => s.id === game.sect?.id);
        const practice = school ? ` Практика вашей секты — ${_v2SectTrainingText(school)}` : "";

        card.innerHTML = `
            <div class="tech-row-top">
                <span class="tech-name">${elemHtml}${tech.name}${hasAffinity ? ` <span title="${affinityHint}">★</span>` : ""}</span>
                <span class="tech-row-meta">
                    ${ascendHtml}
                    <span class="tech-level">Уровень ${level}/${tech.maxLevel}</span>
                    <span class="tech-tier">${tierNames[tech.tier]}</span>
                    <span class="tech-status ${isEquipped ? "tech-status-active" : "tech-status-inactive"}">${isEquipped ? "Активна" : "Неактивна"}</span>
                    ${equipBtnHtml}
                </span>
            </div>
            <div class="tech-row-bottom">
                <span class="tech-effects-inline">${formatTechEffects(tech, level, hasAffinity)}</span>
                <span class="tech-xp-inline">${xpText}</span>
            </div>
            ${condition ? `<div class="tech-condition stat-with-tip" tabindex="0">
                <span>${condition.effect}</span>
                <span class="tech-condition-status"></span>
                <span class="stat-tip tech-condition-tip">${condition.hint}${practice}</span>
            </div>` : ""}
            <div class="tech-memory v2-muted"${memory ? "" : " hidden"}>${memory}</div>
            ${!atMax ? `<div class="tech-xp-strip"><div class="tech-xp-bar tech-xp-${tech.tier}" style="width:${xpPct}%"></div></div>` : ""}
            ${ascendInfo && isEquipped && atMax && !ascendInfo.locked ? `<p class="v2-action-warning">После повышения качества — уровень 1, опыт 0. Бонус может ослабнуть.<strong>${ageWarning}</strong></p>` : ""}
            <p class="v2-tech-lore v2-tech-lore-short">${lore}</p>
        `;
        syncTipText(card.querySelector(".tech-speed-tip"));
        updateTechniqueExperience(card, currentXP, neededXP);
        updateTechniqueCondition(card, techId);
        container.appendChild(card);
    }
}

function toggleTechEquip(techId) {
    if (game.gameOver || game.pendingRebirth) return;
    const changed = game.isTechEquipped(techId)
        ? game.unequipTechnique(techId) : game.equipTechnique(techId);
    if (!changed) return;
    saveGame();
    updateUI();
}

function formatTechEffects(tech, level, hasAffinity, preview = game) {
    const parts = [];
    if (tech.id === MIRROR_TECHNIQUE) {
        const source = preview.getMirrorTechnique();
        parts.push(source ? `Отражение «${source.name}»` : "Выбор отражения во вкладке секты");
    }
    for (const key of Object.keys(preview.getTechniqueEffects(tech))) {
        const total = preview.getTechniqueEffectBonus(tech, key, level);
        const names = {
            qi: "Скорость накопления ци",
            strength: "Вклад силы в медитацию",
            combatPower: "Боевая мощь",
            qiRetention: V2_HELP.effectLabels.qiRetention,
            lifespan: "Долголетие",
            breakthroughBonus: "Шанс прорыва",
            luck: "Удача",
            spirit: "Вклад духа в медитацию",
            timeSpeed: "Скорость времени",
            techXpSpeed: "Скорость обучения",
            daoSpeed: "Скорость изучения Дао"
        };
        if (key === "luck") {
            parts.push(`+${formatUiPercent(total, 2)} к шансу прорыва`);
        } else if (key === "breakthroughBonus") {
            parts.push(`+${formatUiPercent(total * 100)} к шансу прорыва`);
        } else if (key === "combatPower") {
            parts.push(`×${(1 + total).toFixed(2)} ${names[key]}`);
        } else if (key === "qiRetention") {
            parts.push(`+${formatUiPercent(total * 100, 2)} ${names[key]}`);
        } else if (key === "qi" && tech.id === "stone_meditation") {
            parts.push(`+${formatUiPercent(total * 100, 2)} к скорости накопления ци`);
        } else if (tech.id === MIRROR_TECHNIQUE && preview.getMirrorTechnique()) {
            parts.push(`+${formatUiPercent(total * 100, 2)} ${names[key] || key}`);
        } else {
            parts.push(`+${(total * 100).toFixed(0)}% ${names[key] || key}`);
        }
    }
    if (preview === game && game.prestige.lastBody === "sect_genius" && game.sect) {
        const bonus = game.getActiveBodyPerks().masteryBonus;
        if (bonus && game.getSectTechniques().some(t => t.id === tech.id)) {
            const when = !game.isMasteredTechnique(tech) ? " после освоения в активном слоте"
                : game.isTechEquipped(tech.id) ? "" : " при активации";
            parts.push(`Гений Секты · +${Math.round(bonus * 100)} п. п. к шансу прорыва${when}`);
        }
    }
    if (preview === game && game.sect?.id === "hidden_hermit" && game.isTechEquipped(tech.id) && game.isMasteredTechnique(tech)) {
        parts.push("Освоена для Пути Свободы");
    }
    return parts.join(" | ");
}

function ascendTechniqueUI(techId, usePill = false) {
    if (game.gameOver || game.pendingRebirth) return;
    const card = document.getElementById(`tech-card-${techId}`);
    const tech = TECHNIQUES.find(t => t.id === techId);
    if (!tech) return;

    const info = game.getTechAscendInfo(techId, usePill);
    if (info?.lethal && !window.confirm(`Вам ${game.characterAge()} лет. После вознесения «${tech.name}» предел жизни снизится с ${info.ageBefore} до ${info.ageAfter} лет. При следующей проверке возраста вы умрёте, если не восстановите долголетие. Всё равно вознести?`)) return;
    const success = game.ascendTechnique(techId, usePill);
    if (success && card) {
        card.classList.add("ascend-anim");
        _spawnAscendParticles(card);
        setTimeout(() => {
            card.classList.remove("ascend-anim");
            renderTechniques();
            updateUI();
        }, 2000);
    } else {
        renderTechniques();
        updateUI();
    }
}

function _spawnAscendParticles(card) {
    const rect = card.getBoundingClientRect();
    const colors = ["#c89aff", "#ffe080", "#88ccff", "#ff88cc", "#ffffff"];
    for (let i = 0; i < 30; i++) {
        const particle = document.createElement("div");
        particle.className = "enhance-particle ascend-particle";
        particle.style.left = (rect.left + Math.random() * rect.width) + "px";
        particle.style.top = (rect.top + rect.height) + "px";
        particle.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        particle.style.setProperty("--dx", ((Math.random() - 0.5) * 150) + "px");
        particle.style.setProperty("--dy", (-(50 + Math.random() * 120)) + "px");
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 1500);
    }
}

// === ДОСТИЖЕНИЯ TAB ===
function renderMilestones() {
    if (deferUIRender(renderMilestones)) return;
    const container = document.getElementById("milestones-list");
    if (!container) return;
    const activeTier = container.querySelector(".mile-filter.active")?.dataset.tier || "all";
    container.innerHTML = "";
    container.dataset.milestones = game.milestones.length;
    container.dataset.expeditions = game.prestige.expeditionsCompleted;

    const achievedCount = game.milestones.filter(id => MILESTONES.some(m => m.id === id)).length;
    const total = MILESTONES.length;
    const counter = document.createElement("p");
    counter.className = "mile-counter";
    counter.textContent = `Достижения: ${achievedCount} / ${total}`;
    container.appendChild(counter);

    // Тир-фильтры
    const tierCounts = {};
    for (const m of MILESTONES) {
        const t = m.tier || "bronze";
        if (!tierCounts[t]) tierCounts[t] = { total: 0, done: 0 };
        tierCounts[t].total++;
        if (game.milestones.includes(m.id)) tierCounts[t].done++;
    }
    const filterDiv = document.createElement("div");
    filterDiv.className = "mile-tier-filters";
    filterDiv.innerHTML = `<button class="mile-filter active" data-tier="all">Все (${achievedCount}/${total})</button>` +
        Object.entries(MILESTONE_TIERS).map(([tid, t]) => {
            const c = tierCounts[tid] || { done: 0, total: 0 };
            return `<button class="mile-filter" data-tier="${tid}" style="color:${t.color}">${t.name} (${c.done}/${c.total})</button>`;
        }).join("");
    container.appendChild(filterDiv);

    function selectTier(btn) {
        filterDiv.querySelectorAll(".mile-filter").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const tier = btn.dataset.tier;
        container.querySelectorAll(".mile-category-section").forEach(sec => {
            sec.querySelectorAll(".mile-item").forEach(item => {
                item.style.display = (tier === "all" || item.dataset.tier === tier) ? "" : "none";
            });
            const visible = sec.querySelectorAll(".mile-item:not([style*='display: none'])");
            sec.style.display = visible.length > 0 ? "" : "none";
        });
    }
    filterDiv.addEventListener("click", (e) => {
        const btn = e.target.closest(".mile-filter");
        if (btn) selectTier(btn);
    });

    // Группировка по категориям
    const categories = {};
    for (const m of MILESTONES) {
        const cat = m.category || "cultivation";
        if (!categories[cat]) categories[cat] = [];
        categories[cat].push(m);
    }

    for (const [catId, catInfo] of Object.entries(MILESTONE_CATEGORIES)) {
        const milestones = categories[catId];
        if (!milestones || milestones.length === 0) continue;

        const section = document.createElement("div");
        section.className = "mile-category-section";

        const header = document.createElement("div");
        header.className = "mile-category-header";
        const catDone = milestones.filter(m => game.milestones.includes(m.id)).length;
        header.innerHTML = `<span class="mile-cat-icon">${catInfo.icon}</span> ${catInfo.name} <span class="mile-cat-count">(${catDone}/${milestones.length})</span>`;
        section.appendChild(header);

        for (const m of milestones) {
            const done = game.milestones.includes(m.id);
            const tierInfo = MILESTONE_TIERS[m.tier] || MILESTONE_TIERS.bronze;
            const progress = m.progress ? ` · ${Math.min(m.progress(game), m.target)}/${m.target}` : "";
            const hidden = !done && (m.category === "secret" || (m.sectId && !game.knowsSect(m.sectId)));
            const description = hidden ? "Ещё не открыто" : m.description + progress;
            const item = document.createElement("div");
            item.className = `mile-item ${done ? "achieved" : "locked"}`;
            item.dataset.tier = m.tier || "bronze";
            item.innerHTML = `
                <span class="mile-icon" style="color:${done ? tierInfo.color : '#333'}">${done ? tierInfo.icon : "?"}</span>
                <div class="mile-text">
                    <div class="mile-name">${hidden ? "???" : m.name}</div>
                    <div class="mile-desc">${description}</div>
                    ${m.unlock && !hidden ? `<div class="mile-desc">${m.unlock}</div>` : ""}
                </div>
                <span class="mile-tier-badge" style="color:${tierInfo.color}">${tierInfo.name.charAt(0)}</span>
            `;
            section.appendChild(item);
        }
        container.appendChild(section);
    }
    if (activeTier !== "all") selectTier(filterDiv.querySelector(`[data-tier="${activeTier}"]`));
}
