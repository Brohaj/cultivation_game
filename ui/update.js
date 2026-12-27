// ============================================================
// UI/UPDATE.JS — Основное обновление интерфейса, табы, прогресс-бары
// ============================================================

// Не заменять DOM между нажатием и отпусканием кнопки: браузер иначе теряет click.
const _uiHeldControls = new Set();
const _deferredUIRenders = new Set();
let _uiReleaseTimer = null;

const _percentNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
const _precisePercentNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
function formatUiPercent(percent, decimals = 1) {
    const formatter = decimals === 2 ? _precisePercentNumber : _percentNumber;
    return formatter.format(percent) + "%";
}

function _v2UpdateCopy(value) {
    return String(value || "")
        .replace(/скорость XP/gi, "скорость получения опыта")
        .replace(/\bXP\b/g, "опыт")
        .replace(/рефайн/gi, "очистка")
        .replace(/(?<![а-яё])статов(?![а-яё])/gi, "характеристик")
        .replace(/(?<![а-яё])статам(?![а-яё])/gi, "характеристикам")
        .replace(/(?<![а-яё])статы(?![а-яё])/gi, "характеристики")
        .replace(/(?<![а-яё])стат(?![а-яё])/gi, "характеристика")
        .replace(/\bx(?=\d)/g, "×");
}

function deferUIRender(render) {
    if (_uiHeldControls.size === 0 && _uiReleaseTimer === null) return false;
    _deferredUIRenders.add(render);
    return true;
}

function beginUIInteraction(token) {
    if (_uiReleaseTimer !== null) clearTimeout(_uiReleaseTimer);
    _uiReleaseTimer = null;
    _uiHeldControls.add(token);
}

function endUIInteraction(token) {
    const held = _uiHeldControls.delete(token);
    if (!held && token !== null) return;
    if (_uiHeldControls.size > 0 || _uiReleaseTimer !== null) return;
    // click следует за pointerup/keyup в том же событии браузера.
    _uiReleaseTimer = setTimeout(() => {
        _uiReleaseTimer = null;
        const renders = [..._deferredUIRenders];
        _deferredUIRenders.clear();
        for (const render of renders) render();
    }, 0);
}

// === ТАБЫ ===
function switchTab(tabId) {
    if (tabId === 'formations') tabId = 'cultivation';
    const pavilion = document.getElementById("pavilion");
    if (pavilion) pavilion.href = "wiki.html#" + ({
        cultivation: "cultivation", sect: "sects", expeditions: "expeditions",
        adventures: "adventures", artifacts: "artifacts", techniques: "techniques",
        milestones: "karma", options: "saves"
    }[tabId] || "start");
    document.querySelectorAll(".tab-btn").forEach(b => {
        b.classList.remove("active");
        b.removeAttribute("aria-current");
    });
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    const currentTab = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    currentTab?.classList.add("active");
    currentTab?.setAttribute("aria-current", "page");
    document.getElementById(`tab-${tabId}`)?.classList.add("active");

    if (tabId === "techniques") renderTechniques();
    if (tabId === "milestones") renderMilestones();
    if (tabId === "artifacts") renderArtifacts();
    if (tabId === "sect") renderSects();
    if (tabId === "expeditions" || game.expedition || game._expeditionJustEnded) {
        renderExpeditions();
        game._expeditionJustEnded = false;
    }
    if (tabId === "adventures") renderAdventures();
}

function _jadeProgressText(prep) {
    if (!prep.yearsLeft) return `Подготовка завершена · +${prep.points}%`;
    const years = `${prep.yearsLeft} ${_plural(prep.yearsLeft, "год", "года", "лет")}`;
    return prep.points ? `Подготовка +${prep.points}% · ещё ${years} до +${prep.points + 1}%`
        : `Подготовка · ещё ${years} до +1%`;
}

// === ЛЁГКОЕ ОБНОВЛЕНИЕ (каждый тик, 200ms) ===
// Только то, что реально меняется каждый тик: ци, прогресс-бары, экспедиция
function updateTickUI() {
    if (game._catchingUp) return;
    if (typeof _syncPauseButton === 'function') _syncPauseButton();
    if (typeof updatePracticePlanStatus === 'function') updatePracticePlanStatus();
    if (deferUIRender(updateTickUI)) return;
    if (typeof updateDisciplesProgress === 'function') updateDisciplesProgress();
    if (typeof updateArtifactPreviews === 'function') updateArtifactPreviews();
    const isMeditation = game.currentActivity === "meditation";
    const statMap = { body: "strength", dao: "spirit", fate: "luck" };
    const statNameMap = { strength: "Сила", spirit: "Дух", luck: "Удача" };
    const activeStat = statMap[game.currentActivity];

    const titleEl = document.getElementById("main-progress-title");
    const qiBar = document.getElementById("qi-bar");
    const qiText = document.getElementById("qi-text");
    const medSection = document.getElementById("main-progress-meditation");
    const statSection = document.getElementById("main-progress-stat");

    if (isMeditation) {
        // Режим ци
        const needed = game.qiNeeded();
        const pct = needed === Infinity ? 0 : Math.min(100, (game.qi / needed) * 100);
        const prep = game.getJadePreparation();
        if (titleEl) titleEl.textContent = game.expedition ? "Ци — медитация приостановлена"
            : prep.available && pct >= 100 ? _jadeProgressText(prep) : "Ци для прорыва";
        qiBar.style.width = pct + "%";
        qiBar.className = "qi-bar";
        qiText.textContent = needed === Infinity ? `${Math.floor(game.qi)}` : `${Math.floor(game.qi)} / ${needed}`;
        document.getElementById("qi-rate").textContent = game.expedition ? 0 : tipNumber(game.qiPerSec());
        if (medSection) medSection.style.display = "";
        if (statSection) statSection.style.display = "none";
    } else if (activeStat) {
        // Режим стата
        const needed = game.statXpNeeded(activeStat);
        const current = game.activityXP[activeStat] || 0;
        const pct = Math.min(100, (current / needed) * 100);
        const statName = statNameMap[activeStat];
        if (titleEl) titleEl.textContent = `${statName} (ур. ${game[activeStat]})`;
        qiBar.style.width = pct + "%";
        qiBar.className = `qi-bar bar-${activeStat === "strength" ? "strength" : activeStat === "spirit" ? "spirit" : "luck"}`;
        qiText.textContent = `${Math.floor(current)} / ${needed} опыта`;
        if (medSection) medSection.style.display = "none";
        if (statSection) statSection.style.display = "";

        const speedEl = document.getElementById("stat-progress-speed");
        const breakdownEl = document.getElementById("stat-progress-breakdown");
        if (speedEl) {
            const speed = game.statXpPerTick(activeStat);
            speedEl.textContent = `+${speed.toFixed(1)} опыта/сек`;
        }
        if (breakdownEl) {
            breakdownEl.textContent = "";
        }
    }

    // Таймер до смерти
    const deathTimerRow = document.getElementById("death-timer-row");
    const deathTimerEl = document.getElementById("death-timer");
    if (deathTimerRow && deathTimerEl && game._showDeathTimer) {
        const maxAge = game.maxAge();
        const charAge = game.characterAge();
        if (maxAge !== Infinity && charAge < maxAge) {
            const totalSpeed = game.getSpeedMultiplier() * (game.debugSpeed || 1);
            const yearDuration = 5 / totalSpeed; // секунд на 1 год
            const fractionalYear = game.getYearTimerProgress();
            const yearsLeft = maxAge - charAge - fractionalYear;
            const secsLeft = Math.max(0, yearsLeft * yearDuration);
            const h = Math.floor(secsLeft / 3600);
            const m = Math.floor((secsLeft % 3600) / 60);
            const s = Math.floor(secsLeft % 60);
            deathTimerEl.textContent = `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
            deathTimerRow.style.display = "";
        } else {
            deathTimerRow.style.display = "none";
        }
    } else if (deathTimerRow) {
        deathTimerRow.style.display = "none";
    }

    updateSecondBreathTimer();
    updateSoulCleansing();
    // Шкала Дао, требования к прорыву и бейдж обновляются вместе в updateV2Summary.
    // === ПИЛЮЛИ (таблица) ===
    const pillTable = document.getElementById("pill-table");
    if (pillTable) {
        // Автоматическая очистка (Архиалхимик ★3)
        const autoRefinePerks = game.getActiveBodyPerks();
        let autoRefineHtml = "";
        if (autoRefinePerks.autoRefine) {
            const on = game._autoRefineEnabled !== false;
            autoRefineHtml = `<button class="btn btn-tiny ${on ? "btn-primary" : "btn-secondary"}" aria-pressed="${on}" onclick="game._autoRefineEnabled = ${!on}; saveGame(); updateTickUI();" ${game.gameOver || game.pendingRebirth ? 'disabled' : ''} title="Каждый год автоматически превращает пилюли в более сильные. Расходует пилюли и пыль.">Автоочистка ${on ? "вкл." : "выкл."}</button>`;
        }

        const r2 = game.refinedPills || 0;
        const r3 = game.spiritualPills || 0;
        const r4 = game.heavenlyPills || 0;
        const rc = game.getRefineCount();
        const mode = document.getElementById("v2-pill-amount")?.value;
        const toBreakthrough = mode === "breakthrough";
        const amount = Number(mode) || 1;
        const refineAmount = Number(document.getElementById("v2-refine-amount")?.value) || 1;

        // Эффекты одной пилюли. Бонусы и ограничения остаются в подробностях.
        const spiritual = game.getSpiritualPillEffect();
        const pillEffects = [];
        if (spiritual.qi > 0) pillEffects.push(`+${spiritual.qi} ци`);
        if (spiritual.dao > 0) pillEffects.push(game.formatDaoGain(spiritual.dao));
        if (spiritual.breakthroughBonus > 0) pillEffects.push(`+${Math.round(spiritual.breakthroughBonus * 100)}% к шансу следующего прорыва (до +25%)`);
        const tips = {
            1: `+${game.getPillQi(1)} ци. Излишек рассеивается.`,
            2: `+${game.getPillQi(2)} ци. Излишек рассеивается.`,
            3: spiritual.useful ? pillEffects.join(", ") + "." : "Ци, Дао и бонус к прорыву уже на пределе.",
            4: `+1 к наименьшей характеристике в этой жизни. +${game.getPillQi(4)} ци.`
        };

        const tiers = [
            { count: game.pills, tier: 1, name: "Пилюля ци", cls: "", qi: game.getPillQi(1), extra: "", refTier: 1 },
            { count: r2, tier: 2, name: "Очищенная", cls: "pill-t2", qi: game.getPillQi(2), extra: "", refTier: 2 },
            { count: r3, tier: 3, name: "Духовная", cls: "pill-t3", qi: spiritual.qi, extra: [spiritual.dao && "+Дао", spiritual.breakthroughBonus && "+шанс"].filter(Boolean).join(" ") || (spiritual.useful ? "" : "Предел"), refTier: 3 },
            { count: r4, tier: 4, name: "Небесная", cls: "pill-t4", qi: game.getPillQi(4), extra: "+характеристика", refTier: 0 }
        ];

        let rows = "";
        for (const t of tiers) {
            if (t.count <= 0 && t.tier > 1) continue;
            const tip = tips[t.tier] || "";
            const dose = toBreakthrough ? game.getPillDose(t.tier) : null;
            const qiFull = (toBreakthrough || t.tier <= 2) && game.qi >= game.qiNeeded();
            const closedLife = !!(game.gameOver || game.pendingRebirth);
            const canUse = dose ? dose.count > 0
                : !closedLife && !qiFull && t.count >= amount && (t.tier !== 3 || spiritual.useful);
            const useLimit = closedLife ? "Жизнь завершена. "
                : toBreakthrough && !Number.isFinite(game.qiNeeded()) ? "Вершина пути. "
                : qiFull ? "Ци полна. "
                : t.count < amount ? "Недостаточно пилюль. " : "";
            const useTip = dose && canUse ? [
                `+${dose.qi.toLocaleString("ru-RU")} ци`,
                dose.dao && game.formatDaoGain(dose.dao),
                dose.breakthroughBonus && `+${Math.round(dose.breakthroughBonus * 100)}% к прорыву`,
                t.tier === 4 && `+${dose.count} к характеристикам`
            ].filter(Boolean).join(" · ") : useLimit || tip;
            const useAction = dose ? `game.usePillsToBreakthrough(${t.tier},${dose.count})`
                : `game.usePillMulti(${t.tier},${amount})`;
            const useLabel = dose?.count ? `Принять ×${dose.count}` : "Принять";

            const dustHave = game.artifactDust || 0;
            const dustCost = t.refTier > 0 ? game.getRefineCost(t.refTier) * refineAmount : 0;
            const neededPills = rc * refineAmount;
            const req = t.refTier > 0 ? game.getRefineRequirement(t.refTier) : null;
            const canRefine = t.refTier > 0 && game.canRefinePill(t.refTier)
                && t.count >= neededPills && dustHave >= dustCost;
            const refineTip = t.refTier === 0 ? "Высшая пилюля."
                : `${neededPills} ${_plural(neededPills, "пилюля", "пилюли", "пилюль")}, ${dustCost} пыли${req ? `. Нужен ${req}` : ""}${closedLife ? ". Жизнь завершена" : ""}`;

            rows += `<div class="pill-row" role="group" aria-label="${t.name}" title="${tip}">
                <span class="pill-name ${t.cls}">${t.name}</span>
                <span class="pill-count">${t.count} шт.</span>
                <span class="pill-effect" title="${tip}">${t.extra || `+${t.qi} ци`}</span>
                <span class="pill-use-btns"><button class="btn btn-tiny btn-pill ${t.cls}" onclick="${useAction}" ${canUse ? "" : "disabled"} title="${useTip}">${useLabel}</button></span>
                <span class="pill-refine"><button class="btn btn-tiny btn-secondary" onclick="game.refinePillMulti(${t.refTier},${refineAmount});" ${canRefine ? "" : "disabled"} title="${refineTip}">Очистить</button></span>
            </div>`;
        }
        const pillHtml = rows + autoRefineHtml + moonStockHTML() + _moonPillHTML();
        if (pillTable._renderedPillHTML !== pillHtml) {
            pillTable.innerHTML = pillHtml;
            pillTable._renderedPillHTML = pillHtml;
        }

        updateMoonWorkshop();
        // Показать высшие пилюли в ресурсах
        const pillsHigher = document.getElementById("pills-higher");
        if (pillsHigher) {
            const parts = [];
            if (r2 > 0) parts.push(`${r2} очищенных`);
            if (r3 > 0) parts.push(`${r3} духовных`);
            if (r4 > 0) parts.push(`${r4} небесных`);
            pillsHigher.textContent = parts.length > 0 ? ` (${parts.join(", ")})` : "";
        }
    }

    // Прогресс-бары активностей
    updateActivityBars();

    _updateInsightButtons();

    // Прогресс техник (если вкладка открыта)
    _updateTechXpBars();

    // Прогресс секты и экспедиции
    _updateSectMissionProgress();
    _updateExpeditionProgress();
    _updateAdventureProgress();
    syncTipText(document.getElementById("tip-qi-rate"));
    _updateV2BreakthroughRisk();
    window.updateV2Summary?.();
}

function _moonPillHTML() {
    if (game.sect?.id !== "moon_lake" && game.sect?.id !== "hidden_hermit") return "";
    const stock = game.getMoonReserve();
    if (!stock.capacity) return "";
    const soul = game.getMoonSoulProtection();
    const queued = stock.queue.map(id => MOON_RECIPES[id].name).join(" → ");
    const status = stock.cooldown ? `До срабатывания ещё ${stock.cooldown} лет.`
        : !game.flags.demonFailsafeUsed ? "Сначала сработает врождённая защита."
        : game.getReadyMoonDefense() ? "Защита готова." : "";
    const cards = [];
    for (const id of Object.keys(MOON_RECIPES)) {
        const recipe = game.getMoonRecipe(id);
        if (!recipe.available || (id === "soul" && game.getSpringLevel() === 4)) continue;
        const desc = id === "return" ? "Отразит демона при провале"
            : id === "soul" ? "Откат на одну ступень. Предел жизни и Дао сохранятся на 500 лет"
            : `Сразу +${recipe.fraction * 100}% шкалы ци. ${game.flags.fullMoonUses ? "После попытки прорыва цена снизится." : "Следующая доза дороже."}`;
        const action = id === "full" ? "Принять" : "Запасти";
        const price = `${recipe.refined} очищ. · ${recipe.dust} пыли`;
        const hint = id === "soul" ? "Верните прежний подуровень за 500 лет, иначе потеряете столько уровней Дао, сколько стоил бы обычный откат. Повторно действует только после окончания защиты."
            : id === "return" ? "Отменит откат демона. Потери от самого провала останутся."
            : "Первые три дозы дорожают с каждым приёмом. Дальше цена остаётся на уровне третьей до успешной или неудачной попытки прорыва. Избыток ци рассеивается.";
        cards.push(`<div class="moon-recipe" title="${hint}">
            <div><strong>${recipe.name}</strong><br>${desc}</div>
            <div>${price}<br><button class="btn btn-tiny btn-secondary" type="button" data-moon-recipe="${id}" aria-label="${action} · ${recipe.name}"
                onclick="game.craftMoonPill('${id}')" ${recipe.canCraft ? "" : "disabled"}>${action}</button></div></div>`);
    }
    return `<section class="moon-recipes">
        <strong>${stock.reflected ? "Рецепт Зеркала" : "Рецепты Лунного Озера"}</strong>
        <p>Защита · ${stock.queue.length}/${stock.capacity}${queued ? " · " + queued : ""}</p>
        <p>${status} Между срабатываниями — ${stock.interval} лет.</p>
        ${soul ? `<p class="moon-active">Сохранение Души · ${soul.until - game.years} лет. Верните ${REALMS[soul.realm].name}, ур. ${soul.sub}.</p>` : ""}
        ${cards.join("")}
        <p>При уходе из школы запас и защита пропадут.</p></section>`;
}

function _updateV2BreakthroughRisk() {
    // Заряд Железного Тела меняется на тиках, даже если уровень техники не вырос.
    const qiRetention = game.getQiRetentionOnFailure();
    const retentionEl = document.getElementById("qi-retention");
    if (retentionEl) retentionEl.textContent = formatUiPercent(qiRetention * 100, 2);
    syncTipText(document.getElementById("tip-retention"));
    const risk = document.getElementById("v2-breakthrough-risk");
    if (!risk) return;
    if (game.realmIndex < 3 || game.gameOver || game.pendingRebirth || game.realmIndex >= REALMS.length - 1) {
        risk.style.display = "none";
        return;
    }
    risk.style.display = "";
    const baseRetention = game.getQiRetention();
    const qiLoss = formatUiPercent((1 - qiRetention) * 100, 2);
    const daoLoss = formatUiPercent((1 - baseRetention) * 100, 2);
    const parts = [game.getSpringLevel() >= 3 ? `При обычной неудаче рассеется ${qiLoss} ци. Весь опыт Дао сохранится.`
        : qiRetention > baseRetention
        ? `При неудаче рассеется ${qiLoss} ци и ${daoLoss} опыта Дао.`
        : `При неудаче рассеется ${qiLoss} ци и опыта Дао.`];
    if (game.realmIndex >= 7) parts.push(`Возможна потеря до ${game.realmIndex >= 10 ? 2 : 1} силы и духа.`);
    risk.textContent = parts.join(" ");
    risk.title = "";
    syncTipText(document.getElementById("tip-failure"));
}

function _updateInsightButtons() {
    const btnInsight = document.getElementById("btn-insight");
    if (btnInsight) {
        const cost = game.getInsightCost();
        btnInsight.textContent = `Обучить техники (${cost} эссенции)`;
        btnInsight.disabled = !game.canBuyInsight();
    }
    const btnBulk = document.getElementById("btn-insight-multi10");
    if (btnBulk) {
        const purchase = game.getInsightPurchaseInfo(10);
        btnBulk.disabled = !game.canBuyInsight(10);
        btnBulk.textContent = `До 10 раз (${purchase.cost} эссенции)`;
        btnBulk.title = insightPurchaseTip(purchase);
    }
}

function _updateTechXpBars() {
    // Новую технику можно получить на тике из события, в том числе в обход выбора.
    const offer = game.getCoreTechniqueOffer();
    const freeChoice = offer?.cost === 0;
    const badge = document.getElementById("tech-count");
    const tab = document.getElementById("tab-btn-techniques");
    if (badge) {
        const label = `${game.equippedTechniques.length}/${game.getMaxTechSlots()}${freeChoice ? " · выбор" : ""}`;
        if (badge.textContent !== label) badge.textContent = label;
    }
    if (tab) {
        tab.style.display = game.techniques.length || offer ? "" : "none";
        const hint = freeChoice ? "Выберите одну технику бесплатно" : "";
        if (tab.title !== hint) tab.title = hint;
    }
    updateCoreTechniqueOffer(offer);
    for (const techId of game.techniques) {
        const card = document.getElementById(`tech-card-${techId}`);
        if (!card) {
            if (document.getElementById("tab-techniques")?.classList.contains("active")) renderTechniques();
            return;
        }
        updateTechniqueCondition(card, techId);
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) continue;
        const level = game.techLevels[techId] || 1;
        const atMax = level >= tech.maxLevel;
        const currentXP = game.techXP[techId] || 0;
        const neededXP = game.techXpNeeded(techId);
        const xpPct = atMax ? 100 : Math.min(100, (currentXP / neededXP) * 100);
        // XP strip bar
        const bar = card.querySelector(".tech-xp-bar");
        if (bar) bar.style.width = xpPct + "%";
        updateTechniqueExperience(card, currentXP, neededXP);
        // Уровень
        const lvlEl = card.querySelector(".tech-level");
        if (lvlEl) lvlEl.textContent = `Уровень ${level}/${tech.maxLevel}`;
        // Скорость XP + тултип
        const memoryEl = card.querySelector(".tech-memory");
        if (memoryEl) {
            const memory = _techMemoryText(techId);
            if (memoryEl.textContent !== memory) {
                memoryEl.textContent = memory;
                memoryEl.hidden = !memory;
            }
        }
        const speedEl = card.querySelector(".tech-xp-speed");
        if (speedEl && !atMax && game.isTechEquipped(techId)) {
            const tipEl = speedEl.querySelector(".tech-speed-tip");
            speedEl.childNodes[0].textContent = `+${game.techXpPerTick(techId).toFixed(1)}/с`;
            syncTipText(tipEl);
        }
        // Эффекты (пересчёт при смене уровня)
        const effectsEl = card.querySelector(".tech-effects-inline");
        if (effectsEl) {
            const hasAffinity = tech.element && game.spiritualRoot?.elements?.includes(tech.element);
            effectsEl.innerHTML = formatTechEffects(tech, level, hasAffinity);
        }
        // При макс уровне — полный ререндер чтобы показать вознесение
        if (atMax) {
            const prevLevel = card.dataset.lastLevel;
            if (prevLevel && parseInt(prevLevel) < level) {
                renderTechniques();
                return;
            }
        }
        card.dataset.lastLevel = level;
    }
}

// === ПОЛНОЕ ОБНОВЛЕНИЕ (вызывается из событий, НЕ из тика) ===
function updateUI() {
    if (game._catchingUp) {
        game._clockNeedsUpdate = true;
        return;
    }
    if (typeof renderPracticePlan === 'function') renderPracticePlan();
    if (deferUIRender(updateUI)) return;
    loreReader?.sync();
    if (document.getElementById("leave-sect-confirm")?.open) _syncLeaveSectConfirm();
    const realm = REALMS[game.realmIndex];

    // Имя культиватора
    const nameEl = document.getElementById("cultivator-name");
    if (nameEl) nameEl.textContent = game.name || "Культиватор";

    // Реалм и статы
    const realmEl = document.getElementById("realm");
    realmEl.textContent = realm.name;
    realmEl.style.color = realm.color;
    document.getElementById("sub-realm").textContent = `${SUB_LEVEL_NAMES[game.subLevel - 1]} (${game.subLevel}/${SUB_LEVELS})`;
    const tipRealm = document.getElementById("tip-realm");
    if (tipRealm) {
        tipRealm.textContent = `${_v2UpdateCopy(realm.desc)}`;
    }
    const charAge = game.characterAge();
    const maxAge = game.maxAge();
    const yearsEl = document.getElementById("years");
    const maxAgeEl = document.getElementById("max-age");
    yearsEl.textContent = charAge;
    maxAgeEl.textContent = maxAge === Infinity ? "\u221E" : maxAge;
    // Цветовая индикация возраста: жёлтый при >75%, красный при >90%, мигающий при смерти
    if (maxAge !== Infinity) {
        const agePct = charAge / maxAge;
        if (game.gameOver) {
            yearsEl.style.color = "#ff3333";
            yearsEl.classList.add("age-dead");
            maxAgeEl.style.color = "#ff3333";
        } else if (agePct >= 0.9) {
            yearsEl.style.color = "#ff4444";
            yearsEl.classList.remove("age-dead");
            maxAgeEl.style.color = "#ff4444";
        } else if (agePct >= 0.75) {
            yearsEl.style.color = "#eebb44";
            yearsEl.classList.remove("age-dead");
            maxAgeEl.style.color = "#eebb44";
        } else {
            yearsEl.style.color = "";
            yearsEl.classList.remove("age-dead");
            maxAgeEl.style.color = "";
        }
    } else {
        yearsEl.style.color = "";
        yearsEl.classList.remove("age-dead");
        maxAgeEl.style.color = "";
    }

    // Баннер смерти
    _updateDeathBanner();


    const artStr = game.getArtifactBonus("strength");
    const totalStr = game.strength + artStr;
    document.getElementById("strength").textContent = Math.floor(totalStr);
    const artSpi = game.getArtifactBonus("spirit");
    const totalSpi = game.spirit + artSpi;
    document.getElementById("spirit").textContent = Math.floor(totalSpi);
    const artLuck = game.getArtifactBonus("luck");
    const formLuck = game.getFormationBonus("luck");
    const totalLuck = game.luck + artLuck + formLuck;
    document.getElementById("luck").textContent = Math.floor(totalLuck);
    document.getElementById("combat-power").textContent = game.getCombatPower();

    // Награда за опасность
    const dangerRewardEl = document.getElementById("danger-reward");
    const dangerRewardRow = document.getElementById("danger-reward-row");
    const totalDangerReward = game.getDangerRewardBonus();
    if (dangerRewardEl) {
        dangerRewardEl.textContent = `+${Math.round(totalDangerReward * 100)}%`;
    }
    if (dangerRewardRow) {
        dangerRewardRow.style.display = totalDangerReward > 0 ? "" : "none";
    }
    // Удержание ци
    const retRow = document.getElementById("retention-row");
    if (retRow) {
        const ret = game.getQiRetention();
        retRow.style.display = (game.realmIndex >= 3 || ret > 0) ? "" : "none";
    }
    // Мастерство техник (скорость XP техник)
    const techSpeedRow = document.getElementById("tech-speed-row");
    const techSpeedVal = document.getElementById("tech-speed-value");
    if (techSpeedRow && techSpeedVal) {
        const formB = game.getFormationBonus("techXpSpeed");
        const sectB = game.getSectBonus("techXpSpeed");
        const artB = game.getArtifactBonus("techXpSpeed") * 0.01;
        const techB = game.getTechBonus("techXpSpeed");
        const karmaB = ((game.prestige.karmaUpgrades.talent || 0) + (game.getActiveBodyPerks().freeUpgradeLevel || 0)) * 0.10;
        const spiB = game.spirit * 0.02;
        const total = (1 + formB) * (1 + sectB) * (1 + artB) * (1 + techB) * (1 + karmaB) * (1 + spiB);
        techSpeedRow.style.display = total > 1 ? "" : "none";
        techSpeedVal.textContent = `×${total.toFixed(2)}`;
    }

    // Скорость Дао
    const daoSpeedRow = document.getElementById("dao-speed-row");
    const daoSpeedVal = document.getElementById("dao-speed-value");
    if (daoSpeedRow && daoSpeedVal) {
        const daoMult = game.getDaoSpeedMultiplier();
        const bonus = daoMult - 1;
        daoSpeedRow.style.display = (bonus > 0.001 && game.realmIndex >= 3 && game.sect) ? "" : "none";
        daoSpeedVal.textContent = `+${Math.round(bonus * 100)}%`;
    }

    document.getElementById("stones").textContent = game.stones;
    document.getElementById("pills").textContent = game.pills;
    const essEl = document.getElementById("dao-essence");
    if (essEl) essEl.textContent = game.daoEssence;
    const dustEl = document.getElementById("artifact-dust");
    if (dustEl) dustEl.textContent = game.artifactDust;
    const scrollEl = document.getElementById("dao-scrolls");
    if (scrollEl) scrollEl.textContent = game.daoScrolls || 0;

    // Тело перерождения
    const bodyNameEl = document.getElementById("body-name");
    const tipBody = document.getElementById("tip-body");
    if (bodyNameEl) {
        const body = REBIRTH_BODIES.find(b => b.id === (game.prestige.lastBody || "peasant"));
        const ascLevel = game.getBodyAscensionLevel(game.prestige.lastBody || "peasant");
        const ascensions = BODY_ASCENSIONS[game.prestige.lastBody];
        const displayName = ascLevel > 0 && ascensions && ascensions[ascLevel - 1].name ? ascensions[ascLevel - 1].name : (body ? body.name : "Крестьянин");
        const spring = game.getSpringLevel();
        bodyNameEl.textContent = spring ? `★ Вечная Весна ${SPRING_STAGES[spring - 1].name}`
            : displayName + (ascLevel > 0 ? ` ★${ascLevel}` : "");
        bodyNameEl.style.color = spring ? "#d2adff" : body ? body.color : "#888";
        if (tipBody && body) {
            const ascension = ascLevel > 0 ? ascensions?.[ascLevel - 1] : null;
            const basePerk = body.perkDesc ? ` | Базовые особенности: ${_v2UpdateCopy(body.perkDesc)}` : "";
            const ascendedPerk = ascension
                ? ` | ★${ascLevel} · ${_v2UpdateCopy(ascension.desc).replace(/\.$/, "")}.${body.id === "sect_genius" ? "" : " Указанные значения заменяют базовые."}`
                : "";
            const gift = game.bodyLegacy?.trainingId && game.getLegacyTrainingMultiplier(game.bodyLegacy.trainingId) === 1
                ? "" : describeBodyLegacy(game.bodyLegacy);
            tipBody.textContent = `${_v2UpdateCopy(body.description)}${basePerk}${ascendedPerk}${gift ? ` Наследство. ${gift}` : ""}`;
            if (spring) tipBody.textContent += " " + SPRING_STAGES.slice(0, spring).map(s => s.effect).join(" ");
        }
    }

    // Духовный корень
    const rootEl = document.getElementById("spiritual-root");
    if (rootEl && game.spiritualRoot) {
        rootEl.textContent = game.spiritualRoot.name;
        rootEl.style.color = game.spiritualRoot.color;
    }
    const tipRoot = document.getElementById("tip-root");
    if (tipRoot && game.spiritualRoot) {
        const r = game.spiritualRoot;
        const mods = [];
        if (r.qiMultiplier !== 1) mods.push(_formatMod("Ци", r.qiMultiplier));
        if (r.statBonus) {
            const statNames = { spirit: "Дух", strength: "Сила", luck: "Удача" };
            for (const [k, v] of Object.entries(r.statBonus)) {
                mods.push(`<span class="tip-mod tip-mod-good">+${v} ${statNames[k] || k}</span>`);
            }
        }
        tipRoot.innerHTML = `<div class="tip-flavor" style="border-color:${r.color}">${_v2UpdateCopy(r.description)}</div>${mods.length > 0 ? `<div class="tip-mods">${mods.join("")}</div>` : ""}`;
    }

    // Элементы + резонанс
    const elemEl = document.getElementById("root-elements");
    if (elemEl && game.spiritualRoot) {
        if (game.spiritualRoot.elements.length > 0) {
            const elemNames = game.spiritualRoot.elements
                .map(eid => ELEMENTS.find(e => e.id === eid)?.name || eid)
                .join(", ");
            const resonance = game.getElementalResonance();
            elemEl.textContent = resonance > 0
                ? `${elemNames} (резонанс: +${resonance * 12}% ци)`
                : elemNames;
        } else {
            elemEl.textContent = "\u2014";
        }
    }
    const tipElements = document.getElementById("tip-elements");
    if (tipElements && game.spiritualRoot) {
        if (game.spiritualRoot.elements.length > 0) {
            const elemParts = game.spiritualRoot.elements.map(eid => {
                const el = ELEMENTS.find(e => e.id === eid);
                return el ? `<span style="color:${el.color}">${el.icon} ${el.name}</span>` : eid;
            });
            const resonance = game.getElementalResonance();
            let html = `<div class="tip-flavor" style="border-color:#888">При совпадении стихии техника сильнее на 25% и учится быстрее на 50%.</div>`;
            html += `<div class="tip-mods">${elemParts.join(" ")}`;
            if (resonance > 0) html += ` <span class="tip-mod tip-mod-good">Резонанс: +${resonance * 12}% ци</span>`;
            html += `</div>`;
            tipElements.innerHTML = html;
        } else {
            tipElements.innerHTML = `<div class="tip-flavor" style="border-color:#666">У корня нет стихии.</div>`;
        }
    }

    // Шанс прорыва + демон (раздельные тултипы)
    updateSectDefense();
    const btChanceText = document.getElementById("bt-chance-text");
    const demonEl = document.getElementById("demon-chance");
    const demonText = document.getElementById("demon-chance-text");
    const tipDemon = document.getElementById("tip-demon");
    if (btChanceText) {
        if (game.realmIndex >= 3) {
            const chance = game.getBreakthroughChance();
            const prep = game.getJadePreparation();
            btChanceText.textContent = `Успех прорыва: ${(chance * 100).toFixed(0)}%${prep.points ? " · Нефрит +" + prep.points + "%" : ""}`;
            btChanceText.style.color = chance >= 0.7 ? "#6aea8a" : chance >= 0.5 ? "#eebb44" : "#ee7a7a";

            const demonChance = game.getEffectiveDemonChance();
            if (demonEl && demonText && tipDemon) {
                demonEl.style.display = "";
                const fmt = value => value > 0 && value < 0.001 ? "<0,1" : _percentNumber.format(value * 100);
                demonEl.classList.toggle("demon-safe", demonChance === 0);
                demonText.textContent = `Внутренний демон: ${fmt(demonChance)}% при провале`;
            } else if (demonEl) {
                demonEl.style.display = "none";
            }
        } else {
            btChanceText.textContent = "";
            if (demonEl) demonEl.style.display = "none";
        }
    }

    // Кнопка Свитка Озарения (в табе техник)
    _updateInsightButtons();
    const tipInsight = document.getElementById("tip-insight");
    if (tipInsight) {
        tipInsight.textContent = "Добавляет активным техникам 10% опыта текущего уровня.";
    }

    // Активности — подсветка активной
    document.querySelectorAll(".activity-row").forEach(row => {
        row.classList.toggle("active", row.dataset.activity === game.currentActivity);
    });

    // Эпоха
    const era2 = game.getCurrentEra();
    const eraEl = document.getElementById("current-era");
    if (eraEl && era2) {
        eraEl.textContent = era2.name;
        eraEl.style.color = era2.color;
    }
    const tipEra = document.getElementById("tip-era");
    if (tipEra && era2) {
        const mods = [];
        if (era2.qiMultiplier !== 1) mods.push(_formatMod("Ци", era2.qiMultiplier));
        if (era2.dangerWeight !== 1) mods.push(_formatMod("Опасность", era2.dangerWeight));
        if (era2.rewardWeight !== 1) mods.push(_formatMod("Награды", era2.rewardWeight));
        tipEra.innerHTML = `<div class="tip-flavor" style="border-color:${era2.color}">${era2.description}</div>${mods.length > 0 ? `<div class="tip-mods">${mods.join("")}</div>` : `<div class="tip-mods"><span class="tip-mod tip-mod-neutral">Без дополнительных эффектов</span></div>`}`;
    }

    // Мировое событие
    const weEl = document.getElementById("world-event");
    if (weEl) {
        if (game.worldEvent) {
            const remaining = (game.worldEvent.startYear + game.worldEvent.duration) - game.years;
            weEl.textContent = `${game.worldEvent.name} (${remaining} лет)`;
            weEl.style.color = game.worldEvent.color;
        } else {
            weEl.textContent = "Спокойно";
            weEl.style.color = "#6aea8a";
        }
    }
    const tipWE = document.getElementById("tip-world-event");
    if (tipWE) {
        if (game.worldEvent) {
            const we = game.worldEvent;
            const weDef = WORLD_EVENTS.find(w => w.id === we.id);
            const weDesc = (weDef && weDef.description) || we.name;
            const mod = we.modifiers;
            const mods = [];
            if (mod.qiMultiplier) mods.push(_formatMod("Ци", mod.qiMultiplier));
            if (mod.dangerWeight) mods.push(_formatMod("Опасность", mod.dangerWeight));
            if (mod.rewardWeight) mods.push(_formatMod("Награды", mod.rewardWeight));
            if (mod.stoneIncome) mods.push(_formatMod("Камни", mod.stoneIncome));
            if (mod.pillEffect) mods.push(_formatMod("Пилюли", mod.pillEffect));
            tipWE.innerHTML = `<div class="tip-flavor" style="border-color:${we.color}">${weDesc}</div><div class="tip-mods">${mods.join("")}</div>`;
        } else {
            tipWE.innerHTML = `<div class="tip-flavor" style="border-color:#6aea8a">В мире тихо. Действуют только условия эпохи.</div>`;
        }
    }

    // Достижения badge
    const mileBadge = document.getElementById("mile-count");
    if (mileBadge) {
        const realMileCount = game.milestones.filter(id => MILESTONES.some(m => m.id === id)).length;
        mileBadge.textContent = `${realMileCount}/${MILESTONES.length}`;
    }
    if (document.getElementById("tab-milestones")?.classList.contains("active")) {
        const shown = document.getElementById("milestones-list")?.dataset;
        if (shown?.milestones !== String(game.milestones.length) ||
            shown?.expeditions !== String(game.prestige.expeditionsCompleted)) renderMilestones();
    }

    // Артефакты badge
    const artBadge = document.getElementById("art-count");
    if (artBadge) {
        const equipped = ARTIFACT_SLOTS.filter(s => game.equippedArtifacts[s] !== null).length;
        artBadge.textContent = `${equipped}/4`;
    }

    // Формации — полная перерисовка (стоимость/уровень могут измениться после reset)
    renderFormations();

    const techniquesTab = document.getElementById("tab-techniques");
    if (techniquesTab?.classList.contains("active")) renderTechniques();
    const artifactsTab = document.getElementById("tab-artifacts");
    if (artifactsTab?.classList.contains("active")) renderArtifacts();

    // Приключения — перерисовка если таб активен (прогресс-бары, шаги)
    const advTab = document.getElementById("tab-adventures");
    if (advTab && advTab.classList.contains("active")) renderAdventures();

    // Экспедиции — перерисовка если таб активен (завершение, новые локации)
    const expTab = document.getElementById("tab-expeditions");
    if (expTab && expTab.classList.contains("active")) renderExpeditions();

    // Секта — перерисовка если таб активен (кулдауны, новые задания)
    const sectTab = document.getElementById("tab-sect");
    if (sectTab && sectTab.classList.contains("active")) renderSects();

    // Секта — инфо в левой панели
    const sectInfoEl = document.getElementById("sect-info");
    if (sectInfoEl) {
        if (game.sect) {
            const sect = SECTS.find(s => s.id === game.sect.id);
            const rank = game.getCurrentSectRank();
            sectInfoEl.style.display = "";
            const sectNameEl = document.getElementById("sect-name");
            const sectRankEl = document.getElementById("sect-rank");
            if (sectNameEl && sect) { sectNameEl.textContent = sect.name; sectNameEl.style.color = sect.color; }
            if (sectRankEl && rank) sectRankEl.textContent = rank.name;
        } else {
            sectInfoEl.style.display = "none";
        }
    }

    // Экспедиция — инфо в левой панели
    const expInfoEl = document.getElementById("expedition-info");
    if (expInfoEl) {
        if (game.expedition) {
            const loc = LOCATIONS.find(l => l.id === game.expedition.locationId);
            expInfoEl.style.display = "";
            const expNameEl = document.getElementById("expedition-name");
            const expTimeEl = document.getElementById("expedition-time");
            if (expNameEl && loc) { expNameEl.textContent = game.getExpeditionName(loc.id, game.expedition.mode); expNameEl.style.color = loc.color; }
            const yearsLeft = game.getExpeditionTimeLeft();
            if (expTimeEl) expTimeEl.textContent = `${yearsLeft} ${_plural(yearsLeft, "год", "года", "лет")}`;
        } else {
            expInfoEl.style.display = "none";
        }
    }

    // Перерождение: кнопка с превью кармы
    const btnRebirth = document.getElementById("btn-rebirth");
    const rebirthPanel = document.getElementById("rebirth-confirm-panel");
    const rebirthPanelOpen = rebirthPanel && rebirthPanel.style.display !== "none";
    if (btnRebirth && !rebirthPanelOpen) {
        const showRebirth = game.realmIndex >= 3;
        btnRebirth.style.display = showRebirth ? "" : "none";
        btnRebirth.removeAttribute("title");
        btnRebirth.classList.remove("stat-with-tip");
        if (showRebirth) {
            const _erPerks2 = game.getActiveBodyPerks();
            const earlyRebirthLevel = (game.prestige.karmaUpgrades.earlyRebirth || 0) + (_erPerks2.freeUpgradeLevel || 0);
            const minAge = 150 - earlyRebirthLevel * 10;
            const age = game.characterAge();
            if (age < minAge) {
                btnRebirth.textContent = "Рассеять культивацию";
                btnRebirth.title = `Доступно через ${minAge - age} ${_plural(minAge - age, "год", "года", "лет")}.`;
                btnRebirth.disabled = true;
            } else {
                const karmaPreview = game.calculateKarma(false);
                btnRebirth.textContent = `Рассеять культивацию (+${karmaPreview} кармы)`;
                btnRebirth.classList.add("stat-with-tip");
                btnRebirth.disabled = !!(game.gameOver || game.pendingRebirth);
            }
        }
    }
    const karmaDisplay = document.getElementById("karma-display");
    if (karmaDisplay) {
        const show = game.prestige.totalRebirths > 0 || game.prestige.karma > 0;
        karmaDisplay.style.display = show ? "" : "none";
        const karmaVal = document.getElementById("karma-value");
        if (karmaVal) karmaVal.textContent = game.prestige.karma;
        const rebirthsVal = document.getElementById("rebirths-value");
        if (rebirthsVal) rebirthsVal.textContent = game.prestige.totalRebirths;
    }
    const qualifiedValue = document.getElementById('qualified-rebirths-value');
    if (qualifiedValue) qualifiedValue.textContent = game.getQualifiedRebirths();

    // === Прогрессивное раскрытие механик ===
    const r = game.realmIndex;
    const hasReborn = game.prestige.totalRebirths > 0;

    // Табы
    const sectTabBtn = document.getElementById("tab-btn-sect");
    if (sectTabBtn) sectTabBtn.style.display = r >= 1 || game.sect || game.getActiveBodyPerks().sectFromRealm0 ? "" : "none";
    const sectMissionBadge = document.getElementById("sect-mission-badge");
    if (sectMissionBadge && game.sect) {
        const completable = game.sectMissions.filter((m, i) => m?.templateId && game.canCompleteSectMission(i)).length;
        const total = game.sectMissions.filter(m => m?.templateId).length;
        if (total > 0) {
            sectMissionBadge.textContent = `${completable}/${total}`;
            sectMissionBadge.style.display = "";
            sectMissionBadge.style.color = completable > 0 ? "#6aea8a" : "#888";
        } else {
            sectMissionBadge.style.display = "none";
        }
    } else if (sectMissionBadge) {
        sectMissionBadge.style.display = "none";
    }
    const expTabBtn = document.getElementById("tab-btn-expeditions");
    const canDepart = LOCATIONS.some(loc => game.canStartExpedition(loc.id));
    if (expTabBtn) expTabBtn.style.display = r >= 1 || canDepart || game.expedition || game.lastExpeditionReward ? "" : "none";
    const expBadge = document.getElementById("expedition-badge");
    if (expBadge) {
        expBadge.classList.toggle("expedition-progress", !!game.expedition);
        expBadge.style.display = game.expedition || canDepart ? "" : "none";
        expBadge.style.color = game.expedition ? "" : "#6aea8a";
        if (!game.expedition) expBadge.textContent = canDepart ? "!" : "";
    }
    const advTabBtn = document.getElementById("tab-btn-adventures");
    const hasAdvContent = game.adventureRumors.length > 0 || game.activeAdventures.length > 0 || !!game.lastAdventureReward;
    if (advTabBtn) advTabBtn.style.display = hasAdvContent ? "" : "none";
    const advBadge = document.getElementById("adv-badge");
    if (advBadge) {
        const rumorCount = game.adventureRumors.length;
        const awaitingCount = game.activeAdventures.filter(a => a.awaitingChoice).length;
        const total = rumorCount + awaitingCount;
        advBadge.textContent = total;
        advBadge.style.display = total > 0 ? "" : "none";
        advBadge.title = [awaitingCount && `Ожидают решения: ${awaitingCount}`, rumorCount && `Слухи: ${rumorCount}`].filter(Boolean).join(" · ");
    }
    const artTabBtn = document.getElementById("tab-btn-artifacts");
    const hasArtifacts = game.artifacts.length > 0;
    if (artTabBtn) artTabBtn.style.display = hasArtifacts ? "" : "none";
    if (!hasArtifacts && document.getElementById("tab-artifacts")?.classList.contains("active")) {
        switchTab("cultivation");
    }

    // Статы: удача и боевая мощь — после первого прорыва или если стат вырос
    const luckRow = document.getElementById("luck-row");
    if (luckRow) luckRow.style.display = (r >= 1 || hasReborn || game.luck > 1) ? "" : "none";
    const cpRow = document.getElementById("combat-power-row");
    if (cpRow) cpRow.style.display = (r >= 1 || hasReborn || game.getCombatPower() > 1) ? "" : "none";

    // Ресурсы: показывать когда есть или по ступени
    const pillsRow = document.getElementById("pills-row");
    if (pillsRow) pillsRow.style.display = (game.pills > 0 || r >= 1 || hasReborn) ? "" : "none";
    const essenceRow = document.getElementById("essence-row");
    if (essenceRow) essenceRow.style.display = (game.daoEssence > 0 || r >= 1 || hasReborn) ? "" : "none";
    const dustRow = document.getElementById("dust-row");
    if (dustRow) dustRow.style.display = (game.artifactDust > 0 || r >= 3) ? "" : "none";
    const scrollsRow = document.getElementById("scrolls-row");
    if (scrollsRow) scrollsRow.style.display = (game.daoScrolls > 0 || r >= 3) ? "" : "none";

    // Активность «Испытание Судьбы» — после первого прорыва
    const fateRow = document.getElementById("activity-fate");
    if (fateRow) fateRow.style.display = (r >= 1 || hasReborn || game.luck > 1) ? "" : "none";

    // С Золотого Ядра видны все полученные чертежи. Дао нужно для покупки уровней.
    const formSection = document.getElementById("formations-section");
    const hasFormations = r >= 3 && (game.prestige.unlockedFormations?.length || game.selectedFormations.length);
    if (formSection) formSection.style.display = hasFormations ? "" : "none";

    // Синхронизация кнопок скорости
    document.querySelectorAll(".debug-speed-btn").forEach(btn => {
        btn.classList.toggle("active", btn.textContent === `x${game.debugSpeed}`);
    });

    for (const id of ["lifespan", "strength", "spirit", "luck", "combat", "danger-reward",
        "tech-speed", "dao-speed", "stones", "bt-chance", "demon", "karma"]) {
        syncTipText(document.getElementById("tip-" + id));
    }

    // Тик-обновления тоже нужны при полном обновлении
    updateTickUI();
    window.updateV2Summary?.();
}

function _formatMod(label, value) {
    const isGood = (label === "Опасность") ? value < 1 : value > 1;
    const isBad = (label === "Опасность") ? value > 1 : value < 1;
    const cls = isGood ? "tip-mod-good" : isBad ? "tip-mod-bad" : "tip-mod-neutral";
    return `<span class="tip-mod ${cls}">${label}: \u00D7${value}</span>`;
}

function _updateDeathBanner() {
    let banner = document.getElementById("death-banner");
    if (game.gameOver) {
        if (!banner) {
            banner = document.createElement("div");
            banner.id = "death-banner";
            banner.innerHTML = `
                <div class="death-banner-content">
                    <div class="death-title">⚰ Ваша жизнь окончена</div>
                    <div class="death-summary">
                        Прожито <strong>${game.characterAge()}</strong> лет.
                        Ступень: <strong>${REALMS[game.realmIndex].name}</strong>.
                        Карма этой жизни: <strong>+${game.calculateKarma(true)}</strong>
                    </div>
                    <div class="death-hint">Мудрость прожитых лет обратится в карму. Впереди — новый путь.</div>
                    <button class="btn btn-primary death-rebirth-btn" onclick="showRebirthModal(true)">Рассеять культивацию</button>
                </div>
            `;
            const centerPanel = document.querySelector(".center-panel");
            if (centerPanel) {
                centerPanel.insertBefore(banner, centerPanel.firstChild);
            }
        }
        banner.style.display = "";
    } else {
        if (banner) banner.style.display = "none";
    }
}

function _updateSectMissionProgress() {
    if (!game.sectMissions || game.sectMissions.length === 0) return;
    // Между годовыми обновлениями тренировка может заполнить шкалу Дао.
    const missions = document.querySelector("#tab-sect.active .sect-missions");
    if (missions && missions.dataset.daoRoom !== String(game.getDaoProgressRoom() > 0)) {
        renderSects();
        return;
    }

    const cards = document.querySelectorAll(".sect-mission-card[data-index]");
    cards.forEach(card => {
        const idx = parseInt(card.getAttribute("data-index"));
        const m = game.sectMissions[idx];
        if (!m || m.cooldown > 0) return;

        // Тики обновляют короткие условия, не возвращая полный текст поручения.
        const descEl = card.querySelector(".sect-mission-desc");
        if (descEl) {
            const names = { stones: "камней", pills: "пилюль", dust: "пыли", essence: "эссенции" };
            const costs = Object.entries(m.cost || {}).filter(([, amount]) => amount)
                .map(([key, amount]) => _v2SectResource(`${amount} ${names[key] || key}`, key));
            descEl.innerHTML = [_v2SectRequirements(m), costs.length ? `Цена: ${costs.join(", ")}` : ""].filter(Boolean).join(" · ");
        }

        // Обновить кнопку выполнения
        const btn = card.querySelector(".btn");
        if (btn) {
            if (m?.templateId === "donate_pills_sect") {
                const action = _v2SectPillDonationAction(idx);
                btn.disabled = !action.ready;
                btn.textContent = action.label;
                btn.title = action.title;
                btn.className = `btn btn-small ${action.ready ? "btn-primary" : "btn-secondary"}`;
                return;
            }
            const canComplete = game.canCompleteSectMission(idx);
            btn.disabled = !canComplete;
            btn.textContent = canComplete ? "Выполнить" : "Не готово";
            btn.className = `btn btn-small ${canComplete ? "btn-primary" : "btn-secondary"}`;
        }
    });

    // Обновить прогресс-бар ранга
    _updateSectRankBar();
}

function _updateSectRankBar() {
    if (!game.sect) return;
    const bar = document.querySelector(".sect-rank-bar");
    const barText = document.querySelector(".sect-rank-bar-text");
    const contribEl = document.querySelector(".sect-contribution");
    if (!bar) return;

    const rank = game.getCurrentSectRank();
    const nextRank = game.getNextSectRank();
    if (!nextRank) return;

    const prevContrib = rank.contribution;
    const pct = Math.min(100, ((game.sect.contribution - prevContrib) / (nextRank.contribution - prevContrib)) * 100);
    bar.style.width = pct + "%";
    if (barText) barText.textContent = pct.toFixed(0) + "%";
    if (contribEl) contribEl.textContent = `Вклад: ${game.sect.contribution}`;
}

function _updateExpeditionProgress() {
    if (!game.expedition) return;
    const pct = (game.getExpeditionProgress() * 100).toFixed(0) + "%";
    const badge = document.getElementById("expedition-badge");
    if (badge && badge.textContent !== pct) badge.textContent = pct;

    const bar = document.querySelector(".expedition-bar");
    const text = document.querySelector(".expedition-bar-text");
    if (bar) bar.style.width = pct;
    if (text) {
        const timeLeft = game.getExpeditionTimeLeft();
        text.textContent = `${pct} — осталось ${timeLeft} ${_plural(timeLeft, "год", "года", "лет")}`;
    }
}

function _updateAdventureProgress() {
    const badge = document.getElementById("adventure-progress-badge");
    // У старых сохранений возможны несколько историй. Выбор важнее ожидания.
    const waiting = game.expedition || game.activeAdventures.some(a => a.awaitingChoice)
        ? null : game.activeAdventures.find(a => a.stepDuration > 0);
    if (badge && !waiting && !badge.hidden) {
        badge.hidden = true;
        badge.textContent = "";
        badge.removeAttribute("title");
    }
    game.activeAdventures.forEach((adventure, idx) => {
        if (adventure.awaitingChoice || !adventure.stepDuration) return;
        const {pct, timeLeft} = adventureStepProgress(adventure);
        const remaining = `${timeLeft} ${_plural(timeLeft, 'год', 'года', 'лет')}`;
        if (badge && adventure === waiting) {
            if (badge.hidden) badge.hidden = false;
            const rumors = game.adventureRumors.length;
            const title = `Осталось ${remaining}` + (rumors ? ` · Слухи: ${rumors}` : "");
            if (badge.textContent !== pct + "%") badge.textContent = pct + "%";
            if (badge.title !== title) badge.title = title;
        }
        const container = document.querySelector(`.adventure-progress-container[data-adv-idx="${idx}"]`);
        if (!container) return;

        const bar = container.querySelector(".adventure-progress-bar");
        const text = container.querySelector(".adventure-progress-text");

        if (bar) bar.style.width = pct + "%";
        if (text) text.textContent = `${pct}% — ${remaining}`;
    });
}

function _updateFormationButtons() {
    const container = document.getElementById("formations-list");
    if (!container || container.children.length === 0) {
        if (container) renderFormations();
        return;
    }
    const buttons = container.querySelectorAll("button[data-cost]");
    buttons.forEach(btn => {
        const cost = parseInt(btn.dataset.cost, 10);
        btn.disabled = game.gameOver || game.pendingRebirth || game.stones < cost;
    });
}

// === ПРОГРЕСС-БАРЫ АКТИВНОСТЕЙ ===
function updateActivityBars() {
    // Медитация — ци бар (уже есть основной)
    const medBar = document.getElementById("activity-bar-meditation");
    const medInfo = document.getElementById("activity-info-meditation");
    if (medBar && medInfo) {
        const needed = game.qiNeeded();
        const pct = needed === Infinity ? 0 : Math.min(100, (game.qi / needed) * 100);
        medBar.style.width = pct + "%";
        const medRow = medBar.closest(".activity-row");
        medInfo.textContent = game.expedition ? "Приостановлена" : `Ци ${pct.toFixed(0)}%`;
        medInfo.title = game.expedition ? "Медитация приостановлена" : `Накоплено ${Math.floor(game.qi)} из ${needed} ци. Скорость медитации +${tipNumber(game.qiPerSec())} ци/сек.`;
        if (medRow) medRow.title = game.expedition ? medInfo.title : "Накапливает ци для прорыва.";
        if (!game.expedition && game.getJadePreparation().available) {
            medInfo.title += " При полной ци каждые 5 лет медитации дают +1% к шансу ближайшего прорыва, до +10%.";
            if (medRow) medRow.title = medInfo.title;
        }
    }

    // Сила
    const bodyBar = document.getElementById("activity-bar-body");
    const bodyInfo = document.getElementById("activity-info-body");
    if (bodyBar && bodyInfo) {
        const needed = game.statXpNeeded("strength");
        const current = game.activityXP.strength || 0;
        const pct = Math.min(100, (current / needed) * 100);
        bodyBar.style.width = pct + "%";
        const artStr = game.getArtifactBonus("strength");
        const strText = artStr > 0 ? `Сила ${game.strength}+${Math.floor(artStr)}` : `Сила ${game.strength}`;
        bodyInfo.textContent = strText;
        bodyInfo.title = `Рост силы: ${Math.floor(current)}/${needed} опыта до следующего уровня.`;
        const row = bodyBar.closest(".activity-row");
        if (row) row.title = "Укрепляет тело и повышает боевую мощь.";
    }

    // Дух
    const daoBar = document.getElementById("activity-bar-dao");
    const daoInfo = document.getElementById("activity-info-dao");
    if (daoBar && daoInfo) {
        const needed = game.statXpNeeded("spirit");
        const current = game.activityXP.spirit || 0;
        const pct = Math.min(100, (current / needed) * 100);
        daoBar.style.width = pct + "%";
        const artSpi = game.getArtifactBonus("spirit");
        const spiText = artSpi > 0 ? `Дух ${game.spirit}+${Math.floor(artSpi)}` : `Дух ${game.spirit}`;
        daoInfo.textContent = spiText;
        daoInfo.title = `Рост духа: ${Math.floor(current)}/${needed} опыта до следующего уровня.`;
        const row = daoBar.closest(".activity-row");
        if (row) {
            const name = row.querySelector(".activity-name");
            if (name) name.textContent = "Развитие духа";
            row.title = "Усиливает дух и ускоряет обучение техник.";
        }
    }

    // Удача
    const fateBar = document.getElementById("activity-bar-fate");
    const fateInfo = document.getElementById("activity-info-fate");
    if (fateBar && fateInfo) {
        const needed = game.statXpNeeded("luck");
        const current = game.activityXP.luck || 0;
        const pct = Math.min(100, (current / needed) * 100);
        fateBar.style.width = pct + "%";
        const artLck = game.getArtifactBonus("luck");
        const lckText = artLck > 0 ? `Удача ${game.luck}+${Math.floor(artLck)}` : `Удача ${game.luck}`;
        fateInfo.textContent = lckText;
        fateInfo.title = `Рост удачи: ${Math.floor(current)}/${needed} опыта до следующего уровня.`;
        const row = fateBar.closest(".activity-row");
        if (row) row.title = "Повышает удачу: шанс прорыва и качество добычи.";
    }
}

// === BREAKTHROUGH UI С АНИМАЦИЕЙ ===
function breakthroughUI() {
    const res = game.breakthrough();
    if (!res || res.result === "none") return;

    const qiSection = document.querySelector(".qi-section");
    const centerPanel = document.querySelector(".center-panel");
    const target = qiSection || centerPanel;
    if (!target) return;

    // Снимаем предыдущие анимации
    target.classList.remove("breakthrough-anim", "breakthrough-great-anim", "breakthrough-ascension-anim", "breakthrough-fail-anim", "breakthrough-demon-anim");
    void target.offsetWidth; // reflow

    if (res.result === "ascension") {
        target.classList.add("breakthrough-ascension-anim");
        _spawnBreakthroughParticles(target, "ascension");
        _breakthroughOverlay("ascension");
        setTimeout(() => _spawnBreakthroughParticles(target, "ascension"), 600);
        setTimeout(() => _spawnBreakthroughParticles(target, "ascension"), 1200);
        setTimeout(() => target.classList.remove("breakthrough-ascension-anim"), 4500);
    } else if (res.result === "great") {
        target.classList.add("breakthrough-great-anim");
        _spawnBreakthroughParticles(target, "great");
        _breakthroughOverlay("great");
        setTimeout(() => _spawnBreakthroughParticles(target, "great"), 500);
        setTimeout(() => target.classList.remove("breakthrough-great-anim"), 3000);
    } else if (res.result === "success") {
        target.classList.add("breakthrough-anim");
        _spawnBreakthroughParticles(target, "success");
        _breakthroughOverlay("success");
        setTimeout(() => target.classList.remove("breakthrough-anim"), 2500);
    } else if (res.result === "demon") {
        target.classList.add("breakthrough-demon-anim");
        _spawnBreakthroughParticles(target, "demon");
        _breakthroughOverlay("demon");
        setTimeout(() => target.classList.remove("breakthrough-demon-anim"), 2500);
    } else if (res.result === "fail") {
        target.classList.add("breakthrough-fail-anim");
        _spawnBreakthroughParticles(target, "fail");
        _breakthroughOverlay("fail");
        setTimeout(() => target.classList.remove("breakthrough-fail-anim"), 1500);
    }
    // "blocked" — no animation, just log messages
}

function _spawnBreakthroughParticles(el, type) {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const configs = {
        ascension: { colors: ["#ffd700", "#ffffff", "#88ccff", "#aaddff", "#c89aff", "#ffe080"], count: 60 },
        great:   { colors: ["#ffd700", "#ffe080", "#fff4cc", "#c89aff", "#ffffff"], count: 50 },
        success: { colors: ["#6aea8a", "#88ffaa", "#ccffdd", "#ffe080"], count: 25 },
        fail:    { colors: ["#ff4444", "#cc2222", "#884444", "#ff6666"], count: 12 },
        demon:   { colors: ["#8b0000", "#4a0030", "#660066", "#330033", "#ff0044"], count: 30 },
    };
    const cfg = configs[type] || configs.success;

    for (let i = 0; i < cfg.count; i++) {
        const particle = document.createElement("div");
        particle.className = "enhance-particle";
        particle.style.left = (cx + (Math.random() - 0.5) * rect.width * 0.8) + "px";
        particle.style.top = (cy + (Math.random() - 0.5) * rect.height * 0.5) + "px";
        particle.style.backgroundColor = cfg.colors[Math.floor(Math.random() * cfg.colors.length)];
        const spread = type === "ascension" ? 300 : type === "great" ? 220 : type === "demon" ? 180 : 120;
        particle.style.setProperty("--dx", ((Math.random() - 0.5) * spread) + "px");
        particle.style.setProperty("--dy", (-(40 + Math.random() * (type === "ascension" ? 200 : 120))) + "px");
        if (type === "ascension") {
            particle.style.width = (4 + Math.random() * 6) + "px";
            particle.style.height = particle.style.width;
            particle.style.animationDuration = (1.2 + Math.random() * 0.8) + "s";
        } else if (type === "great" || type === "demon") {
            particle.style.width = (3 + Math.random() * 4) + "px";
            particle.style.height = particle.style.width;
        }
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 1500);
    }
}

function _breakthroughOverlay(type) {
    const overlay = document.createElement("div");
    overlay.className = "breakthrough-overlay";
    if (type === "fail" || type === "insured") overlay.classList.add("fail");
    if (type === "demon") overlay.classList.add("demon");
    if (type === "ascension") overlay.classList.add("ascension");
    document.body.appendChild(overlay);
    const duration = type === "ascension" ? 3500 : type === "demon" ? 2000 : 1500;
    setTimeout(() => overlay.remove(), duration);
}
