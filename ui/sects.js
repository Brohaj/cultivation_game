// ============================================================
// UI/SECTS.JS — Таб секты: вступление, ранг, задания
// ============================================================

let _sectAnimLock = false;
let _sectBetrayalSource = null;

const _sectBonusNames = {
    qi: "Накопление ци", combatPower: "Боевая мощь", breakthroughBonus: "Шанс прорыва", dangerReward: "Награды за опасность",
    pillEffect: "Ци от пилюль", qiRetention: "Сохранение ци", techXpSpeed: "Обучение техник",
    karmaMultiplier: "Карма", disassembleBonus: "Разбор", expeditionProgressReduction: "Походы до углубления",
};

function _sectBonusAmount(key, value) {
    if (key === "karmaMultiplier") return "×" + value.toLocaleString("ru-RU", {maximumFractionDigits: 2});
    const percent = Math.round(Math.abs(value) * 1000) / 10;
    const unit = key === "breakthroughBonus" ? " п. п." : "%";
    if (!percent) return "0" + unit;
    const sign = key === "expeditionProgressReduction" || value < 0 ? "−" : "+";
    return sign + percent.toLocaleString("ru-RU") + unit;
}

function _v2SectTrainingText(sect) {
    if (sect.id === "hidden_hermit") return "Любая тренировка, кроме медитации.";
    const names = { meditation: "Медитация", body: "Тренировка силы", dao: "Развитие духа", fate: "Испытание судьбы" };
    const activities = Array.isArray(sect.daoActivity) ? sect.daoActivity : [sect.daoActivity];
    return activities.map(activity => names[activity] || activity).join(" или ") + ".";
}

const _sectFocus = {
    jade_purity: "Вы быстрее копите ци и легче совершаете прорывы.",
    crimson_flame: "Удачная охота в Пещере Древнего Зверя приносит артефакт.",
    moon_lake: "Вы варите защитные пилюли и готовите припасы для будущей жизни.",
    abyss_cult: "Вы можете поглотить внутреннего демона или заключить с ним сделку.",
    hidden_hermit: "Рекорды других школ ускоряют освоение Дао."
};

function _sectGuide(sect) {
    return `<a class="sect-guide" href="wiki.html#sects/${sect.id}" target="_blank" rel="noopener" aria-label="О секте «${sect.name}» в новой вкладке">О секте <span aria-hidden="true">↗</span></a>`;
}

function _sectStatus(sect) {
    if (sect.id === "jade_purity") {
        const seal = game.getJadeSeal();
        if (seal.ready) return "Нефритовая печать готова.";
        if (game.flags.jadeSeal === game.realmIndex) return "Печать неактивна · Барьер снят.";
        return seal.points ? `Подготовка к прорыву · +${seal.points} п. п.` : "";
    }
    if (sect.id === CRIMSON_HUNT.sectId) {
        const battle = game.getFlameBattle();
        if (battle.enabled) return `Бой с демоном · шанс победы ${Math.round(battle.chance * 100)}% · охот ${battle.hunts}/3`;
        return battle.hunts ? `Удачных охот · ${battle.hunts}/3` : "";
    }
    if (sect.id === "moon_lake") {
        const reserve = game.getMoonReserve();
        return reserve.queue.length ? `Лунная защита · в запасе ${reserve.queue.length}/${reserve.capacity}` : "";
    }
    if (sect.id === "abyss_cult") {
        if (game.isSoulTainted()) return "Душа осквернена · сделки недоступны.";
        if (game.flags.abyssDemonChoice === "accepted") return "Сделка с демоном · риск встречи −40%, карма −40%, скорость Дао −15%."
            + (game.willTaintSoul() ? " Есть риск скверны." : "");
        if (game.flags.abyssDemonChoice === "devoured") return `Демон поглощён · накопление ци +${game.getDevourBonus() * 100}%, предел жизни −25%.`;
        if (game.flags.abyssDemonChoice === "suppressed") return "Демон подавлен.";
    }
    return "";
}

function _sectDaoMemory(sect) {
    if (game.realmIndex < 3) return "";
    const hidden = game.getHiddenDaoLimit(sect.id);
    if (game.daoLevel < hidden) {
        return `<p class="sect-training-hint">Путь Свободы · опыт Дао от тренировок ×3 до уровня ${hidden}.</p>`;
    }
    const limit = game.getDaoMemoryLimit(sect.id);
    if (!limit || game.daoLevel >= limit) return "";
    const name = limit > game.getBaseDaoMemoryLimit(sect.id) ? "След прежнего Дао" : "Память Дао";
    return `<p class="sect-training-hint">${name} · +50% опыта пути от тренировок до уровня ${limit}.</p>`;
}

const _mirrorSkills = {
    jade_purity: "Печать за 75 лет медитации с полной ци. Шанс прорыва не растёт.",
    crimson_flame: "Бой с демоном при 75% от шанса победы Ордена.",
    moon_lake: "«Лунное Возвращение» за 3 очищенные пилюли и 30 пыли. Одно место, восстановление за 100 лет.",
    abyss_cult: "Поглощение демона без сделки. Ци +15%, предел жизни −25%."
};

function _mirrorChoicePanel() {
    if (!game.hasTechnique(MIRROR_TECHNIQUE)) return "";
    const source = game.getMirrorTechnique();
    if (source) {
        return game.getMirrorSect()
            ? `<strong>${source.name}</strong> · ${MIRROR_EFFECT * 100}% силы`
            : `<strong>${source.name}</strong> · Зеркало неактивно`;
    }
    const options = game.getMirrorChoices();
    if (!options.length) return "";
    const mirror = SECT_TECHNIQUES[MIRROR_TECHNIQUE];
    return `Одно отражение до перерождения · ${MIRROR_EFFECT * 100}% силы`
        + options.map(id => {
            const preview = Object.create(game);
            preview.flags = { ...game.flags, mirrorChoice: id };
            const effect = formatTechEffects(mirror, game.techLevels[mirror.id], false, preview);
            return `<div class="sect-mirror-choice"><div><strong>${effect}</strong></div>
                <button class="btn btn-small btn-secondary" data-mirror="${id}" onclick="chooseSectMirror('${id}')">Отразить</button></div>`;
        }).join("");
}

function chooseSectMirror(id) {
    if (!game.getMirrorChoices().includes(id)) return;
    const name = game.getMirrorTechnique(id).name;
    if (window.confirm(`Отразить «${name}» до конца этой жизни? Бонус Зеркала к обучению сменится на эффект выбранной техники.\n\n${_mirrorSkills[id]}`)) {
        game.chooseMirror(id);
    }
}

function _hiddenSectPanel() {
    const names = { jade_purity: "Вода", crimson_flame: "Меч", moon_lake: "Алхимия", abyss_cult: "Пустота" };
    const paths = Object.entries(MIRROR_PATHS).map(([id, path]) => {
        const record = game.prestige.daoLevels?.[id] || 0;
        const amount = game.getHiddenPathBonus(id);
        if (!amount) return "";
        const effect = path.effect === "demonReduction" ? "риск демона" : _sectBonusNames[path.effect].toLowerCase();
        const value = path.effect === "demonReduction" ? `−${Math.round(amount * 100)} п. п.` : _sectBonusAmount(path.effect, amount);
        return `<span class="sect-check-ready">${names[id]} ${record} · ${effect} ${value}</span>`;
    }).join("");
    const count = game.getHiddenMastery();
    const target = game.getHiddenRecovery();
    const guard = [];
    if (count) {
        guard.push(`Потери характеристик от демона −${count * 10}%.`);
    }
    if (target) {
        guard.push(`Восстановление до ${target.realm}.${target.sub}${target.age ? `, предел жизни от ${target.age} лет` : ""}.`);
    }
    if (game.getSpringLevel() === 4) {
        guard.push("Весна IV сохраняет ступень, уровни Дао и срок жизни.");
    } else {
        if (count >= 3) guard.push("Откат на ступень меньше, минимум одна.");
        if (count >= 4) guard.push("Уровни Дао сохраняются.");
        if (game.flags.hiddenGuardUsed) guard.push("Защита предела жизни уже сработала.");
        else if (count === HIDDEN_MASTERY_LIMIT) guard.push("Защита предела жизни при первом откате · 1 раз.");
        else if (count >= 4 && target) guard.push("Защита предела жизни при новом откате · 1 раз.");
    }
    const mirror = _mirrorChoicePanel();
    if (!paths && !guard.length && !mirror) return "";
    return `<div class="sect-hidden-paths">
        ${paths ? `<span>Рекорды Дао</span><div class="sect-bonus-list">${paths}</div>` : ""}
        ${guard.length ? `<p class="sect-training-hint">${count ? `<strong>Освоено в активном наборе · ${count}</strong> ` : ""}${guard.join(" ")}</p>` : ""}
        ${mirror ? `<section class="sect-mirror"><h4>Зеркало Сердца Дао</h4>${mirror}</section>` : ""}
    </div>`;
}


function _sectLeaveAgeWarning() {
    const before = game.maxAge();
    const after = game.getMaxAgeAfterLeavingSect();
    if (!(after < before)) return "";
    const risk = game.characterAge() >= after
        ? " Вы уже достигли этого предела. Без дополнительного долголетия вы умрёте в следующем году." : "";
    return `<p class="inline-confirm-warning">Предел жизни снизится с ${before} до ${after} лет.${risk}</p>`;
}

function _sectBetrayalNotice() {
    if (!game.flags.betrayedSect) return "";
    const former = SECTS.find(s => game.isBetrayedSect(s.id));
    const rule = game.sect ? "Вторую школу нельзя покинуть до перерождения."
        : "Вернуться в эту школу нельзя. Следующая секта станет последней в этой жизни.";
    return `<p class="sect-betrayal-note"><strong>Предательство${former ? ` · «${former.name}»` : ""}</strong> ${rule}</p>`;
}

function _sectCrisisWarning() {
    const step = game.flags.sect_crisis_step;
    if (!game.isSectCrisisHome() || !step || step === 99) return "";
    const text = game.flags.liu_defeated ? "Старейшины уже не смогут отблагодарить вас за победу над Лю."
        : game.flags.met_elder_liu ? "Погоня за Лю оборвётся." : "Расследование в этой школе оборвётся.";
    return `<p class="inline-confirm-warning">${text}</p>`;
}

function _sectSpringWarning() {
    const level = game.getSpringLevel(true);
    if (!level) return game.prestige.spring?.interval
        ? '<p class="inline-confirm-warning">В этой жизни ива уже не даст вам свой дар.</p>' : "";
    if (level === 4) return "";
    return '<p class="inline-confirm-warning">Новые дары Вечной Весны закрыты до перерождения. Полученные останутся.</p>';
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
    if (_sectAnimLock) return;
    const existingDisciplesSection = container.querySelector("#disciples-section");
    // Не отрываем поле суммы от DOM на тике, иначе теряются фокус и ввод.
    const donationPanel = container.querySelector(".sect-donations");
    if (game.sect && donationPanel?._sect === game.sect) container.querySelector(".v2-sect-main")?.remove();
    else container.innerHTML = "";

    if (!game.sect) {
        if (_sectBetrayalSource) cancelLeaveSect();
        // Выбор секты
        container.innerHTML = "<h3>Выберите секту</h3>" + _sectBetrayalNotice();

        const grid = document.createElement("div");
        grid.className = "sect-grid";

        for (const sect of SECTS) {
            const canJoin = game.canJoinSect(sect.id);
            const betrayed = game.isBetrayedSect(sect.id);
            if (!canJoin && !betrayed) continue;
            const card = document.createElement("div");
            card.dataset.sectId = sect.id;
            card.className = `sect-card ${canJoin ? "" : "sect-locked"}${betrayed ? " sect-betrayed" : ""}`;
            card.style.borderColor = canJoin ? sect.color : "#333";

            const affinity = sect.element && game.spiritualRoot?.elements?.includes(sect.element);
            const focus = sect.id === "abyss_cult" && game.isSoulTainted()
                ? "Пока душа осквернена, демон не предложит сделку." : _sectFocus[sect.id];
            card.innerHTML = `
                ${renderSceneryImage(getSectScenery(sect.id), 'sect-scenery')}
                <div class="sect-path">${sect.daoDisplayName}${affinity ? ' <span>· сродство корня</span>' : ""}</div>
                <div class="sect-name" style="color:color-mix(in srgb, ${sect.color} 70%, white)">${sect.name}</div>
                <p class="sect-specialty">${focus}</p>
                ${betrayed ? '<div class="sect-betrayal-note">Вы предали эту секту. Возвращение только после перерождения.</div>' : ""}
                <div class="sect-choice-actions">${_sectGuide(sect)}
                    ${canJoin ? `<button class="btn btn-small btn-primary" onclick="joinSectUI('${sect.id}')">Вступить</button>` : ""}
                </div>
            `;
            grid.appendChild(card);
        }
        container.appendChild(grid);
    } else {
        const sect = SECTS.find(s => s.id === game.sect.id);
        if (sect) {
            _renderV2SectMember(container, sect, existingDisciplesSection);
            _updateSectPromotion(container, sect);
        }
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
            "Любой успешный прорыв после получения поручения."],
        combatExpeditions: ["Успешные боевые походы", (game.flags.combatExpeditionsCompleted || 0) - (mission.combatExpeditionsAtStart || 0),
            "Вернитесь с победой из Пещеры, Руин или другого опасного царства. Учитывается и охота при нулевом риске."],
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
    const status = _sectStatus(sect);
    const header = document.createElement("div");
    header.className = "sect-active-header";
    header.innerHTML = `${renderSceneryImage(getSectScenery(sect.id), 'sect-scenery')}
        <div class="sect-title-line"><div class="sect-name" style="color:color-mix(in srgb, ${sect.color} 70%, white)">${sect.name}</div>
            <span class="sect-rank-name">${rank.name}</span>${_sectGuide(sect)}</div>
        ${_sectBetrayalNotice()}
        ${game.realmIndex >= 3 ? `<p class="sect-practice">Рост Дао · ${_v2SectTrainingText(sect)}</p>` : ""}
        ${status ? `<p class="sect-training-hint">${status}</p>` : ""}
        ${_sectDaoMemory(sect)}
        <div class="sect-rank-info"><span><span class="sect-contribution">Вклад: ${game.sect.contribution}</span>${nextRank ? ` / ${nextRank.contribution}` : ""}</span>
        ${nextRank && game.sect.contribution >= nextRank.contribution && game.realmIndex < nextRank.realmReq
            ? `<span class="sect-next-rank">Для повышения нужна ступень «${REALMS[nextRank.realmReq].name}».</span>` : ""}</div>`;
    main.appendChild(header);
    if (nextRank) {
        const pct = Math.min(100, ((game.sect.contribution - rank.contribution) / (nextRank.contribution - rank.contribution)) * 100);
        const bar = document.createElement("div");
        bar.className = "sect-rank-bar-container";
        bar.innerHTML = `<div class="sect-rank-bar" id="sect-rank-bar-fill" style="width:${pct}%"></div><span class="sect-rank-bar-text" id="sect-rank-bar-pct">${pct.toFixed(0)}%</span>`;
        main.appendChild(bar);
    }

    const bonusParts = Object.keys(sect.dao || {}).map(key => {
        const value = game.getSectPathBonus(key);
        const resource = key === "pillEffect" ? " v2-resource-pills" : "";
        const penalty = key === "karmaMultiplier" ? value < 1 : value < 0;
        if (value === 0 || (key === "karmaMultiplier" && value === 1)) return "";
        return `<span class="sect-bonus-item${resource}${penalty ? " sect-bonus-negative" : ""}">${_sectBonusNames[key] || key} <b>${_sectBonusAmount(key, value)}</b></span>`;
    });
    const masteryBonus = game.getActiveBodyPerks().masteryBonus;
    if (masteryBonus) {
        const points = Math.round(game.getGeniusMasteryBonus() * 100);
        const perSkill = Math.round(masteryBonus * 100);
        if (points) bonusParts.push(`<span class="sect-bonus-item" title="Освоенная техника секты в практике · +${perSkill}%">Гений Секты · прорыв <b>+${points} п. п.</b></span>`);
    }
    const bonuses = document.createElement("div");
    bonuses.className = "sect-active-bonuses";
    const rankIdx = game.getSectRankIndex();
    const stipend = DISCIPLE_CONFIG.stipends[rankIdx];
    bonuses.innerHTML = `<div class="sect-path-line"><h4>${sect.daoDisplayName} · ${game.daoLevel}</h4></div>
        <div class="sect-bonus-list">${bonusParts.join("")}</div>
        <div class="sect-rank-bonuses">
            <span>Вклад за поручения <b>×${rank.bonusMult.toLocaleString("ru-RU")}</b></span>
            <span>Стипендия <b>${stipend} ${_plural(stipend, "камень", "камня", "камней")} в год</b></span>
        </div>`;
    if (sect.id === "hidden_hermit") bonuses.innerHTML += _hiddenSectPanel();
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

    const eligible = game.canLeaveSect();
    if (_sectBetrayalSource) _syncLeaveSectConfirm();
    if (game.flags.betrayedSect) return;
    const leave = document.createElement("div");
    leave.className = "sect-leave";
    const unavailable = !eligible && !game.hasSectAlternative()
        ? '<p class="sect-training-hint">Пока ни одна другая школа не готова вас принять.</p>' : "";
    leave.innerHTML = `${unavailable}
        <button class="btn btn-small btn-danger-btn" id="btn-leave-sect" onclick="showLeaveSectConfirm()"
            aria-haspopup="dialog" aria-controls="leave-sect-confirm" ${eligible ? "" : "disabled"}>Предать секту</button>`;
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
            ? "Включая поручение · +опыт Дао"
            : "Включая поручение");
        if (required && amount > required) details.push(`До ранга хватит ${required}.`);
        if (amount > terms.available) details.push(`Не хватает ${amount - terms.available}.`);
    }
    if (next && game.realmIndex < next.realmReq) details.push(`Для повышения нужна ступень «${REALMS[next.realmReq]?.name || next.realmReq}».`);
    if (terms.maxed && next) details.push("Вклада достаточно.");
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

    setTimeout(() => {
        _sectAnimLock = false;
        renderSects();
    }, newRankIdx > oldRankIdx ? 1500 : 1200);
}

// Вклад может прийти из поручения или пожертвования, а ранг — после прорыва.
// Запоминаем только то, что игрок уже видел в этой школе, без записи в сейв.
function _updateSectPromotion(container, sect) {
    if (container.closest?.(".tab-content")?.classList.contains("active") === false) return;
    const before = container._rankState;
    const now = {
        member: game.sect,
        rank: game.sect.rank,
        technique: game.hasTechnique(sect.advancedTechnique),
        plans: sect.formations.filter(id => game.prestige.unlockedFormations.includes(id))
    };
    container._rankState = now;
    if (before?.member !== now.member || !(now.rank > before.rank)) return;

    const ranks = getSectRanks(sect.id);
    const changes = [];
    function change(label, values, format = String) {
        const old = values[before.rank], current = values[now.rank];
        if (old !== current) changes.push(`<div>${label} <strong>${format(old)} → ${format(current)}</strong></div>`);
    }
    change("Вклад за поручения", ranks.map(r => r.bonusMult), n => "×" + n.toLocaleString("ru-RU"));
    change("Стипендия, камней в год", DISCIPLE_CONFIG.stipends);
    change("Места для учеников", DISCIPLE_CONFIG.capacityByRank);
    change("Скидка на набор", DISCIPLE_CONFIG.rankDiscounts, n => Math.round(n * 100) + "%");
    if (sect.id === "moon_lake") change("Места в мастерской", MOON_CAPACITY);
    if (!before.technique && now.technique) {
        changes.push(`<div>Техника · <strong>${SECT_TECHNIQUES[sect.advancedTechnique].name}</strong></div>`);
    }
    for (const id of now.plans) {
        if (before.plans.includes(id)) continue;
        changes.push(`<div>Чертёж · <strong>${CULT_FORMATIONS.find(f => f.id === id).name}</strong></div>`);
    }
    for (const location of LOCATIONS) {
        if (!location.requiresSectRank || game.realmIndex < location.minRealm) continue;
        const index = ranks.findIndex(rank => rank.id === location.requiresSectRank);
        if (before.rank < index && now.rank >= index) {
            changes.push(`<div>Поход · <strong>${game.getLocationName(location.id)}</strong></div>`);
        }
    }
    container.querySelector(".sect-rankup-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.className = "sect-rankup-overlay";
    overlay.setAttribute("role", "status");
    overlay.innerHTML = `<div class="sect-rankup-content">
        <button type="button" aria-label="Закрыть сообщение о повышении">×</button>
        <div class="sect-rankup-name">${ranks[now.rank].name}</div>
        ${changes.join("")}
    </div>`;
    overlay.querySelector("button").onclick = () => overlay.remove();
    container.appendChild(overlay);
    setTimeout(() => overlay.remove(), 8000);
}

function showLeaveSectConfirm() {
    if (!game.canLeaveSect()) return;
    const dialog = document.getElementById("leave-sect-confirm");
    if (dialog.open) return;
    _sectBetrayalSource = game.sect;
    document.getElementById("leave-sect-school").textContent = SECTS.find(s => s.id === game.sect.id).name;
    _syncLeaveSectConfirm();
    dialog.showModal();
}

function _syncLeaveSectConfirm() {
    if (!_sectBetrayalSource || _sectBetrayalSource !== game.sect || !game.canLeaveSect()) return cancelLeaveSect();
    const flags = game.flags;
    const sealed = game.sect.id === "moon_lake" ? game.getMoonWorkshop().sealed : [];
    const disciples = game.getDiscipleView().disciples.length ? "учеников, " : "";
    const warnings = [];
    if (flags.moonReserve?.length) warnings.push("Запас лунных пилюль исчезнет.");
    if (flags.moonSoul) warnings.push("Защита Души исчезнет.");
    if (sealed.length) warnings.push(`Запечатанные партии пропадут · ${sealed.map(moonBatchName).join(", ")}.`);
    if (game.getJadePreparation().ticks || flags.mirrorJadeTicks) warnings.push("Подготовка к прорыву исчезнет.");
    if (flags.jadeSeal != null) warnings.push("Нефритовая печать исчезнет.");
    if (flags.flameHunts || flags.flameVictory) warnings.push("Бонусы за победы Алого Пламени исчезнут.");
    if (flags.abyssDemonChoice === "accepted") warnings.push("Сделка с демоном останется в силе.");
    const losses = document.getElementById("leave-sect-losses");
    const html = `<p>Вы потеряете ${disciples}ранг, вклад, поручения и техники секты. Дао обнулится.</p>`
        + _sectLeaveAgeWarning() + _sectCrisisWarning() + _sectSpringWarning()
        + warnings.map(text => `<p class="inline-confirm-warning">${text}</p>`).join("");
    if (losses.innerHTML !== html) losses.innerHTML = html;
}

function confirmLeaveSect() {
    const confirmed = document.getElementById("leave-sect-confirm").open && _sectBetrayalSource === game.sect;
    cancelLeaveSect();
    if (confirmed && game.canLeaveSect()) game.leaveSect();
    renderSects();
}

function cancelLeaveSect() {
    _sectBetrayalSource = null;
    document.getElementById("leave-sect-confirm").close();
    document.getElementById("btn-leave-sect")?.focus({preventScroll: true});
}
