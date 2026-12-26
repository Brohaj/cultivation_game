// ============================================================
// UI/SECTS.JS — Таб секты: вступление, ранг, задания
// ============================================================

let _sectAnimLock = false;
let _sectLeaveConfirmVisible = false;
const _v2SectDetails = {};

function _v2SectTrainingText(sect) {
    if (sect.id === "hidden_hermit") return "Любая тренировка, кроме медитации.";
    const names = { meditation: "Медитация", body: "Тренировка силы", dao: "Развитие духа", fate: "Испытание судьбы" };
    const activities = Array.isArray(sect.daoActivity) ? sect.daoActivity : [sect.daoActivity];
    return activities.map(activity => names[activity] || activity).join(" или ") + ".";
}

function _v2SectOpen(key) {
    return _v2SectDetails[key] ? " open" : "";
}

function _sectSpecialty(sect) {
    if (sect.id === "hidden_hermit") {
        return "Запоминает уровни, освоенные практикой в этой школе. В следующих жизнях знакомая техника учится вдвое быстрее до сохранённого уровня, максимум до 4-го. Озарение в память не входит.";
    }
    if (sect.id === "jade_purity") {
        return "С Золотого Ядра медитируйте с полной ци. Каждые 5 лет дают +1 п.п. к шансу ближайшего прорыва, до +10 п.п.";
    }
    if (sect.id === CRIMSON_HUNT.sectId) {
        const cave = game.getLocationName(CRIMSON_HUNT.locationId);
        return `В царстве «${cave}» к обычному походу добавляется охота. За дополнительные годы в пути вы гарантированно получите артефакт при победе.`;
    }
    if (sect.id === "moon_lake") {
        return `С Золотого Ядра разбор даёт ${DISASSEMBLE_DAO.common}–${DISASSEMBLE_DAO.divine} опыта Дао по исходному качеству артефакта, пока есть место на шкале. Ранг главы навсегда открывает приоритет брони с долголетием при перерождении.`;
    }
    if (sect.id === "abyss_cult") {
        if (game.flags.abyssDemonChoice === "accepted") return "Вы приняли демона. До конца жизни риск встречи снижен вдвое. Демону достанется 40% итоговой кармы.";
        if (game.flags.abyssDemonChoice === "suppressed") return "Вы отвергли сделку. В этой жизни демон больше её не предложит.";
        return "Когда первая защита исчерпана, можно один раз принять демона. Вы избежите отката и вдвое снизите риск до конца жизни ценой 40% итоговой кармы.";
    }
    return "";
}

function _sectDaoMemory(sect) {
    const limit = game.getDaoMemoryLimit(sect.id);
    if (!limit || (game.sect?.id === sect.id && game.daoLevel >= limit)) return "";
    return `<p class="sect-training-hint">Память Дао · +50% опыта пути от тренировок до уровня ${limit}.</p>`;
}

function _sectLeaveAgeWarning() {
    const before = game.maxAge();
    const after = game.getMaxAgeAfterLeavingSect();
    if (!(after < before)) return "";
    const risk = game.characterAge() >= after
        ? " Вы уже достигли этого предела. Без дополнительного долголетия вы умрёте в следующем году." : "";
    return `<p class="inline-confirm-warning">Предел жизни снизится с ${before} до ${after} лет.${risk}</p>`;
}

function updateSectRankBar() {
    const fill = document.getElementById("sect-rank-bar-fill");
    const pctEl = document.getElementById("sect-rank-bar-pct");
    if (!fill || !pctEl || !game.sect) return;
    const ranks = getSectRanks(game.sect.id);
    const rankIdx = game.getSectRankIndex();
    const rank = ranks[rankIdx];
    const nextRank = ranks[rankIdx + 1];
    if (!nextRank) return;
    const pct = Math.min(100, ((game.sect.contribution - rank.contribution) / (nextRank.contribution - rank.contribution)) * 100);
    fill.style.width = pct + "%";
    pctEl.textContent = pct.toFixed(0) + "%";
}

function renderSects() {
    if (deferUIRender(renderSects)) return;
    const container = document.getElementById("sects-list");
    if (!container) return;
    container.classList.add("v2-sect-screen");
    container.classList.toggle("v2-sect-member", !!game.sect);
    // Не перерисовывать пока идёт анимация завершения/повышения
    if (_sectAnimLock || container.querySelector(".sect-rankup-overlay")) return;
    container.querySelectorAll("details[data-sect-detail]").forEach(detail => {
        _v2SectDetails[detail.dataset.sectDetail] = detail.open;
    });
    const existingDisciplesSection = container.querySelector("#disciples-section");
    // Не отрываем поле суммы от DOM на тике, иначе теряются фокус и ввод.
    const donationPanel = container.querySelector(".sect-donations");
    if (game.sect && donationPanel?._sect === game.sect) container.querySelector(".v2-sect-main")?.remove();
    else container.innerHTML = "";

    if (!game.sect) {
        _sectLeaveConfirmVisible = false;
        // Выбор секты
        container.innerHTML = "<h3>Выберите секту</h3>";
        const desc = document.createElement("p");
        desc.className = "empty-msg";
        desc.textContent = "Каждая секта хранит свой путь, техники и формации.";
        container.appendChild(desc);

        const grid = document.createElement("div");
        grid.className = "sect-grid";

        for (const sect of SECTS) {
            const canJoin = game.canJoinSect(sect.id);
            const card = document.createElement("div");
            card.className = `sect-card ${canJoin ? "" : "sect-locked"}`;
            card.style.borderColor = canJoin ? sect.color : "#333";

            // Требования
            const req = sect.requirement;
            let reqText = [];
            const bodyRealmAccess = game.getActiveBodyPerks().sectFromRealm0;
            if (req.realm) reqText.push(bodyRealmAccess ? "Доступ по происхождению ✓"
                : `${REALMS[req.realm].name}+ ${game.realmIndex >= req.realm ? "✓" : "✗"}`);
            if (req.milestone) {
                const msObj = MILESTONES.find(m => m.id === req.milestone);
                const msName = msObj ? msObj.name : req.milestone;
                reqText.push(`Достижение: ${msName} ${game.milestones.includes(req.milestone) ? "✓" : "✗"}`);
            }
            if (req.rebirths) reqText.push(`Перерождений: ${req.rebirths}+ ${game.prestige.totalRebirths >= req.rebirths ? "✓" : "✗"}`);

            // Бонусы (из dao)
            const bonusNames = {
                qi: "Накопление ци", combatPower: "Боевая мощь",
                breakthroughBonus: "Шанс прорыва", dangerReward: "Награды за опасность",
                pillEffect: "Эффект пилюль", qiRetention: "Удержание ци",
                techXpSpeed: "Обучение техник", statXpSpeed: "Усиление медитации",
                karmaMultiplier: "Карма", disassembleBonus: "Разбор артефактов",
                expeditionProgressReduction: "Походы до углубления царств"
            };
            const bonusParts = [];
            if (sect.dao) {
                for (const [k, v] of Object.entries(sect.dao)) {
                    if (k === "expeditionProgressReduction") {
                        bonusParts.push(`−${Math.round(v.min * 100)}% ${bonusNames[k]}`);
                    } else if (k === "karmaMultiplier") {
                        bonusParts.push(`x${v.min.toFixed(2)} -> x${v.max.toFixed(2)} ${bonusNames[k] || k}`);
                    } else {
                        bonusParts.push(`${v.min > 0 ? "+" : ""}${Math.round(v.min * 100)}% -> ${v.max > 0 ? "+" : ""}${Math.round(v.max * 100)}% ${bonusNames[k] || k}`);
                    }
                }
            }

            // Стихия секты совпадает со стихией её техник: корень усиливает именно их.
            const elemObj = sect.element ? ELEMENTS.find(e => e.id === sect.element) : null;
            const elemText = elemObj ? elemObj.name : "без привязки";
            const hasAffinity = sect.element && game.spiritualRoot && game.spiritualRoot.elements && game.spiritualRoot.elements.includes(sect.element);
            const affinityText = !sect.element ? "" : hasAffinity
                ? ' <span class="v2-muted">· корень усиливает техники секты на 25%</span>'
                : ' <span class="v2-muted">· техники секты без бонуса корня</span>';

            const diffNames = { easy: "Лёгкая", medium: "Средняя", hard: "Сложная", very_hard: "Очень сложная" };
            const diffColors = { easy: "#6aea8a", medium: "#eebb44", hard: "#ee7a7a", very_hard: "#cc4a3a" };
            const daoPathText = sect.daoDisplayName || "";
            const specialty = _sectSpecialty(sect);
            card.innerHTML = `
                ${renderSceneryImage(getSectScenery(sect.id), 'sect-scenery')}
                <div class="sect-name" style="color:${sect.color}">${sect.name}</div>
                <div class="sect-path">${sect.path === "righteous" ? "Праведный" : sect.path === "combat" ? "Боевой" : sect.path === "alchemy" ? "Алхимический" : sect.path === "demonic" ? "Демонический" : "Отшельнический"} путь <span style="color:${diffColors[sect.difficulty] || '#aaa'}" title="В сложных сектах нужно больше вклада для повышения ранга">(${diffNames[sect.difficulty] || sect.difficulty})</span></div>
                ${daoPathText ? `<div class="sect-dao-path">Путь секты: ${daoPathText}</div>` : ""}
                ${specialty ? `<p class="sect-specialty">${specialty}</p>` : ""}
                <p class="sect-training-hint">Тренировка пути: ${_v2SectTrainingText(sect)}</p>
                ${_sectDaoMemory(sect)}
                <div class="sect-bonuses">Основные бонусы: ${Object.keys(sect.dao || {}).map(key => bonusNames[key] || key).join(", ")}</div>
                <details class="v2-details" data-sect-detail="sect-${sect.id}"${_v2SectOpen(`sect-${sect.id}`)}><summary>Бонусы и история секты</summary>
                <div class="sect-element">Стихия: ${elemObj ? `<span style="color:${elemObj.color}">${elemObj.icon} ${elemText}</span>` : elemText}${affinityText}</div>
                <div class="sect-desc">${game.getCurrentEra().id === "desolation" ? sect.desolation : sect.description}</div>
                <div class="sect-bonuses">От начального пути до 5-го уровня: ${bonusParts.join(" | ")}</div>
                </details>
                <div class="sect-req">Для вступления: ${reqText.length ? reqText.join(" | ") : "доступно сразу"}</div>
                ${canJoin
                    ? `<button class="btn btn-small btn-primary" onclick="joinSectUI('${sect.id}')">Вступить</button>`
                    : `<span class="sect-locked-text">Недоступно</span>`
                }
            `;
            grid.appendChild(card);
        }
        container.appendChild(grid);
    } else {
        const sect = SECTS.find(s => s.id === game.sect.id);
        if (sect) _renderV2SectMember(container, sect, existingDisciplesSection);
    }
}

const _v2SectMissionTitles = {
    gather_stones: "Камни для секты", slay_beast: "Зверь у границ", meditate_count: "Совместная медитация",
    donate_stones_alchemy: "Алхимический зал", purify_qi: "Священный исток", arena_challenge: "Арена Тысячи Клинков",
    brew_elixir: "Эликсир для палаты", devour_essence: "Подношение Бездне", dark_ritual: "Тёмный ритуал",
    donate_dust: "Материалы для мастеров", donate_essence: "Сосуд эссенции", gather_pills: "Запас пилюль",
    prove_strength: "Испытание силы", prove_spirit: "Испытание духа", perform_breakthroughs: "Новый рубеж",
    relic_hunt: "Охота за реликвией", treasure_expedition: "Забытая сокровищница", sect_armory: "Арсенал секты",
    elder_trial_strength: "Испытание старейшин", elder_trial_spirit: "Совет старейшин", elder_offering: "Подношение старейшинам",
    hall_master_treasury: "Стражи сокровищницы", hall_master_artifact: "Древний артефакт", hall_master_wisdom: "Закрытый совет",
    deep_meditation: "Тишина отшельников", dao_comprehension: "Фрагмент Великого Дао", gather_herbs: "Травы для лекарей",
    donate_pills_sect: "Лекарственная палата",
};

function _v2SectResource(text, kind) {
    return `<span class="v2-resource-${kind}">${text}</span>`;
}

function _v2SectRequirements(mission) {
    const checks = mission.check || {};
    const values = {
        combatPower: ["Боевая мощь", game.getCombatPower()],
        strength: ["Сила", game.strength + game.getArtifactBonus("strength")],
        spirit: ["Дух", game.spirit + game.getArtifactBonus("spirit")],
        luck: ["Удача", game.luck + game.getArtifactBonus("luck") + game.getFormationBonus("luck")],
        breakthroughs: ["Прорывы", game.totalBreakthroughs - (mission.breakthroughsAtStart || 0),
            "Засчитываются успешные прорывы после получения поручения, в том числе на следующий подуровень."],
        combatExpeditions: ["Успешные боевые походы", (game.flags.combatExpeditionsCompleted || 0) - (mission.combatExpeditionsAtStart || 0),
            "После получения поручения вернитесь с победой из Пещеры, Руин или другого опасного царства. Подойдут и обычный поход, и охота, даже при нулевом риске. Обычный Лес и Аукцион не подходят."],
        meditationYears: ["Медитация, лет", game.meditationYears - (mission.meditationYearsAtStart || 0)],
        pillsDonated: ["Пожертвовано пилюль", (game.flags.pillsDonated || 0) - (mission.pillsDonatedAtStart || 0)],
    };
    return Object.entries(values).filter(([key]) => checks[key]).map(([key, [label, value, hint]]) =>
        `<span class="${value >= checks[key] ? "sect-check-ready" : "sect-check-pending"}" title="${hint || label + ": требуется не менее " + checks[key]}">${label} ${Number(value.toFixed(1))} / ${checks[key]}</span>`
    ).join(" · ");
}

function _v2SectPillDonationAction(index) {
    const remaining = game.getSectPillDonationRemaining(index);
    const donation = remaining > 0 ? game.getSectDonationPreview("pills", remaining) : null;
    const ready = remaining !== null && !game.gameOver && !game.pendingRebirth
        && game.pills >= remaining
        && !(typeof game.isDiscipleSlotBlocked === "function" && game.isDiscipleSlotBlocked(index));
    return {
        ready, donation,
        label: remaining === null ? "Недоступно" : remaining === 0 ? "Завершить" : `Пожертвовать ${remaining}`,
        title: remaining === null ? "Поручение недоступно" : remaining === 0
            ? "Получить награду за уже сделанное пожертвование"
            : game.pills < remaining
                ? `Требуется ${remaining} ${_plural(remaining, "пилюля", "пилюли", "пилюль")} (есть ${game.pills})`
                : `Сдать ${remaining} ${_plural(remaining, "пилюлю", "пилюли", "пилюль")} и сразу получить награду за поручение.`
                    + (donation?.mission ? " " + _sectDonationSummary("pills", remaining, donation) : "")
    };
}

function _renderV2SectMember(container, sect, existingDisciplesSection) {
    const main = document.createElement("div");
    main.className = "v2-sect-main";
    const donationPanel = container.querySelector(".sect-donations");
    if (donationPanel) container.insertBefore(main, donationPanel);
    else container.appendChild(main);
    const rank = game.getCurrentSectRank();
    const nextRank = game.getNextSectRank();
    const specialty = _sectSpecialty(sect);
    const header = document.createElement("div");
    header.className = "sect-active-header";
    header.innerHTML = `${renderSceneryImage(getSectScenery(sect.id), 'sect-scenery')}<div class="sect-title-line"><div class="sect-name" style="color:${sect.color}">${sect.name}</div><span class="sect-rank-name">${rank.name}</span></div>
        <p class="sect-lore-prose">${game.getCurrentEra().id === "desolation" ? sect.desolation : sect.description}</p>
        ${specialty ? `<p class="sect-training-hint">${specialty}</p>` : ""}
        ${_sectDaoMemory(sect)}
        <div class="sect-rank-info"><span class="sect-contribution" title="Вклад за поручения и пожертвования">Вклад ${game.sect.contribution}</span>
        ${nextRank ? `<span class="sect-next-rank">${nextRank.name}: ${Math.max(0, nextRank.contribution - game.sect.contribution)} вклада${nextRank.realmReq > 0 ? ` · ${REALMS[nextRank.realmReq]?.name || "Ступень " + nextRank.realmReq} ${game.realmIndex >= nextRank.realmReq ? "✓" : "✗"}` : ""}</span>` : '<span class="sect-max-rank">Высший ранг</span>'}</div>`;
    main.appendChild(header);
    if (nextRank) {
        const pct = Math.min(100, ((game.sect.contribution - rank.contribution) / (nextRank.contribution - rank.contribution)) * 100);
        const bar = document.createElement("div");
        bar.className = "sect-rank-bar-container";
        bar.innerHTML = `<div class="sect-rank-bar" id="sect-rank-bar-fill" style="width:${pct}%"></div><span class="sect-rank-bar-text" id="sect-rank-bar-pct">${pct.toFixed(0)}%</span>`;
        main.appendChild(bar);
    }

    const bonusNames = {
        qi: "Ци", combatPower: "Боевая мощь", breakthroughBonus: "Шанс прорыва", dangerReward: "Награды за опасность",
        pillEffect: "Пилюли", qiRetention: "Сохранение ци", techXpSpeed: "Обучение", statXpSpeed: "Медитация",
        karmaMultiplier: "Карма", disassembleBonus: "Разбор",
        expeditionProgressReduction: "Походы до углубления",
    };
    const bonusParts = Object.keys(sect.dao || {}).map(key => {
        const value = game.getSectBonus(key);
        const amount = key === "expeditionProgressReduction" ? `−${Number((value * 100).toFixed(1))}%`
            : key === "karmaMultiplier" ? `×${Number(value.toFixed(2))}`
            : `${value >= 0 ? "+" : ""}${Number((value * 100).toFixed(1))}%`;
        const resource = key === "pillEffect" ? " v2-resource-pills" : "";
        return `<span class="sect-bonus-item${resource}${value < 0 ? " sect-bonus-negative" : ""}">${bonusNames[key] || key} ${amount}</span>`;
    });
    const bonuses = document.createElement("div");
    bonuses.className = "sect-active-bonuses";
    const daoDescriptions = typeof DAO_LEVEL_DESCRIPTIONS !== "undefined" ? DAO_LEVEL_DESCRIPTIONS[sect.daoPath] : null;
    const daoLore = daoDescriptions?.[game.daoLevel - 1];
    bonuses.innerHTML = `<div class="sect-path-line"><h4>${sect.daoDisplayName || "Путь секты"} · ${game.daoLevel}</h4></div>${daoLore ? `<p class="sect-path-lore">${daoLore}</p>` : ""}<div class="sect-bonus-list">${bonusParts.join("")}</div>`;
    main.appendChild(bonuses);

    // Карточки и их анимация живут между обновлениями остальных частей секты.
    const disciples = existingDisciplesSection || document.createElement("section");
    disciples.id = "disciples-section";
    disciples.className = "disciples-section";
    main.appendChild(disciples);
    if (typeof renderDisciples === "function") renderDisciples();

    const missions = document.createElement("div");
    missions.className = "sect-mission-section sect-missions";
    missions.dataset.daoRoom = String(game.getDaoProgressRoom() > 0);
    missions.innerHTML = `<div class="sect-section-line"><h4>Поручения</h4><span>Новое через ${game.getSectMissionCooldown()} ${_plural(game.getSectMissionCooldown(), "год", "года", "лет")}</span></div>`;
    if (!game.sectMissions.length) missions.innerHTML += `<p class="empty-msg">${game.sectMissionTimer > 0 ? `Поручения появятся через ${game.sectMissionTimer} ${_plural(game.sectMissionTimer, "год", "года", "лет")}.` : "Поручений пока нет."}</p>`;
    for (let i = 0; i < game.sectMissions.length; i++) {
        const mission = game.sectMissions[i] || {};
        const card = document.createElement("div");
        card.className = "sect-mission-card";
        card.dataset.index = i;
        if (mission.cooldown > 0 || !mission.reward) {
            card.classList.add("sect-mission-cooldown");
            card.innerHTML = `<div class="sect-mission-main"><div class="sect-mission-text">Старейшины готовят поручение</div><div class="sect-mission-desc">${mission.cooldown > 0 ? `Через ${mission.cooldown} ${_plural(mission.cooldown, "год", "года", "лет")}` : "Старейшины подбирают новое поручение."}</div></div><div class="sect-mission-action"><button class="btn btn-small btn-secondary" disabled>Ожидание</button></div>`;
            missions.appendChild(card);
            continue;
        }
        const autoDonation = mission.templateId === "donate_pills_sect";
        const donationAction = autoDonation ? _v2SectPillDonationAction(i) : null;
        const canComplete = game.canCompleteSectMission(i);
        const costs = [];
        const resourceNames = { stones: ["камень", "камня", "камней"], pills: ["пилюля", "пилюли", "пилюль"], dust: ["пыли", "пыли", "пыли"], essence: ["эссенции", "эссенции", "эссенции"] };
        for (const [key, amount] of Object.entries(mission.cost || {})) {
            if (amount) costs.push(_v2SectResource(`${amount} ${resourceNames[key] ? _plural(amount, ...resourceNames[key]) : key}`, key));
        }
        // Сначала сдача, затем поручение уже с новым рангом. В прогнозе
        // множители ранга и происхождения к вкладу поручения уже применены.
        const donation = donationAction?.donation;
        const reward = donation?.mission || game.getSectMissionReward(mission) || {};
        const rewards = [];
        if (reward.contribution) {
            const contribution = donation?.mission ? reward.contribution : game.getSectMissionContribution(reward.contribution);
            rewards.push(`<span title="Вклад с учётом ранга и происхождения">+${contribution} вклада</span>`);
        }
        if (reward.stones) rewards.push(_v2SectResource(`+${reward.stones} ${_plural(reward.stones, "камень", "камня", "камней")}`, "stones"));
        if (reward.pills) rewards.push(_v2SectResource(`+${reward.pills} ${_plural(reward.pills, "пилюля", "пилюли", "пилюль")}`, "pills"));
        if (reward.daoScroll) rewards.push(_v2SectResource(`+${reward.daoScroll} ${_plural(reward.daoScroll, "свиток", "свитка", "свитков")}`, "scrolls"));
        const artifact = game.getSectMissionArtifactReward(mission);
        if (artifact) {
            const chance = artifact.firstReward ? "гарантирован" : `${Math.round(artifact.chance * 100)}%`;
            rewards.push(`<span class="art-tier-${artifact.tier}">${ARTIFACT_TIERS[artifact.tier]?.name || artifact.tier} артефакт · ${game.hasArtifactSpace() ? chance : "нет места"}</span>`);
        }
        if (missions.dataset.daoRoom === "true") rewards.push('<span class="v2-resource-dao">+опыт Дао</span>');
        const extra = donation?.mission ? _sectDonationRewards(donation) : "";
        const requirements = _v2SectRequirements(mission);
        const title = mission.check?.combatExpeditions ? "Поход в опасное царство"
            : _v2SectMissionTitles[mission.templateId] || mission.text || "Поручение секты";
        const councilText = SECT_COUNCIL_STORIES[sect.id]?.[mission.templateId]?.text;
        card.innerHTML = `<div class="sect-mission-main"><div class="sect-mission-text">${title}</div>
            ${councilText ? `<div class="sect-mission-desc">${councilText}</div>` : ""}
            ${requirements || costs.length ? `<div class="sect-mission-desc">${requirements}${requirements && costs.length ? " · " : ""}${costs.length ? `Цена: ${costs.join(", ")}` : ""}</div>` : ""}
            <div class="sect-mission-reward">${extra ? `За сдачу · ${extra}<br>За поручение · ` : ""}${rewards.join(" · ")}</div></div>
            <div class="sect-mission-action">${autoDonation ? `<button class="btn btn-small ${donationAction.ready ? "btn-primary" : "btn-secondary"}" onclick="game.donatePillsForMission(${i})" title="${donationAction.title}" ${donationAction.ready ? "" : "disabled"}>${donationAction.label}</button>` : `<button class="btn btn-small ${canComplete ? "btn-primary" : "btn-secondary"}" onclick="completeSectMissionUI(${i})" ${canComplete ? "" : "disabled"}>${canComplete ? "Выполнить" : "Не готово"}</button>`}</div>`;
        missions.appendChild(card);
    }
    main.appendChild(missions);

    _renderSectDonations(container, donationPanel);

    const leave = document.createElement("div");
    leave.className = "sect-leave";
    const closedLife = game.gameOver || game.pendingRebirth;
    leave.innerHTML = `<button class="btn btn-small btn-danger-btn" id="btn-leave-sect" onclick="showLeaveSectConfirm()" style="display:${_sectLeaveConfirmVisible ? "none" : ""}" ${closedLife ? "disabled" : ""}>Покинуть секту</button>
        <div id="leave-sect-confirm" class="inline-confirm-panel" style="display:${_sectLeaveConfirmVisible ? "block" : "none"}"><p class="inline-confirm-warning">Покинуть школу «${sect.name}»?</p>
        ${_sectLeaveAgeWarning()}
        ${game.getJadePreparation().ticks ? '<p class="inline-confirm-warning">Накопленная подготовка к прорыву исчезнет.</p>' : ''}
        <p class="inline-confirm-detail">Вклад и ранг обнулятся. Вы потеряете техники секты вместе с их улучшениями. Активный путь начнётся с нуля. Достигнутый уровень останется в истории, открытые формации сохранятся.${typeof getDiscipleLeaveWarning === "function" ? _discipleEscape(getDiscipleLeaveWarning()) : ""}</p><div class="inline-confirm-actions"><button class="btn btn-small btn-danger-btn" onclick="confirmLeaveSect()" ${closedLife ? "disabled" : ""}>Покинуть</button><button class="btn btn-small btn-secondary" onclick="cancelLeaveSect()">Отмена</button></div></div>`;
    main.appendChild(leave);
}

function _renderSectDonations(container, existing) {
    const panel = existing || document.createElement("section");
    const names = { pills: "Пилюли", stones: "Камни", essence: "Эссенция", dust: "Пыль" };
    const showStones = !!game.getSectDonationTerms("stones");
    if (!existing) {
        panel.className = "sect-donations";
        panel._sect = game.sect;
        panel.innerHTML = `<h4>Пожертвования</h4>
            <select class="sect-donate-resource" aria-label="Ресурс для пожертвования"></select>
            <div class="sect-donate-amount">
                <input type="number" inputmode="numeric" aria-label="Сколько пожертвовать" aria-describedby="sect-donation-preview">
                <button type="button" class="btn btn-small btn-secondary sect-donate-target" title="Подставить минимальную сумму до следующего ранга">До ранга</button>
            </div>
            <p class="sect-donate-stock"></p>
            <div id="sect-donation-preview" aria-live="polite"></div>
            <button type="button" class="btn btn-small btn-primary sect-donate-submit">Пожертвовать</button>`;
        container.appendChild(panel);
    }
    const select = panel.querySelector("select");
    const input = panel.querySelector("input");
    if (!select || !input) return;
    if (panel._showStones !== showStones) {
        const previous = select.value;
        select.innerHTML = Object.entries(names).filter(([key]) => key !== "stones" || showStones)
            .map(([key, name]) => `<option value="${key}">${name}</option>`).join("");
        panel._showStones = showStones;
        if (previous && game.getSectDonationTerms(previous)) select.value = previous;
        else {
            panel._target = null;
            input.value = previous ? "" : game.getSectDonationTerms(select.value).initial;
        }
    }
    if (!existing) {
        select.onchange = () => {
            panel._target = null;
            input.value = game.getSectDonationTerms(select.value)?.initial ?? "";
            _updateSectDonation(panel);
        };
        input.oninput = () => {
            panel._target = null;
            _updateSectDonation(panel);
        };
        panel.querySelector(".sect-donate-target").onclick = () => {
            panel._target = game.getNextSectRank()?.id;
            _updateSectDonation(panel);
        };
        panel.querySelector(".sect-donate-submit").onclick = () => {
            const amount = input.valueAsNumber;
            // Не списывать прежний расчёт, если вклад изменился между нажатием и отпусканием.
            if (!_updateSectDonation(panel) || amount !== input.valueAsNumber) return;
            const methods = { pills: "donatePills", stones: "donateStones", essence: "donateEssence", dust: "donateDust" };
            if (game[methods[select.value]](amount)) renderSects();
        };
    }
    _updateSectDonation(panel);
}

function _sectDonationRewards(quote, mission = null) {
    const gain = quote.contribution + (mission?.contribution || 0);
    const stones = quote.stones + (mission?.stones || 0);
    const rewards = [];
    if (!quote.maxed) rewards.push(`Вклад +${gain}`);
    if (stones) rewards.push(`+${stones} ${_plural(stones, "камень", "камня", "камней")}`);
    if (quote.essence) rewards.push(`+${quote.essence} эссенции`);
    if (mission?.pills) rewards.push(`+${mission.pills} ${_plural(mission.pills, "пилюля", "пилюли", "пилюль")}`);
    if (quote.chance) rewards.push(quote.rolls
        ? `свиток Воли Дао · ${quote.rolls} × ${quote.chance * 100}%`
        : "без свитка (нужно 10)");
    return rewards.join(", ") || "нет награды";
}

function _sectDonationSummary(resource, amount, quote) {
    const units = { pills: _plural(amount, "пилюля", "пилюли", "пилюль"), stones: _plural(amount, "камень", "камня", "камней"), essence: "эссенции", dust: "пыли" };
    return `−${amount} ${units[resource]} → ${_sectDonationRewards(quote, quote.mission)}`;
}

function _updateSectDonation(panel) {
    if (!game.sect || panel._sect !== game.sect) return false;
    const select = panel.querySelector("select");
    const resource = select.value;
    const terms = game.getSectDonationTerms(resource);
    if (!terms) return false;
    const input = panel.querySelector("input");
    const target = panel.querySelector(".sect-donate-target");
    const submit = panel.querySelector(".sect-donate-submit");
    const next = game.getNextSectRank();
    const required = game.getSectDonationToRank(resource);
    const closed = !!(game.gameOver || game.pendingRebirth);
    const step = terms.maxed && terms.chance ? 10 : 1;
    input.min = input.step = step;
    select.disabled = input.disabled = closed;
    target.hidden = !next || terms.maxed;
    target.disabled = closed || !required;
    if (panel._target) {
        if (panel._target === next?.id && required) input.value = required;
        else {
            panel._target = null;
            input.value = "";
        }
    }
    const amount = input.valueAsNumber;
    const quote = amount % step === 0 && game.getSectDonationPreview(resource, amount);
    panel.querySelector(".sect-donate-stock").textContent = `В наличии ${terms.available}`;
    const details = [];
    if (!quote) {
        if (!input.value) details.push("Укажите сумму пожертвования.");
        else if (step === 10) details.push("Введите количество, кратное 10.");
        else if (resource === "stones" && Number.isSafeInteger(amount) && amount > 0) details.push("Этого недостаточно для единицы вклада.");
        else details.push("Введите целое положительное число.");
    } else {
        details.push(_sectDonationSummary(resource, amount, quote));
        if (quote.mission) details.push(game.getDaoProgressRoom() > 0
            ? "Награда за поручение учтена. Также вы получите опыт Дао."
            : "Награда за поручение учтена.");
        if (required && amount > required) details.push(`До ранга хватит ${required}.`);
        if (amount > terms.available) details.push(`Не хватает ${amount - terms.available}.`);
    }
    if (next && game.realmIndex < next.realmReq) details.push(`Для повышения нужна ступень «${REALMS[next.realmReq]?.name || next.realmReq}».`);
    if (terms.maxed) details.push("Для всех рангов вклада достаточно.");
    const preview = panel.querySelector("#sect-donation-preview");
    const text = details.join("\n");
    if (preview.textContent !== text) preview.textContent = text;
    submit.disabled = !quote?.canGive;
    return !submit.disabled;
}

function joinSectUI(sectId) {
    game.joinSect(sectId);
    renderSects();
}

function completeSectMissionUI(index) {
    const oldRankIdx = game.getSectRankIndex();
    const oldContrib = game.sect ? game.sect.contribution : 0;

    const card = document.querySelector(`.sect-mission-card[data-index="${index}"]`);

    if (!game.completeSectMission(index)) return;

    const newContrib = game.sect ? game.sect.contribution : 0;
    const gained = newContrib - oldContrib;
    const newRankIdx = game.getSectRankIndex();

    // Сразу обновить прогресс-бар
    _updateSectRankBar();

    // Блокируем renderSects() от тиков на время анимации
    _sectAnimLock = true;
    // Награды видны сразу и на паузе; карточка остаётся до завершения анимации.
    updateUI();

    // Анимация завершения на карточке
    if (card) {
        card.classList.add("sect-mission-complete-anim");
        const btn = card.querySelector(".btn");
        if (btn) btn.disabled = true;
        // Fly-up текст вклада
        if (gained > 0) {
            const flyup = document.createElement("div");
            flyup.className = "sect-contrib-flyup";
            flyup.textContent = `+${gained} вклад`;
            card.style.position = "relative";
            card.appendChild(flyup);
            setTimeout(() => flyup.remove(), 2000);
        }
    }

    // Перерисовка — повышение ранга показывается дольше
    if (newRankIdx > oldRankIdx) {
        setTimeout(() => {
            _sectAnimLock = false;
            renderSects();
            _showRankUpEffect();
        }, 1500);
    } else {
        setTimeout(() => {
            _sectAnimLock = false;
            renderSects();
        }, 1200);
    }
}

function _showRankUpEffect() {
    const container = document.getElementById("sects-list");
    if (!container) return;

    const rank = game.getCurrentSectRank();
    const overlay = document.createElement("div");
    overlay.className = "sect-rankup-overlay";
    overlay.innerHTML = `
        <div class="sect-rankup-content">
            <div class="sect-rankup-icon">\u2728</div>
            <div class="sect-rankup-title">Повышение ранга!</div>
            <div class="sect-rankup-name">${rank ? rank.name : ""}</div>
        </div>
    `;
    container.style.position = "relative";
    container.appendChild(overlay);

    // Частицы
    const rect = container.getBoundingClientRect();
    const colors = ["#eebb44", "#ffd700", "#fff4cc", "#ffaa00", "#ffffff"];
    for (let i = 0; i < 40; i++) {
        const p = document.createElement("div");
        p.className = "enhance-particle";
        p.style.left = (rect.left + Math.random() * rect.width) + "px";
        p.style.top = (rect.top + rect.height * 0.4) + "px";
        p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        p.style.setProperty("--dx", ((Math.random() - 0.5) * 200) + "px");
        p.style.setProperty("--dy", (-(40 + Math.random() * 100)) + "px");
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 1200);
    }

    setTimeout(() => overlay.remove(), 2500);
}

function showLeaveSectConfirm() {
    if (!game.sect || game.gameOver || game.pendingRebirth) return;
    _sectLeaveConfirmVisible = true;
    document.getElementById("btn-leave-sect").style.display = "none";
    document.getElementById("leave-sect-confirm").style.display = "block";
}

function confirmLeaveSect() {
    if (!_sectLeaveConfirmVisible) return;
    _sectLeaveConfirmVisible = false;
    game.leaveSect();
    renderSects();
}

function cancelLeaveSect() {
    _sectLeaveConfirmVisible = false;
    document.getElementById("leave-sect-confirm").style.display = "none";
    document.getElementById("btn-leave-sect").style.display = "";
}
