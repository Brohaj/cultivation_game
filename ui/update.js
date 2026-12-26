// ============================================================
// UI/UPDATE.JS — Основное обновление интерфейса, табы, прогресс-бары
// ============================================================

// Не заменять DOM между нажатием и отпусканием кнопки: браузер иначе теряет click.
const _uiHeldControls = new Set();
const _deferredUIRenders = new Set();
let _uiReleaseTimer = null;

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

function _statSpeedBreakdown(stat) {
    const level = game[stat] || 1;
    const parts = ["Опыт повышает выбранную характеристику. Базовая скорость: 1.0"];
    const levelMult = Math.pow(level, 0.7);
    parts.push(`Уровень ${level}: ×${levelMult.toFixed(2)}`);
    const realmMult = 1 + game.realmIndex * 0.15;
    if (game.realmIndex > 0) parts.push(`Ступень ${game.realmIndex}: ×${realmMult.toFixed(2)}`);
    parts.push("Усиление медитации ускоряет накопление ци, но не рост характеристик");
    return parts.join(" | ");
}

// === ТАБЫ ===
function switchTab(tabId) {
    if (tabId === 'formations') tabId = 'cultivation';
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    document.querySelector(`.tab-btn[data-tab="${tabId}"]`)?.classList.add("active");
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
    if (!prep.yearsLeft) return `Подготовка завершена · +${prep.points} п.п.`;
    const years = `${prep.yearsLeft} ${_plural(prep.yearsLeft, "год", "года", "лет")}`;
    return prep.points ? `Подготовка +${prep.points} п.п. · ещё ${years} до +${prep.points + 1}`
        : `Подготовка · ещё ${years} до +1 п.п.`;
}

// === ЛЁГКОЕ ОБНОВЛЕНИЕ (каждый тик, 200ms) ===
// Только то, что реально меняется каждый тик: ци, прогресс-бары, экспедиция
function updateTickUI() {
    if (game._catchingUp) return;
    if (typeof _syncPauseButton === 'function') _syncPauseButton();
    if (typeof updatePracticePlanStatus === 'function') updatePracticePlanStatus();
    if (deferUIRender(updateTickUI)) return;
    if (typeof updateDisciplesProgress === 'function') updateDisciplesProgress();
    if (typeof updateDisassemblePreviews === 'function') updateDisassemblePreviews();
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
        document.getElementById("qi-rate").textContent = game.expedition ? 0 : game.qiPerSec();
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

    // Дао бар
    const daoSection = document.getElementById("dao-bar-section");
    if (daoSection) {
        if (game.realmIndex >= 3 && game.sect) {
            daoSection.style.display = "";
            const sect = SECTS.find(s => s.id === game.sect.id);
            const daoNeeded = game.daoNeeded();
            const daoPct = Math.min(100, (game.daoProgress / daoNeeded) * 100);
            const daoBar = document.getElementById("dao-bar");
            const daoText = document.getElementById("dao-text");
            if (daoBar) {
                daoBar.style.width = daoPct + "%";
                if (sect) daoBar.style.background = `linear-gradient(90deg, ${sect.color}88, ${sect.color})`;
            }
            if (daoText) {
                const daoLabel = sect ? (sect.daoDisplayName || "Дао") : "Дао";
                const daoPath = sect ? sect.daoPath : null;
                const rankNames = daoPath && typeof DAO_RANK_NAMES !== "undefined" && DAO_RANK_NAMES[daoPath] ? DAO_RANK_NAMES[daoPath] : null;
                const rankName = rankNames?.[game.daoLevel - 1];
                const requiredDao = game.getRequiredDaoLevel();
                const rankText = rankName ? ` «${rankName}»` : "";
                const memoryLimit = game.getDaoMemoryLimit();
                const remembers = game.daoLevel < memoryLimit && game.getDaoProgressRoom() > 0;
                daoText.textContent = `Путь секты · уровень ${game.daoLevel} · ${Math.floor(game.daoProgress)} / ${daoNeeded}${remembers ? " · ×1,5" : ""}`;
                daoText.title = `${daoLabel}${rankText}. Для прорыва нужен уровень Дао ${requiredDao}.`;

                // Описание уровня Дао под баром
                const daoDescEl = document.getElementById("dao-desc");
                if (daoDescEl) {
                    const levelDescsUI = daoPath && typeof DAO_LEVEL_DESCRIPTIONS !== "undefined" && DAO_LEVEL_DESCRIPTIONS[daoPath] ? DAO_LEVEL_DESCRIPTIONS[daoPath] : null;
                    const description = levelDescsUI?.[game.daoLevel - 1];
                    if (description) {
                        daoDescEl.textContent = description;
                        daoDescEl.title = description;
                        daoDescEl.style.display = "";
                    } else {
                        daoDescEl.textContent = sect.description;
                        daoDescEl.title = "Дао требуется для прорывов с Золотого Ядра. Подходящую тренировку подскажет секта.";
                        daoDescEl.style.display = "";
                    }
                }

                // Тултип Дао
                const activityNames = { dao: "Развитие духа", body: "Тренировка силы", fate: "Испытание судьбы" };
                const daoAct = sect.daoActivity;
                let actText;
                if (sect.id === "hidden_hermit") {
                    actText = "Любая тренировка, кроме медитации";
                } else if (Array.isArray(daoAct)) {
                    actText = daoAct.map(a => activityNames[a] || a).join(" / ");
                } else {
                    actText = activityNames[daoAct] || daoAct;
                }
                const daoSpeedMult = game.getDaoSpeedMultiplier();
                const daoPerYear = game.getDaoTrainingPerYear().toFixed(1);

                const tipDaoBar = document.getElementById("tip-dao-bar");
                if (tipDaoBar) {
                    let tip = `Дао развивает путь вашей секты. С Золотого Ядра для каждого прорыва нужен следующий уровень. Подходящая тренировка: ${actText} (+${daoPerYear} опыта пути/год)`;
                    if (daoSpeedMult > 1) tip += ` | Скорость: ×${daoSpeedMult.toFixed(2)}`;
                    if (remembers) tip += ` | Память Дао · рекорд прошлых жизней ${game.daoMemoryRecords[sect.id]}. Тренировка даёт на 50% больше опыта пути до уровня ${memoryLimit}. Бонус уже учтён.`;
                    if (sect.id === "moon_lake") tip += ` | Разбор артефакта даёт от ${DISASSEMBLE_DAO.common} до ${DISASSEMBLE_DAO.divine} опыта Дао по исходному качеству, пока есть место на шкале.`;
                    tipDaoBar.textContent = tip;
                }
            }
        } else {
            daoSection.style.display = "none";
        }
    }

    // Кнопки ци
    const btBtn = document.getElementById("btn-breakthrough");
    const tipBt = document.getElementById("tip-breakthrough");
    if (tipBt) {
        tipBt.textContent = game.gameOver ? "Жизнь завершена. Начните новый путь."
            : game.pendingRebirth ? "Выберите происхождение для нового пути."
            : game.realmIndex >= REALMS.length - 1 ? "Вы достигли последней ступени."
            : `Прорыв повышает ступень развития. Сначала накопите ${game.qiNeeded()} ци.${game.realmIndex >= 3 ? " Также нужен следующий уровень пути секты (Дао). При провале часть ци и опыта пути будет потеряна." : " До Золотого Ядра прорыв всегда успешен."}`;
        tipBt.style.display = "";
    }
    btBtn.disabled = !game.canBreakthrough();
    // Подсказка: нужно постижение Дао для смены реалма 3+
    if (game.canBreakthrough() && game.realmIndex >= 3) {
        if (!game.sect) {
            btBtn.disabled = true;
            if (tipBt) { tipBt.textContent = "С Золотого Ядра для прорыва нужен путь секты (Дао). Вступите в секту."; tipBt.style.display = ""; }
        } else {
            const requiredDao = game.getRequiredDaoLevel();
            if (game.daoLevel < requiredDao) {
                btBtn.disabled = true;
                if (tipBt) { tipBt.textContent = `Для прорыва развейте путь секты (Дао) до уровня ${requiredDao}. Сейчас: ${game.daoLevel}.`; tipBt.style.display = ""; }
            }
        }
    }
    // Бейдж "прорыв доступен" на табе Культивация
    const btBadge = document.getElementById("breakthrough-badge");
    if (btBadge) {
        btBadge.style.display = !btBtn.disabled ? "" : "none";
    }
    // === ПИЛЮЛИ (таблица) ===
    const pillTable = document.getElementById("pill-table");
    if (pillTable) {
        // Автоматическая очистка (Архиалхимик ★3)
        const autoRefinePerks = game.getActiveBodyPerks();
        let autoRefineHtml = "";
        if (autoRefinePerks.autoRefine) {
            const on = game._autoRefineEnabled !== false;
            autoRefineHtml = `<button class="btn btn-tiny ${on ? "btn-primary" : "btn-secondary"}" onclick="game._autoRefineEnabled = ${!on}; saveGame(); updateTickUI();" ${game.gameOver || game.pendingRebirth ? 'disabled' : ''} title="Каждый год автоматически превращает пилюли в более сильные. Расходует пилюли и пыль.">${on ? "\u2699 Автоочистка: включена" : "\u2699 Автоочистка: выключена"}</button>`;
        }

        const r2 = game.refinedPills || 0;
        const r3 = game.spiritualPills || 0;
        const r4 = game.heavenlyPills || 0;
        const rc = game.getRefineCount();
        const amount = [1, 10, 100].includes(Number(window.v2PillAmount)) ? Number(window.v2PillAmount) : 1;
        window.v2PillAmount = amount;

        // Эффекты одной пилюли. Бонусы и ограничения остаются в подробностях.
        const spiritual = game.getSpiritualPillEffect();
        const pillEffects = [];
        if (spiritual.qi > 0) pillEffects.push(`+${spiritual.qi} ци`);
        if (spiritual.dao > 0) pillEffects.push(game.formatDaoGain(spiritual.dao));
        if (spiritual.breakthroughBonus > 0) pillEffects.push(`+${Math.round(spiritual.breakthroughBonus * 100)} п.п. к шансу следующего прорыва (до +25)`);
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
            const qiFull = t.tier <= 2 && game.qi >= game.qiNeeded();
            const closedLife = !!(game.gameOver || game.pendingRebirth);
            const canUse = !closedLife && !qiFull && t.count >= amount && (t.tier !== 3 || spiritual.useful);
            const useLimit = closedLife ? "Жизнь завершена. "
                : qiFull ? "Ци полна. "
                : t.count < amount ? "Недостаточно пилюль. " : "";
            const useTip = `${useLimit}${tip}`;

            const dustHave = game.artifactDust || 0;
            const dustCost = t.refTier > 0 ? game.getRefineCost(t.refTier) * amount : 0;
            const neededPills = rc * amount;
            const req = t.refTier > 0 ? game.getRefineRequirement(t.refTier) : null;
            const canRefine = t.refTier > 0 && game.canRefinePill(t.refTier)
                && t.count >= neededPills && dustHave >= dustCost;
            const refineTip = t.refTier === 0 ? "Высшая пилюля."
                : `${neededPills} ${_plural(neededPills, "пилюля", "пилюли", "пилюль")}, ${dustCost} пыли${req ? `. Нужен ${req}` : ""}${closedLife ? ". Жизнь завершена" : ""}`;

            rows += `<div class="pill-row" title="${tip}">
                <span class="pill-name ${t.cls}">${t.name}</span>
                <span class="pill-effect" title="${tip}">${t.extra || `+${t.qi} ци`}</span>
                <span class="pill-use-btns"><button class="btn btn-tiny btn-pill ${t.cls}" onclick="game.usePillMulti(${t.tier},${amount});" ${canUse ? "" : "disabled"} title="${useTip}">Принять</button></span>
                <span class="pill-refine"><button class="btn btn-tiny btn-secondary" onclick="game.refinePillMulti(${t.refTier},${amount});" ${canRefine ? "" : "disabled"} title="${refineTip}">Очистить</button></span>
            </div>`;
        }
        const pillHtml = `<div class="v2-pill-toolbar"><label for="v2-pill-amount">Количество <select id="v2-pill-amount" onchange="window.v2PillAmount = Number(this.value); updateTickUI();">${[1, 10, 100].map(n => `<option value="${n}" ${amount === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>${autoRefineHtml}</div>` + rows;
        if (pillTable._renderedPillHTML !== pillHtml) {
            pillTable.innerHTML = pillHtml;
            pillTable._renderedPillHTML = pillHtml;
        }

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
    _updateV2BreakthroughRisk();
    window.updateV2Summary?.();
}

function _updateV2BreakthroughRisk() {
    const risk = document.getElementById("v2-breakthrough-risk");
    if (!risk) return;
    if (game.realmIndex < 3 || game.gameOver || game.pendingRebirth || game.realmIndex >= REALMS.length - 1) {
        risk.style.display = "none";
        return;
    }
    risk.style.display = "";
    const parts = [`Неудачный прорыв: рассеется ${Math.round((1 - game.getQiRetention()) * 100)}% ци и опыта Дао.`];
    if (game.realmIndex >= 7) parts.push(`Возможна потеря до ${game.realmIndex >= 10 ? 2 : 1} силы и духа.`);
    risk.textContent = parts.join(" ");
    risk.title = "";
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
    for (const techId of game.techniques) {
        const card = document.getElementById(`tech-card-${techId}`);
        if (!card) return; // вкладка не открыта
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
        // XP числа
        const nums = card.querySelector(".tech-xp-nums");
        if (nums) nums.textContent = `${Math.floor(currentXP)}/${neededXP}`;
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
            if (tipEl) tipEl.textContent = "Скорость обучения зависит от духа, техник, формаций, артефактов, секты и кармы. " + _techSpeedBreakdown(techId);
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
        tipRealm.textContent = `Ступень развития определяет силу, срок жизни и доступные возможности. ${_v2UpdateCopy(realm.desc)} Номер ступени: ${game.realmIndex}.`;
    }
    const charAge = game.characterAge();
    const maxAge = game.maxAge();
    const yearsEl = document.getElementById("years");
    const maxAgeEl = document.getElementById("max-age");
    yearsEl.textContent = charAge;
    maxAgeEl.textContent = maxAge === Infinity ? "\u221E" : maxAge;
    const ageRow = yearsEl.closest(".stat");
    const maxAgeRow = maxAgeEl.closest(".stat");
    const ageTip = "Когда возраст достигнет предела — тело не выдержит. Перерождение неизбежно";
    if (ageRow) ageRow.title = ageTip;
    if (maxAgeRow) maxAgeRow.title = ageTip;

    // Тултип предела жизни (источники)
    const tipLifespan = document.getElementById("tip-lifespan");
    if (tipLifespan) {
        const cur = REALMS[game.realmIndex].maxAge;
        if (cur === Infinity) {
            tipLifespan.textContent = "Бессмертие. Время больше не властно над вами.";
        } else {
            const prev = game.realmIndex > 0 ? REALMS[game.realmIndex - 1].maxAge : cur;
            const subFraction = game.subLevel / SUB_LEVELS;
            const base = Math.floor(prev + (cur - prev) * subFraction);
            const techLife = game.getTechBonus("lifespan");
            const artLife = game.getArtifactBonus("lifespan") * 0.01;
            const totalBonus = techLife + artLife;
            const parts = [`Базовый: ${base} лет`];
            if (techLife > 0) parts.push(`Техника: +${Math.round(techLife * 100)}%`);
            if (artLife > 0) parts.push(`Артефакт: +${Math.round(artLife * 100)}%`);
            if (totalBonus > 0) parts.push(`Итого: ${base} × ${(1 + totalBonus).toFixed(2)} = ${maxAge}`);
            tipLifespan.textContent = `Когда возраст достигнет ${maxAge} лет, эта жизнь закончится и станет доступно перерождение. ${parts.join(" | ")}`;
        }
    }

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

    // Тултипы статов
    const tipStr = document.getElementById("tip-strength");
    if (tipStr) {
        const strMult = game.getStrengthMultiplier();
        const cp = game.getCombatPower();
        const parts = [`База: ${game.strength}`];
        if (artStr > 0) parts.push(`Артефакт: +${artStr.toFixed(1)}`);
        parts.push(`Эффект: +${((strMult - 1) * 100).toFixed(0)}% ци`);
        parts.push(`Боевая мощь: ${cp}`);
        if (game.realmIndex >= 7) parts.push(game.realmIndex >= 10 ? "-2 при провале" : "-1 при провале");
        tipStr.textContent = "Сила ускоряет медитацию и помогает пережить опасные события и экспедиции. " + parts.join(" | ");
    }
    const tipSpi = document.getElementById("tip-spirit");
    if (tipSpi) {
        const spiMult = game.getSpiritBaseMultiplier();
        const techSpeed = (1 + game.spirit * 0.02);
        const parts = [`База: ${game.spirit}`];
        if (artSpi > 0) parts.push(`Артефакт: +${artSpi.toFixed(1)}`);
        parts.push(`Эффект: +${((spiMult - 1) * 100).toFixed(0)}% ци`);
        parts.push(`Обучение техник: ×${techSpeed.toFixed(2)}`);
        tipSpi.textContent = "Дух ускоряет накопление ци и обучение активных техник. " + parts.join(" | ");
    }
    const tipLuck = document.getElementById("tip-luck");
    if (tipLuck) {
        const rewardBonus = (game.getRewardLuckBonus() * 100).toFixed(1);
        const btBonus = (Math.sqrt(totalLuck) * 0.6).toFixed(1);
        const parts = [`База: ${game.luck}`];
        if (artLuck > 0) parts.push(`Артефакт: +${artLuck.toFixed(1)}`);
        if (formLuck > 0) parts.push(`Формация: +${formLuck.toFixed(0)}`);
        parts.push(`Награды: +${rewardBonus}% (предел +50%)`);
        parts.push(`Шанс прорыва: +${btBonus} процентных пунктов`);
        tipLuck.textContent = "Удача повышает шанс прорыва и улучшает награды. " + parts.join(" | ");
    }
    const tipCombat = document.getElementById("tip-combat");
    if (tipCombat) {
        const breakdown = game.getCombatPowerBreakdown();
        tipCombat.textContent = "Чем выше боевая мощь, тем безопаснее опасные события и экспедиции. " + breakdown.join(" | ");
    }

    // Награда за опасность
    const dangerRewardEl = document.getElementById("danger-reward");
    const dangerRewardRow = document.getElementById("danger-reward-row");
    const artDangerReward = game.getArtifactBonus("dangerReward") * 0.01;
    const sectDangerReward = game.getSectBonus("dangerReward");
    const formDangerReward = game.getFormationBonus("dangerReward");
    const bodyDangerReward = (game.getActiveBodyPerks().dangerReward || 0);
    const totalDangerReward = game.getDangerRewardBonus();
    if (dangerRewardEl) {
        dangerRewardEl.textContent = `+${Math.round(totalDangerReward * 100)}%`;
    }
    if (dangerRewardRow) {
        dangerRewardRow.style.display = totalDangerReward > 0 ? "" : "none";
    }
    const tipDangerReward = document.getElementById("tip-danger-reward");
    if (tipDangerReward) {
        const parts = [];
        if (artDangerReward > 0) parts.push(`Артефакт: +${Math.round(artDangerReward * 100)}%`);
        if (sectDangerReward > 0) parts.push(`Секта: +${Math.round(sectDangerReward * 100)}%`);
        if (formDangerReward > 0) parts.push(`Формация: +${Math.round(formDangerReward * 100)}%`);
        if (bodyDangerReward > 0) parts.push(`Тело: +${Math.round(bodyDangerReward * 100)}%`);
        parts.push("Предел бонуса: +300%");
        tipDangerReward.textContent = "Повышает награды из опасных событий и экспедиций. " + parts.join(" | ");
    }

    // Удержание ци
    const retentionEl = document.getElementById("qi-retention");
    if (retentionEl) {
        const ret = game.getQiRetention();
        retentionEl.textContent = `${Math.round(ret * 100)}%`;
    }
    const retRow = document.getElementById("retention-row");
    if (retRow) {
        const ret = game.getQiRetention();
        retRow.style.display = (game.realmIndex >= 3 || ret > 0) ? "" : "none";
    }
    const tipRet = document.getElementById("tip-retention");
    if (tipRet) {
        const ret = game.getQiRetention();
        const parts = [];
        const techRet = game.getTechBonus("qiRetention");
        const artRet = game.getArtifactBonus("qiRetention") * 0.01;
        const sectRet = game.getSectBonus("qiRetention");
        const bodyPerks = game.getActiveBodyPerks();
        const bodyRet = bodyPerks.retention || 0;
        if (techRet > 0) parts.push(`Техники: +${Math.round(techRet * 100)}%`);
        if (artRet > 0) parts.push(`Артефакт: +${Math.round(artRet * 100)}%`);
        if (sectRet > 0) parts.push(`Секта: +${Math.round(sectRet * 100)}%`);
        if (bodyRet > 0) parts.push(`Тело: +${Math.round(bodyRet * 100)}%`);
        tipRet.textContent = parts.length > 0
            ? `Сохраняет ${Math.round(ret * 100)}% ци и накопленного опыта пути секты при обычном провале прорыва. На высоких ступенях с тем же шансом защищает силу и дух от потери. ${parts.join(" | ")} (максимум 95%)`
            : "Сохраняет часть ци и опыта пути секты при обычном провале прорыва. На высоких ступенях с тем же шансом защищает силу и дух от потери. Максимум 95%. Источники: техники, артефакты, секта, тело.";
    }

    // Мастерство техник (скорость XP техник)
    const techSpeedRow = document.getElementById("tech-speed-row");
    const techSpeedVal = document.getElementById("tech-speed-value");
    const tipTechSpeed = document.getElementById("tip-tech-speed");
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
        if (tipTechSpeed) {
            const parts = [`Дух (${game.spirit}): +${Math.round(spiB * 100)}%`];
            if (formB > 0) parts.push(`Формация: +${Math.round(formB * 100)}%`);
            if (sectB > 0) parts.push(`Секта: +${Math.round(sectB * 100)}%`);
            if (artB > 0) parts.push(`Артефакт: +${Math.round(artB * 100)}%`);
            if (techB > 0) parts.push(`Техника: +${Math.round(techB * 100)}%`);
            if (karmaB > 0) parts.push(`Карма: +${Math.round(karmaB * 100)}%`);
            tipTechSpeed.textContent = `Активные техники быстрее получают опыт и повышают уровень. ${parts.join(" | ")}. Множители перемножаются; совпадение стихии корня и техники дополнительно ×1.5.`;
        }
    }

    // Скорость Дао
    const daoSpeedRow = document.getElementById("dao-speed-row");
    const daoSpeedVal = document.getElementById("dao-speed-value");
    const tipDaoSpeed = document.getElementById("tip-dao-speed");
    if (daoSpeedRow && daoSpeedVal) {
        const daoMult = game.getDaoSpeedMultiplier();
        const bonus = daoMult - 1;
        daoSpeedRow.style.display = (bonus > 0.001 && game.realmIndex >= 3 && game.sect) ? "" : "none";
        daoSpeedVal.textContent = `+${Math.round(bonus * 100)}%`;
        if (tipDaoSpeed && bonus > 0.001) {
            const parts = [];
            const techB = game.getTechBonus("daoSpeed");
            const artB = game.getArtifactBonus("daoSpeed") * 0.01;
            if (techB > 0) parts.push(`Техника: +${Math.round(techB * 100)}%`);
            if (artB > 0) parts.push(`Артефакт: +${Math.round(artB * 100)}%`);
            let milestoneB = 0;
            for (const mid of game.milestones) {
                const m = MILESTONES.find(x => x.id === mid);
                if (m && m.tier === "jade") milestoneB += 0.02;
                else if (m && m.tier === "secret") milestoneB += 0.05;
            }
            if (milestoneB > 0) parts.push(`Достижения: +${Math.round(milestoneB * 100)}%`);
            tipDaoSpeed.textContent = `Ускоряет рост пути секты от тренировок, заданий, походов и приключений. Дао нужно для прорывов с Золотого Ядра. ${parts.join(" | ")}`;
        }
    }

    document.getElementById("stones").textContent = game.stones;
    document.getElementById("pills").textContent = game.pills;
    const essEl = document.getElementById("dao-essence");
    if (essEl) essEl.textContent = game.daoEssence;
    const dustEl = document.getElementById("artifact-dust");
    if (dustEl) dustEl.textContent = game.artifactDust;
    const scrollEl = document.getElementById("dao-scrolls");
    if (scrollEl) scrollEl.textContent = game.daoScrolls || 0;

    // Тултип камней
    const tipStones = document.getElementById("tip-stones");
    if (tipStones) {
        tipStones.textContent = "Камни помогают усиливать культивацию: покупать уровни формаций, защищать артефакты при заточке, входить в экспедиции и выполнять задания секты.";
    }

    // Тело перерождения
    const bodyNameEl = document.getElementById("body-name");
    const tipBody = document.getElementById("tip-body");
    if (bodyNameEl) {
        const body = REBIRTH_BODIES.find(b => b.id === (game.prestige.lastBody || "peasant"));
        const ascLevel = game.getBodyAscensionLevel(game.prestige.lastBody || "peasant");
        const ascensions = BODY_ASCENSIONS[game.prestige.lastBody];
        const displayName = ascLevel > 0 && ascensions && ascensions[ascLevel - 1].name ? ascensions[ascLevel - 1].name : (body ? body.name : "Крестьянин");
        bodyNameEl.textContent = displayName + (ascLevel > 0 ? ` ★${ascLevel}` : "");
        bodyNameEl.style.color = body ? body.color : "#888";
        if (tipBody && body) {
            const ascension = ascLevel > 0 ? ascensions?.[ascLevel - 1] : null;
            const basePerk = body.perkDesc ? ` | Базовые особенности: ${_v2UpdateCopy(body.perkDesc)}` : "";
            const ascendedPerk = ascension
                ? ` | ★${ascLevel}: ${_v2UpdateCopy(ascension.desc)}. Указанные значения заменяют базовые.`
                : "";
            const gift = game.bodyLegacy?.trainingId && game.getLegacyTrainingMultiplier(game.bodyLegacy.trainingId) === 1
                ? "" : describeBodyLegacy(game.bodyLegacy);
            tipBody.textContent = `Тело задаёт особенности этой жизни. ${_v2UpdateCopy(body.description)}${basePerk}${ascendedPerk}${gift ? ` Наследство. ${gift}` : ""}`;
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
        tipRoot.innerHTML = `<div class="tip-flavor" style="border-color:${r.color}">Духовный корень определяет врождённые способности и скорость накопления ци. ${_v2UpdateCopy(r.description)}</div>${mods.length > 0 ? `<div class="tip-mods">${mods.join("")}</div>` : ""}`;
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
            let html = `<div class="tip-flavor" style="border-color:#888">Если стихия техники совпадает со стихией корня, её эффект усиливается на 25%, а обучение ускоряется на 50%.</div>`;
            html += `<div class="tip-mods">${elemParts.join(" ")}`;
            if (resonance > 0) html += ` <span class="tip-mod tip-mod-good">Резонанс: +${resonance * 12}% ци</span>`;
            html += `</div>`;
            tipElements.innerHTML = html;
        } else {
            tipElements.innerHTML = `<div class="tip-flavor" style="border-color:#666">Корень не связан с определённой стихией. У техник нет бонуса за совпадение стихии, но и нет стихийных ограничений.</div>`;
        }
    }

    // Тултип скорости ци
    const tipQiRate = document.getElementById("tip-qi-rate");
    if (tipQiRate && game.currentActivity === "meditation") {
        const parts = [];
        const base = 5 + game.realmIndex * 3;
        parts.push(`База: ${base}`);
        const spiMult = game.getSpiritBaseMultiplier();
        if (spiMult > 1) parts.push(`Дух: ×${spiMult.toFixed(2)}`);
        const meditationMult = game.getMeditationBoostMultiplier();
        if (meditationMult > 1) parts.push(`Усиление медитации: ×${meditationMult.toFixed(2)}`);
        if (!game.expedition && game.getAdventureMeditationMultiplier() > 1) parts.push("Чтение записей Юнь: ×2");
        const strMult = game.getStrengthMultiplier();
        if (strMult > 1) parts.push(`Сила: ×${strMult.toFixed(2)}`);
        const qiMult = game.getQiMultiplier();
        if (qiMult > 1) parts.push(`Корень, эпоха, мир и Просветление: ×${qiMult.toFixed(2)}`);
        const techMult = game.getTechQiMultiplier();
        if (techMult > 1) parts.push(`Техники: ×${techMult.toFixed(2)}`);
        const formMult = 1 + game.getFormationBonus("qi");
        if (formMult > 1) parts.push(`Формации: ×${formMult.toFixed(2)}`);
        const artMult = 1 + game.getArtifactBonus("qi") * 0.01;
        if (artMult > 1) parts.push(`Артефакт: ×${artMult.toFixed(2)}`);
        const sectMult = 1 + game.getSectBonus("qi");
        if (sectMult > 1) parts.push(`Секта: ×${sectMult.toFixed(2)}`);
        const karmaMult = game.getKarmaQiMultiplier();
        if (karmaMult > 1) parts.push(`Карма: ×${karmaMult.toFixed(2)}`);
        const elemMult = game.getElementalMultiplier();
        if (elemMult > 1) parts.push(`Совпадение стихий: ×${elemMult.toFixed(2)}`);
        tipQiRate.textContent = game.expedition ? "Медитация в походе не даёт ци. " + expeditionPracticeHint() : "Скорость пополнения ци при медитации. Множители перемножаются. " + parts.join(" | ");
    } else if (tipQiRate) {
        tipQiRate.textContent = "";
    }

    // Шанс прорыва + демон (раздельные тултипы)
    const btChanceText = document.getElementById("bt-chance-text");
    const demonEl = document.getElementById("demon-chance");
    const demonText = document.getElementById("demon-chance-text");
    const tipDemon = document.getElementById("tip-demon");
    if (btChanceText) {
        if (game.realmIndex >= 3) {
            const chance = game.getBreakthroughChance();
            const prep = game.getJadePreparation();
            btChanceText.textContent = `Успех прорыва: ${(chance * 100).toFixed(0)}%${prep.points ? " · Нефрит +" + prep.points + " п.п." : ""}`;
            btChanceText.style.color = chance >= 0.7 ? "#6aea8a" : chance >= 0.5 ? "#eebb44" : "#ee7a7a";

            const demonChance = game.getEffectiveDemonChance();
            if (demonEl && demonText && tipDemon) {
                demonEl.style.display = "";
                const realmLoss = game.getDemonRealmLoss();
                const rawChance = game.getDemonChance();
                const bodyPerks = game.getActiveBodyPerks();
                const flatRed = game.getDemonProtection();
                const demonPctLoss = bodyPerks.demonStatPct || 0;
                const statLoss = demonPctLoss > 0
                    ? `${Math.round(demonPctLoss * 100)}% силы, духа и удачи`
                    : `до ${Math.min(Math.floor(realmLoss * 1.5) + 1, 6)} силы, духа и удачи`;
                const threshold = game.getDemonThreshold();
                const daoPressure = Math.round(threshold * 100) - 65;
                const fmt = value => value > 0 && value < 0.001 ? "<0,1" : (Math.round(value * 1000) / 10).toLocaleString("ru-RU");
                const daoLoss = Math.min(game.daoLevel || 0, Math.max(0, realmLoss - 1));
                const realmWord = realmLoss === 1 ? "ступень" : "ступени";
                demonEl.classList.toggle("demon-safe", demonChance === 0);
                demonText.textContent = `Демон при провале: ${fmt(demonChance)}%`;
                const parts = [
                    `Внутренний демон проверяется только после неудачного прорыва. Сейчас шанс встречи при провале ${fmt(demonChance)}%, за всю попытку ${fmt((1 - chance) * demonChance)}%.`,
                    `Демон возможен, когда шанс успеха без пилюли ниже порога ${fmt(threshold)}%. Уровень Дао ${game.daoLevel || 0} повышает порог на ${daoPressure} п.п.; сейчас успех без пилюли ${fmt(game.getBreakthroughChance(false))}%. Чем ниже успех, тем выше базовый риск: ${fmt(rawChance)}% (максимум 80%). Снижение от тела, формаций и артефактов: ${fmt(flatRed)} п.п.`,
                    game.flags.demonFailsafeUsed ? "Защита первой встречи в этой жизни уже израсходована." : "Первая встреча в этой жизни автоматически отражается.",
                    `После защиты демон отбрасывает на ${realmLoss} ${realmWord}, обнуляет ци и возвращает на первый подуровень; потери характеристик: ${statLoss}.${daoLoss ? ` Дао: −${daoLoss} ур.` : ""} Откат может сократить предел жизни и снять лишние экипированные техники.`
                ];
                if (game.flags._pillBreakthroughBonus) parts.splice(2, 0, "Духовная пилюля повышает шанс успешного прорыва, но при провале уже израсходована и риск демона не снижает.");
                if (prep.points > 0) parts.push("Подготовка Нефрита помогает самому прорыву. Для проверки демона её бонус уже израсходован.");
                if (game.bodyLegacy?.combatPower > 0) parts.push("Когда риск демона появляется, наследие Сосуда добавляет к нему 5 п.п. до применения защиты и в пределах 80%.");
                if (game.flags.abyssDemonChoice === "accepted") {
                    parts.push("Демон принят. Риск после защиты снижен вдвое. Итоговая карма этой жизни уменьшится на 40%, даже после ухода из Культа.");
                } else if (game.sect?.id === "abyss_cult" && !game.flags.abyssDemonChoice) {
                    parts.push("После первой защиты Культ позволит один раз принять демона. Это отменит откат и вдвое снизит дальнейший риск ценой 40% кармы за жизнь.");
                }
                tipDemon.textContent = parts.join(" | ");
            } else if (demonEl) {
                demonEl.style.display = "none";
            }
        } else {
            btChanceText.textContent = "";
            if (demonEl) demonEl.style.display = "none";
        }
    }

    // Тултип шанса прорыва
    const tipBtChance = document.getElementById("tip-bt-chance");
    if (tipBtChance) {
        if (game.realmIndex >= 3) {
            const retention = game.getQiRetention();
            const parts = [`Вероятность перейти на следующий подуровень или ступень. При обычном провале теряется ${Math.round((1 - retention) * 100)}% ци и накопленного опыта пути секты; уровни Дао сохраняются.`];
            if (game.realmIndex >= 7) parts.push(`Также можно потерять ${game.realmIndex >= 10 ? 2 : 1} силы и духа; удержание ци даёт ${Math.round(retention * 100)}% шанс сохранить их`);
            let realmPenalty = 0;
            const mortalSteps = Math.min(game.realmIndex - 3, 7);
            if (mortalSteps > 0) realmPenalty += mortalSteps * 0.10;
            const immortalSteps = Math.max(0, game.realmIndex - 10);
            if (immortalSteps > 0) realmPenalty += immortalSteps * 0.15;
            realmPenalty += (game.subLevel - 1) * 0.025;
            const baseChance = 0.70 - realmPenalty;
            parts.push(`База: ${(baseChance * 100).toFixed(0)}%`);
            const totalLuck = game.luck + game.getFormationBonus("luck") + game.getArtifactBonus("luck");
            const luckB = Math.sqrt(totalLuck) * 0.006;
            if (luckB > 0.001) parts.push(`Удача: +${(luckB * 100).toFixed(1)}%`);
            const techB = game.getTechBonus("breakthroughBonus");
            if (techB > 0) parts.push(`Техники: +${(techB * 100).toFixed(1)}%`);
            const artB = game.getArtifactBonus("breakthroughBonus") * 0.01;
            if (artB > 0) parts.push(`Артефакт: +${(artB * 100).toFixed(1)}%`);
            const sectB = game.getSectBonus("breakthroughBonus");
            if (sectB > 0) parts.push(`Секта: +${(sectB * 100).toFixed(1)}%`);
            const formB = game.getFormationBonus("breakthroughBonus");
            if (formB > 0) parts.push(`Формация: +${(formB * 100).toFixed(1)}%`);
            const bodyPerks = game.getActiveBodyPerks();
            const bodyB = bodyPerks.breakthroughBonus || 0;
            if (bodyB > 0) parts.push(`Тело: +${(bodyB * 100).toFixed(1)}%`);
            const pillB = game.flags._pillBreakthroughBonus || 0;
            if (pillB > 0) parts.push(`Духовная пилюля: +${(pillB * 100).toFixed(0)} процентных пунктов на эту попытку`);
            const prep = game.getJadePreparation();
            if (prep.available) {
                parts.push(`Нефритовая Чистота · +${prep.points} п.п. за подготовку. Медитация с полной ци даёт +1 п.п. каждые 5 лет, до +10 п.п. Подготовка расходуется при попытке и пропадает при выходе из секты.`);
            }
            const techLuckB = game.getTechBonus("luck") * 0.01;
            if (techLuckB > 0) parts.push(`Удача техник: +${(techLuckB * 100).toFixed(2)}%`);
            if (game.flags.prophetic_dream) parts.push("Пророческий сон: +5%");
            parts.push(`Предел эпохи: ${(game.getEraBreakthroughCap() * 100).toFixed(0)}%`);
            tipBtChance.textContent = parts.join(" | ");
        } else {
            tipBtChance.textContent = "";
        }
    }

    // Подсказка на Махаяне — что делать дальше
    const btGuideEl = document.getElementById("breakthrough-guide");
    if (btGuideEl) {
        if (game.realmIndex >= 9 && !game.meetsRealmRequirement(10)) {
            const req = game.getRealmPrestigeRequirement(10);
            const totalKarma = game.prestige.karma + game._getTotalKarmaSpent();
            btGuideEl.style.display = "";
            btGuideEl.innerHTML = `
                <span class="guide-icon">\u26A0</span>
                Ступень «${REALMS[10].name}» требует перерождения!
                <br>Нужно ${req.rebirths} зачётных жизней (сейчас ${game.getQualifiedRebirths()}) и ${req.karma} кармы за всё время (сейчас ${totalKarma}).
                <br><em>Рассеять культивацию можно в сведениях о герое.</em>
            `;
        } else {
            btGuideEl.style.display = "none";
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
        tipEra.innerHTML = `<div class="tip-flavor" style="border-color:${era2.color}">Эпоха меняет скорость культивации, опасности и награды. ${era2.description}</div>${mods.length > 0 ? `<div class="tip-mods">${mods.join("")}</div>` : `<div class="tip-mods"><span class="tip-mod tip-mod-neutral">Без дополнительных эффектов</span></div>`}`;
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
            tipWE.innerHTML = `<div class="tip-flavor" style="border-color:${we.color}">Временное событие меняет условия развития. ${weDesc}</div><div class="tip-mods">${mods.join("")}</div>`;
        } else {
            tipWE.innerHTML = `<div class="tip-flavor" style="border-color:#6aea8a">Сейчас нет мирового события. Скорость развития, опасности и награды следуют обычным правилам эпохи.</div><div class="tip-mods"><span class="tip-mod tip-mod-neutral">Без дополнительных эффектов</span></div>`;
        }
    }

    // Техники badge — экипированные/слоты
    const techBadge = document.getElementById("tech-count");
    if (techBadge) techBadge.textContent = `${game.equippedTechniques.length}/${game.getMaxTechSlots()}`;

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
        btnRebirth.title = "Новая жизнь с сохранённой кармой и открытиями. Перерождение — новый виток пути.";
        if (showRebirth) {
            const _erPerks2 = game.getActiveBodyPerks();
            const earlyRebirthLevel = (game.prestige.karmaUpgrades.earlyRebirth || 0) + (_erPerks2.freeUpgradeLevel || 0);
            const minAge = 150 - earlyRebirthLevel * 10;
            const age = game.characterAge();
            if (age < minAge) {
                btnRebirth.textContent = "Рассеять культивацию";
                btnRebirth.title = `Доступно через ${minAge - age} ${_plural(minAge - age, "год", "года", "лет")}. Новая жизнь с сохранённой кармой и открытиями.`;
                btnRebirth.disabled = true;
            } else {
                const karmaPreview = game.calculateKarma(false);
                btnRebirth.textContent = `Рассеять культивацию (+${karmaPreview} кармы)`;
                btnRebirth.disabled = !!(game.gameOver || game.pendingRebirth);
            }
        }
    }
    const karmaDisplay = document.getElementById("karma-display");
    if (karmaDisplay) {
        const show = game.prestige.totalRebirths > 0 || game.prestige.karma > 0;
        karmaDisplay.style.display = show ? "" : "none";
        const karmaVal = document.getElementById("karma-value");
        if (karmaVal) {
            karmaVal.textContent = game.prestige.karma;
            const totalKarma = game.prestige.karma + (typeof game._getTotalKarmaSpent === "function" ? game._getTotalKarmaSpent() : 0);
            const karmaMult = typeof game.getKarmaQiMultiplier === "function" ? game.getKarmaQiMultiplier() : 1;
            const tipKarma = document.getElementById("tip-karma");
            if (tipKarma) {
                const parts = [`Свободная: ${game.prestige.karma}`, `Всего: ${totalKarma}`];
                parts.push(`Множитель ци: ×${karmaMult.toFixed(2)}`);
                // Бонус кармы от ачивок
                if (game.prestige.totalRebirths >= 1) {
                    const achBonus = game.getMilestoneKarma().percent;
                    if (achBonus > 0) parts.push(`Достижения: +${achBonus}% карма`);
                }
                tipKarma.textContent = "Карма сохраняется между жизнями. Ею покупают постоянные улучшения; вся накопленная карма также ускоряет медитацию. " + parts.join(" | ");
            }
        }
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
        if (canDepart) {
            expBadge.textContent = "!";
            expBadge.style.display = "";
            expBadge.style.color = "#6aea8a";
        } else {
            expBadge.style.display = "none";
        }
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
    }
    const artTabBtn = document.getElementById("tab-btn-artifacts");
    const hasArtifacts = game.artifacts.length > 0;
    if (artTabBtn) artTabBtn.style.display = hasArtifacts ? "" : "none";
    if (!hasArtifacts && document.getElementById("tab-artifacts")?.classList.contains("active")) {
        switchTab("cultivation");
    }
    const techTabBtn = document.getElementById("tab-btn-techniques");
    if (techTabBtn) techTabBtn.style.display = (game.techniques.length > 0) ? "" : "none";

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

    // Формации — со 2 ступени
    const formSection = document.getElementById("formations-section");
    const unlocked = game.prestige.unlockedFormations || [];
    const hasBuyableFormation = unlocked.some(fId => {
        const f = CULT_FORMATIONS.find(x => x.id === fId);
        if (!f || !f.sect) return false;
        const daoCap = (game.prestige.daoLevels && game.prestige.daoLevels[f.sect]) || 0;
        return daoCap > 0;
    });
    const hasFormations = hasBuyableFormation || (game.selectedFormations && game.selectedFormations.length > 0);
    if (formSection) formSection.style.display = hasFormations ? "" : "none";

    // Таблица пилюль — показать когда есть пилюли
    const pillTable = document.getElementById("pill-table");
    if (pillTable) pillTable.style.display = (game.pills > 0 || (game.refinedPills || 0) > 0 || (game.spiritualPills || 0) > 0 || (game.heavenlyPills || 0) > 0 || hasReborn) ? "" : "none";

    // Синхронизация кнопок скорости
    document.querySelectorAll(".debug-speed-btn").forEach(btn => {
        btn.classList.toggle("active", btn.textContent === `x${game.debugSpeed}`);
    });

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
    const bar = document.querySelector(".expedition-bar");
    const text = document.querySelector(".expedition-bar-text");
    if (!bar && !text) return;

    const progress = game.getExpeditionProgress();
    const timeLeft = game.getExpeditionTimeLeft();
    const pct = (progress * 100).toFixed(0);

    if (bar) bar.style.width = pct + "%";
    if (text) text.textContent = `${pct}% — осталось ${timeLeft} ${_plural(timeLeft, "год", "года", "лет")}`;
}

function _updateAdventureProgress() {
    game.activeAdventures.forEach((adventure, idx) => {
        if (adventure.awaitingChoice) return;
        const container = document.querySelector(`.adventure-progress-container[data-adv-idx="${idx}"]`);
        if (!container) return;

        const bar = container.querySelector(".adventure-progress-bar");
        const text = container.querySelector(".adventure-progress-text");
        const elapsed = game.years - adventure.stepStartYear;
        const pct = Math.min(100, (elapsed / adventure.stepDuration * 100)).toFixed(0);
        const timeLeft = Math.max(0, adventure.stepDuration - elapsed);

        if (bar) bar.style.width = pct + "%";
        if (text) text.textContent = `${pct}% — ${timeLeft} ${_plural(timeLeft, 'год', 'года', 'лет')}`;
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
        medInfo.title = game.expedition ? "Медитация в походе не даёт ци. " + expeditionPracticeHint() : `Накоплено ${Math.floor(game.qi)} из ${needed} ци. Скорость: +${game.qiPerSec()} ци/сек.`;
        if (medRow) medRow.title = game.expedition ? medInfo.title : "Накапливает ци для прорыва.";
        if (!game.expedition && game.getJadePreparation().available) {
            medInfo.title += " При полной ци каждые 5 лет медитации дают +1 п.п. к шансу ближайшего прорыва, до +10 п.п.";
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
