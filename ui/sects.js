// ============================================================
// UI/SECTS.JS — Таб секты: вступление, ранг, задания
// ============================================================

let _sectAnimLock = false;
let _sectBetrayalSource = null;

const _sectBonusNames = {
    qi: "Ци", combatPower: "Боевая мощь", breakthroughBonus: "Шанс прорыва", dangerReward: "Награды за опасность",
    pillEffect: "Ци от пилюль", qiRetention: "Сохранение ци", techXpSpeed: "Обучение техник",
    karmaMultiplier: "Карма", disassembleBonus: "Разбор", expeditionProgressReduction: "Походы до углубления",
};

function _sectBonusAmount(key, value) {
    if (key === "karmaMultiplier") return "×" + value.toLocaleString("ru-RU", {maximumFractionDigits: 2});
    const percent = Math.round(Math.abs(value) * 1000) / 10;
    if (!percent) return "0%";
    const sign = key === "expeditionProgressReduction" || value < 0 ? "−" : "+";
    return sign + percent.toLocaleString("ru-RU") + "%";
}

function _v2SectTrainingText(sect) {
    if (sect.id === "hidden_hermit") return "Любая тренировка, кроме медитации.";
    const names = { meditation: "Медитация", body: "Тренировка силы", dao: "Развитие духа", fate: "Испытание судьбы" };
    const activities = Array.isArray(sect.daoActivity) ? sect.daoActivity : [sect.daoActivity];
    return activities.map(activity => names[activity] || activity).join(" или ") + ".";
}

function _sectSpecialty(sect) {
    if (sect.id === "hidden_hermit") {
        if (game.sect?.id !== sect.id) return "Путь Свободы учитывает рекорды других школ даже из этой жизни. Зеркало отражает один продвинутый приём, который вы освоили в другой школе в одной из прошлых жизней. Выученные здесь практикой уровни техник до 4-го в следующих жизнях восстанавливаются вдвое быстрее.";
        return "В следующих жизнях вы вдвое быстрее освоите уровни техник, достигнутые здесь практикой. Предел памяти — 4-й уровень.";
    }
    if (sect.id === "jade_purity") {
        return "С Золотого Ядра каждые 5 лет медитации с полной ци дают +1 п. п. к шансу прорыва (до +10). За 10 очков можно создать печать. При активном Нефритовом Барьере Духа она сохранит подуровень и уровни Дао ценой всей ци и опыта текущего уровня Дао.";
    }
    if (sect.id === CRIMSON_HUNT.sectId) {
        const cave = game.getLocationName(CRIMSON_HUNT.locationId);
        const battle = game.getFlameBattle();
        const hunts = game.sect?.id === sect.id ? ` Опасность от ${battle.minDanger}. Побед до боя — ${battle.hunts}/3.` : "";
        return `Успешная охота в царстве «${cave}» приносит артефакт. С активной Закалкой Алым Пламенем вы можете сразиться с демоном. Победы в опасных походах дают по +5 п. п. к шансу выиграть следующий бой, до +15.${hunts}`;
    }
    if (sect.id === "moon_lake") {
        return `В разделе «Пилюли» можно приготовить защиту от демона и вернуть часть ци. С ранга Ядрового Ученика можно запечатать припасы на следующую жизнь. С Золотого Ядра разбор артефактов даёт ${DISASSEMBLE_DAO.common}–${DISASSEMBLE_DAO.divine} опыта Дао. Глава навсегда открывает приоритет брони с долголетием при перерождении.`;
    }
    if (sect.id === "abyss_cult") {
        if (game.isSoulTainted()) return "Душа осквернена. Пока скверна с вами, Круг защищает вполсилы и демон не предложит сделку. Способы очищения открыты во вкладке «Культивация».";
        if (game.flags.abyssDemonChoice === "accepted") return "Вы приняли демона. До конца жизни риск встречи после всех защит −40%, итоговая карма −40%, скорость постижения Дао −15%."
            + (game.willTaintSoul() ? " Если за эту жизнь вы не достигнете бессмертия, при смерти или рассеивании душа покроется скверной." : " Вы уже достигли бессмертия в этой жизни. Сделка не оставит скверны.");
        if (game.flags.abyssDemonChoice === "devoured") return `Вы поглотили демона. Накопление ци +${game.getDevourBonus() * 100}%, предел жизни −25%. Риск встречи прежний.`;
        if (game.flags.abyssDemonChoice === "suppressed") return "Вы подавили демона. До конца жизни он больше не предложит вам сделку.";
        return "После первой защиты можно подавить демона и пережить откат, поглотить его (+25% к накоплению ци, −25% к пределу жизни) или принять сделку. Сделка снижает риск следующих встреч на 40% ценой 40% итоговой кармы и 15% скорости постижения Дао. Если за эту жизнь не достичь бессмертия, демон осквернит душу.";
    }
    return "";
}

function _sectDaoMemory(sect) {
    const hidden = game.getHiddenDaoLimit(sect.id);
    if (hidden && (game.sect?.id !== sect.id || game.daoLevel < hidden)) {
        return `<p class="sect-training-hint">Путь Свободы · опыт Дао от тренировок ×3 до уровня ${hidden} (лучший результат в других школах).</p>`;
    }
    const limit = game.getDaoMemoryLimit(sect.id);
    if (!limit || (game.sect?.id === sect.id && game.daoLevel >= limit)) return "";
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
    if (!game.hasTechnique(MIRROR_TECHNIQUE)) return "Зеркало откроется в ранге Ядрового Ученика.";
    const source = game.getMirrorTechnique();
    if (source) {
        const status = game.getMirrorSect() ? "Активно" : "Активируйте Зеркало в техниках";
        return `<strong>${status} · ${source.name}</strong> · ${MIRROR_EFFECT * 100}% силы. ${_mirrorSkills[game.flags.mirrorChoice]}`;
    }
    if (game.gameOver || game.pendingRebirth) return "Жизнь завершена.";
    const options = game.getMirrorChoices();
    if (!options.length) return "Зеркало помнит только те продвинутые техники, которые вы сами изучили в других школах в прошлых жизнях. Выученный в этой жизни приём появится в Зеркале после перерождения.";
    const mirror = SECT_TECHNIQUES[MIRROR_TECHNIQUE];
    return `Один выбор до перерождения. Вместо ускорения обучения активное Зеркало даст ${MIRROR_EFFECT * 100}% силы техники и ослабленный приём школы.`
        + options.map(id => {
            const preview = Object.create(game);
            preview.flags = { ...game.flags, mirrorChoice: id };
            const effect = formatTechEffects(mirror, game.techLevels[mirror.id], false, preview);
            return `<div class="sect-mirror-choice"><div><strong>${effect}</strong><br>${_mirrorSkills[id]}</div>
                <button class="btn btn-small btn-secondary" data-mirror="${id}" onclick="chooseSectMirror('${id}')">Отразить</button></div>`;
        }).join("");
}

function chooseSectMirror(id) {
    if (!game.getMirrorChoices().includes(id)) return;
    const name = game.getMirrorTechnique(id).name;
    if (window.confirm(`Отразить «${name}» до конца этой жизни? Бонус Зеркала к обучению сменится на эффект выбранной техники.`)) {
        game.chooseMirror(id);
    }
}

function _hiddenSectPanel() {
    const names = { jade_purity: "Вода", crimson_flame: "Меч", moon_lake: "Алхимия", abyss_cult: "Пустота" };
    const paths = Object.entries(MIRROR_PATHS).map(([id, path]) => {
        const record = game.prestige.daoLevels?.[id] || 0;
        const amount = game.getHiddenPathBonus(id);
        const effect = path.effect === "demonReduction" ? "риск демона" : _sectBonusNames[path.effect].toLowerCase();
        const value = n => path.effect === "demonReduction" ? `−${Math.round(n * 100)} п. п.` : _sectBonusAmount(path.effect, n);
        const label = amount ? `${effect} ${value(amount)}` : `с 12 ур. ${effect} ${value(path.amount)}`;
        return `<span class="${amount ? "sect-check-ready" : "v2-muted"}">${names[id]} ${record} · ${label}</span>`;
    });
    const count = game.getHiddenMastery();
    const target = game.getHiddenRecovery();
    const recovery = target ? `До возврата на ${target.realm}.${target.sub} ци +${count * 10}%${target.age ? `, предел жизни от ${target.age} лет` : ""}.`
        : `При восстановлении ци +${count * 10}%.`;
    const threshold = (n, text, spent = false) => `<span class="${count >= n && !spent ? "sect-check-ready" : "v2-muted"}">${n} · ${text}</span>`;
    const guard = game.getSpringLevel() === 4 ? "Весна IV сохраняет ступень, уровни Дао и срок жизни."
        : threshold(3, "откат на ступень меньше, минимум одна")
          + threshold(4, game.flags.hiddenGuardUsed ? "уровни Дао сохраняются"
              : "сохраняются уровни Дао, при новом откате до восстановления — и предел жизни")
          + (game.flags.hiddenGuardUsed
              ? '<span class="v2-muted">Защита предела жизни уже сработала.</span>'
              : threshold(5, "предел жизни сохраняется уже при первом откате")
                + '<span>При четырёх и пяти техниках предел можно удержать лишь раз за жизнь.</span>');
    const mastery = count ? `Потери характеристик от демона −${count * 10}%. ${recovery}`
        : "Каждая уменьшает потери характеристик от демона на 10% и даёт +10% ци при восстановлении.";
    return `<div class="sect-hidden-paths"><span>Рекорды Дао · с уровня 20 бонус удваивается</span>
        <div class="sect-bonus-list">${paths.join("")}</div></div>
        <p class="sect-training-hint"><strong>Освоено в активном наборе · ${count}/5</strong> (максимум уровня или вознесение за эссенцию). ${mastery}</p>
        <div class="sect-bonus-list">${guard}</div>
        <section class="sect-mirror"><h4>Зеркало Сердца Дао</h4>${_mirrorChoicePanel()}</section>`;
}

function _sectFormationPlans(sect) {
    const required = getSectRanks(sect.id)[game.getSectFormationRank()];
    const plans = sect.formations.map((id, index) => {
        const formation = CULT_FORMATIONS.find(f => f.id === id);
        const known = game.prestige.unlockedFormations.includes(id);
        const condition = index === 0 ? "при вступлении" : `ранг «${required.name}»`;
        const status = known ? '<span class="sect-check-ready">открыт навсегда</span>' : condition;
        return `<span data-sect-plan="${id}" title="${formation.description}">${formation.name} — ${status}</span>`;
    });
    return `<div class="sect-formation-plans"><span>Чертежи формаций</span>${plans.join("")}</div>`;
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
    if (!level) {
        const text = game.prestige.spring?.interval
            ? "В этой жизни ива уже не даст вам свой дар. В другой жизни без предательства вернитесь с добычей из Леса. Новое семя не нужно."
            : "Некоторые поступки придётся повторить в другой жизни без предательства.";
        return `<p class="inline-confirm-warning">${text}</p>`;
    }
    return level === 4 ? '<p class="inline-confirm-detail">Вечная Весна IV сохранится.</p>'
        : '<p class="inline-confirm-warning">Новые ступени Вечной Весны до перерождения не откроются. Открытые свойства и отметки сохранятся. Для каждой пропущенной ступени придётся повторить один поступок.</p>';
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
    const existingDisciplesSection = container.querySelector("#disciples-section");
    // Не отрываем поле суммы от DOM на тике, иначе теряются фокус и ввод.
    const donationPanel = container.querySelector(".sect-donations");
    if (game.sect && donationPanel?._sect === game.sect) container.querySelector(".v2-sect-main")?.remove();
    else container.innerHTML = "";

    if (!game.sect) {
        _sectBetrayalSource = null;
        // Выбор секты
        container.innerHTML = "<h3>Выберите секту</h3>" + _sectBetrayalNotice();

        const grid = document.createElement("div");
        grid.className = "sect-grid";

        for (const sect of SECTS) {
            const canJoin = game.canJoinSect(sect.id);
            const betrayed = game.isBetrayedSect(sect.id);
            const card = document.createElement("div");
            card.dataset.sectId = sect.id;
            card.className = `sect-card ${canJoin ? "" : "sect-locked"}${betrayed ? " sect-betrayed" : ""}`;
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
            const bonusParts = Object.entries(sect.dao || {}).map(([key, { min, max }]) => {
                const end = min === max ? "" : ` → ${_sectBonusAmount(key, max)}`;
                return `${_sectBonusNames[key] || key} ${_sectBonusAmount(key, min)}${end}`;
            });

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
                ${daoPathText ? `<div class="sect-dao-path">${daoPathText}</div>` : ""}
                ${specialty ? `<p class="sect-specialty">${specialty}</p>` : ""}
                <p class="sect-training-hint">Рост Дао · ${_v2SectTrainingText(sect)}</p>
                ${_sectDaoMemory(sect)}
                <div class="sect-element">Стихия: ${elemObj ? `<span style="color:${elemObj.color}">${elemObj.icon} ${elemText}</span>` : elemText}${affinityText}</div>
                <div class="sect-desc">${game.getCurrentEra().id === "desolation" ? sect.desolation : sect.description}</div>
                <div class="sect-bonuses" title="Бонусы с 0-го по 5-й уровень Дао">${bonusParts.join(" · ")}</div>
                ${_sectFormationPlans(sect)}
                ${betrayed ? '<div class="sect-betrayal-note">Вы предали эту секту.</div>'
                    : `<div class="sect-req">Для вступления: ${reqText.length ? reqText.join(" | ") : "доступно сразу"}</div>`}
                ${canJoin
                    ? `<button class="btn btn-small btn-primary" onclick="joinSectUI('${sect.id}')">Вступить</button>`
                    : `<span class="sect-locked-text">${betrayed ? "Возвращение только после перерождения" : "Недоступно"}</span>`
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
    const specialty = _sectSpecialty(sect);
    const header = document.createElement("div");
    header.className = "sect-active-header";
    header.innerHTML = `${renderSceneryImage(getSectScenery(sect.id), 'sect-scenery')}<div class="sect-title-line"><div class="sect-name" style="color:${sect.color}">${sect.name}</div><span class="sect-rank-name">${rank.name}</span></div>
        ${_sectBetrayalNotice()}
        <p class="sect-lore-prose">${game.getCurrentEra().id === "desolation" ? sect.desolation : sect.description}</p>
        ${specialty ? `<p class="sect-training-hint">${specialty}</p>` : ""}
        ${_sectDaoMemory(sect)}
        ${_sectFormationPlans(sect)}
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

    const bonusParts = Object.keys(sect.dao || {}).map(key => {
        const value = game.getSectPathBonus(key);
        const resource = key === "pillEffect" ? " v2-resource-pills" : "";
        return `<span class="sect-bonus-item${resource}${value < 0 ? " sect-bonus-negative" : ""}">${_sectBonusNames[key] || key} ${_sectBonusAmount(key, value)}</span>`;
    });
    const masteryBonus = game.getActiveBodyPerks().masteryBonus;
    if (masteryBonus) {
        const points = Math.round(game.getGeniusMasteryBonus() * 100);
        const perSkill = Math.round(masteryBonus * 100);
        bonusParts.push(`<span class="sect-bonus-item" title="По ${perSkill} п. п. за каждую освоенную технику вашей секты в активном слоте">Гений Секты · прорыв +${points} п. п.</span>`);
    }
    const bonuses = document.createElement("div");
    bonuses.className = "sect-active-bonuses";
    const daoDescriptions = typeof DAO_LEVEL_DESCRIPTIONS !== "undefined" ? DAO_LEVEL_DESCRIPTIONS[sect.daoPath] : null;
    const daoLore = daoDescriptions?.[game.daoLevel - 1];
    bonuses.innerHTML = `<div class="sect-path-line"><h4>${sect.daoDisplayName || "Путь секты"} · ${game.daoLevel}</h4></div>${daoLore ? `<p class="sect-path-lore">${daoLore}</p>` : ""}<div class="sect-bonus-list">${bonusParts.join("")}</div>`;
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
    if (!eligible || _sectBetrayalSource !== game.sect) _sectBetrayalSource = null;
    if (game.flags.betrayedSect) return;
    const leave = document.createElement("div");
    leave.className = "sect-leave";
    const sealed = sect.id === "moon_lake" ? game.getMoonWorkshop().sealed : [];
    const unavailable = !eligible && !game.hasSectAlternative()
        ? '<p class="sect-training-hint">Пока ни одна другая школа не готова вас принять. С Золотого Ядра для прорыва нужна секта.</p>' : "";
    leave.innerHTML = `${unavailable}
        <button class="btn btn-small btn-danger-btn" id="btn-leave-sect" onclick="showLeaveSectConfirm()"
            ${_sectBetrayalSource ? "hidden" : ""} ${eligible ? "" : "disabled"}>Предать секту</button>
        <div id="leave-sect-confirm" class="inline-confirm-panel" ${_sectBetrayalSource ? "" : "hidden"}>
        <p class="inline-confirm-warning">Предать секту «${sect.name}»? Сменить школу можно раз за жизнь. До перерождения нельзя вернуться сюда или покинуть следующую школу.</p>
        ${_sectSpringWarning()}${_sectCrisisWarning()}${_sectLeaveAgeWarning()}
        ${game.flags.moonReserve?.length || game.flags.moonSoul ? '<p class="inline-confirm-warning">Запас лунных пилюль и защита Души исчезнут.</p>' : ''}
        ${sealed.length ? `<p class="inline-confirm-warning">Запечатанные партии на следующую жизнь пропадут · ${sealed.map(moonBatchName).join(", ")}.</p>` : ""}
        ${game.getJadePreparation().ticks || game.flags.mirrorJadeTicks ? '<p class="inline-confirm-warning">Подготовка к прорыву исчезнет.</p>' : ''}
        ${game.flags.jadeSeal != null ? '<p class="inline-confirm-warning">Нефритовая печать исчезнет.</p>' : ''}
        <p class="inline-confirm-detail">Вы потеряете ранг, вклад, поручения и техники школы со всеми улучшениями. Дао начнётся с нуля. Рекорд Дао и чертежи формаций сохранятся.${game.flags.abyssDemonChoice === "accepted" ? " Уход из Культа не отменит сделку с демоном." : ""}${typeof getDiscipleLeaveWarning === "function" ? _discipleEscape(getDiscipleLeaveWarning()) : ""}</p>
        <div class="inline-confirm-actions"><button class="btn btn-small btn-danger-btn" onclick="confirmLeaveSect()" ${eligible ? "" : "disabled"}>Предать секту</button><button class="btn btn-small btn-secondary" onclick="cancelLeaveSect()">Отмена</button></div></div>`;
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
    if (!game.canLeaveSect()) return;
    _sectBetrayalSource = game.sect;
    renderSects();
}

function confirmLeaveSect() {
    const confirmed = _sectBetrayalSource && _sectBetrayalSource === game.sect;
    _sectBetrayalSource = null;
    if (confirmed && game.canLeaveSect()) game.leaveSect();
    renderSects();
}

function cancelLeaveSect() {
    _sectBetrayalSource = null;
    renderSects();
}
