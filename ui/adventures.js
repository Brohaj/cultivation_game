// ============================================================
// UI/ADVENTURES.JS — Таб приключений: слухи + активные квесты
// ============================================================

function showAdventureCard(id) {
    switchTab("adventures");
    // Удержанный клик откладывает рендер списка. Переходим к нужной карточке после него.
    const reveal = () => {
        const card = document.getElementById(`adventure-card-${id}`);
        card?.scrollIntoView({block:"nearest"});
        card?.focus({preventScroll:true});
    };
    if (!deferUIRender(reveal)) reveal();
}

function adventureStepProgress(adventure) {
    const elapsed = Math.max(0, game.years - adventure.stepStartYear);
    const duration = adventure.stepDuration;
    return {
        pct: duration > 0 ? Math.min(100, elapsed / duration * 100).toFixed(0) : "100",
        timeLeft: Math.max(0, duration - elapsed)
    };
}

function renderAdventures() {
    if (deferUIRender(renderAdventures)) return;
    const container = document.getElementById("adventures-list");
    if (!container) return;
    const springOpen = container.querySelector("details.spring-card")?.open;
    container.innerHTML = "";

    const hasRumors = game.adventureRumors.length > 0;
    const hasActive = game.activeAdventures.length > 0;

    const hasLastReward = game.lastAdventureReward && !hasActive;

    renderSpringCard(container, springOpen);
    if (!hasRumors && !hasActive && !hasLastReward) {
        const empty = document.createElement("div");
        empty.className = "adventure-empty";
        empty.textContent = "Новых слухов пока нет.";
        container.appendChild(empty);
        return;
    }

    // Последняя награда
    if (hasLastReward) {
        const lr = game.lastAdventureReward;
        const lastDiv = document.createElement("div");
        lastDiv.className = "adventure-last-reward";
        const appendLine = (className, text) => {
            const line = document.createElement("div");
            line.className = className;
            line.textContent = text;
            lastDiv.appendChild(line);
        };
        appendLine("adventure-last-header", `Последнее приключение: ${lr.name} (год ${lr.year})`);
        if (lr.ending) appendLine("adventure-last-ending", lr.ending);
        appendLine("adventure-last-items", lr.rewards.join(", "));
        container.appendChild(lastDiv);
    }

    // ── Активные приключения ──
    if (hasActive && game.expedition) {
        const notice = document.createElement("p");
        notice.className = "adventure-busy";
        notice.textContent = "Приключение продолжится после возвращения из похода.";
        container.appendChild(notice);
    } else if (hasActive) {
        const activeHeader = document.createElement("h3");
        activeHeader.textContent = "Активные приключения";
        container.appendChild(activeHeader);

        game.activeAdventures.forEach((adventure, idx) => {
            const adv = ADVENTURES.find(a => a.id === adventure.id);
            if (!adv) return;

            const card = document.createElement("div");
            card.className = "adventure-card adventure-active";
            card.id = `adventure-card-${adv.id}`;
            card.tabIndex = -1;

            // История шагов
            let historyHtml = "";
            if (adventure.completedSteps.length > 0) {
                const items = adventure.completedSteps.map(s =>
                    `<div class="adventure-history-item ${s.passed ? '' : 'adventure-history-failed'}">`
                    + `<span class="adventure-history-check">${s.passed ? '\u2713' : '\u2717'}</span> ${s.choiceText}`
                    + (s.failText ? ` <span class="adventure-history-note">(${s.failText})</span>` : "")
                    + `</div>`
                ).join("");
                historyHtml = `<div class="adventure-history"><div class="adventure-history-label">Пройденные этапы:</div>${items}</div>`;
            }

            if (adventure.awaitingChoice) {
                // Шаг с выбором
                const step = adv.steps[adventure.currentStep];
                if (!step) return;

                const stepText = typeof step.text === "function" ? step.text(adventure.flags) : step.text;

                let choicesHtml = step.choices.map((choice, ci) => {
                    let reqParts = [];
                    let canChoose = !game.gameOver && !game.pendingRebirth;
                    let failedCheck = false;

                    // Стоимость рассчитывается по тем же флагам, что и при выборе.
                    const cost = typeof choice.cost === "function" ? choice.cost(adventure.flags) : choice.cost;
                    if (cost) {
                        if (cost.stones) {
                            const has = game.stones >= cost.stones;
                            reqParts.push(`<span class="${has ? 'adventure-req-met' : 'adventure-req-unmet'}">Цена: ${countedResource(cost.stones, "stones")}</span>`);
                            if (!has) canChoose = false;
                        }
                        if (cost.essence) {
                            const has = game.daoEssence >= cost.essence;
                            reqParts.push(`<span class="${has ? 'adventure-req-met' : 'adventure-req-unmet'}">Цена: ${cost.essence} эссенции</span>`);
                            if (!has) canChoose = false;
                        }
                        if (cost.pills) {
                            const has = game.pills >= cost.pills;
                            reqParts.push(`<span class="${has ? 'adventure-req-met' : 'adventure-req-unmet'}">Цена: ${countedResource(cost.pills, "pills")}</span>`);
                            if (!has) canChoose = false;
                        }
                        if (cost.dust) {
                            const has = game.artifactDust >= cost.dust;
                            reqParts.push(`<span class="${has ? 'adventure-req-met' : 'adventure-req-unmet'}">Цена: ${cost.dust} пыли</span>`);
                            if (!has) canChoose = false;
                        }
                    }

                    // Проверка стата (check может быть функцией от флагов)
                    const resolvedCheck = game.getAdventureCheck(adv, choice, adventure.flags);
                    if (resolvedCheck) {
                        if (resolvedCheck.strength) {
                            const value = game.strength + game.getArtifactBonus("strength");
                            const has = value >= resolvedCheck.strength;
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Сила: нужно ${resolvedCheck.strength} · у вас ${Number(value.toFixed(1))}</span>`);
                        }
                        if (resolvedCheck.spirit) {
                            const value = game.spirit + game.getArtifactBonus("spirit");
                            const has = value >= resolvedCheck.spirit;
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Дух: нужно ${resolvedCheck.spirit} · у вас ${Number(value.toFixed(1))}</span>`);
                        }
                        if (resolvedCheck.luck) {
                            const value = game.luck + game.getArtifactBonus("luck");
                            const has = value >= resolvedCheck.luck;
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Удача: нужно ${resolvedCheck.luck} · у вас ${Number(value.toFixed(1))}</span>`);
                        }
                        if (resolvedCheck.combatPower) {
                            const has = game.getCombatPower() >= resolvedCheck.combatPower;
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Боевая мощь: нужно ${resolvedCheck.combatPower} · у вас ${game.getCombatPower()}</span>`);
                        }
                        if (resolvedCheck.hasSect) {
                            const has = !!game.sect;
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Секта: ${has ? '\u2713' : '\u2717'}</span>`);
                        }
                        if (resolvedCheck.flag) {
                            const has = adventure.flags[resolvedCheck.flag] || (choice.altCheck && choice.altCheck.flag && adventure.flags[choice.altCheck.flag]);
                            failedCheck ||= !has;
                            if (!has && !choice.fail) canChoose = false;
                            reqParts.push(`<span class="${has ? 'adventure-check-pass' : 'adventure-check-fail'}">Особое условие ${has ? '\u2713' : '\u2717'}</span>`);
                        }
                    }

                    // Провал не блокирует, но показывает что check не пройден
                    if (game.isSoulTainted() && adv.id === "demon_lair" && choice.success?.flag === "purified")
                        reqParts.push(failedCheck ? "Скверна останется." : "Полное очищение Алтаря снимет скверну с души.");
                    const reqHtml = reqParts.length > 0 ? `<div class="adventure-choice-reqs">${reqParts.join(" | ")}</div>` : "";
                    const failureHint = failedCheck && choice.fail ? `<div class="adventure-check-fail">Этот выбор приведёт к неудаче.${cost ? " Плата не вернётся." : ""}</div>` : "";
                    const durationText = years => years > 0 ? countedResource(years, "years") : "сразу";
                    const successDuration = game.getAdventureChoiceDuration(adv,choice,choice.success);
                    const failDuration = choice.fail ? game.getAdventureChoiceDuration(adv,choice,choice.fail) : successDuration;
                    const duration = failedCheck ? failDuration : successDuration;
                    const description = failedCheck ? choice.fail?.description ?? choice.description : choice.description;
                    const durationHtml = successDuration !== failDuration
                        ? `<div class="adventure-choice-duration">При успехе: ${durationText(successDuration)} · При неудаче: ${durationText(failDuration)}</div>`
                        : duration > 0 ? `<div class="adventure-choice-duration">${durationText(duration)}</div>` : "";

                    return `<button class="btn adventure-choice-btn ${!canChoose ? 'btn-disabled' : ''}" `
                        + `onclick="chooseAdventureUI(${idx}, ${ci})" ${!canChoose ? 'disabled' : ''}>`
                        + `<div class="adventure-choice-text">${choice.text}</div>`
                        + `<div class="adventure-choice-desc">${typeof description === "function" ? description(adventure.flags, game) : description}</div>`
                        + durationHtml
                        + reqHtml
                        + failureHint
                        + `</button>`;
                }).join("");

                card.innerHTML = `
                    <div class="adventure-card-header">
                        <span class="adventure-name">${adv.name}</span>
                        <span class="adventure-step">Этап ${adventure.currentStep + 1}/${adv.steps.length}</span>
                    </div>
                    ${historyHtml}
                    <div class="adventure-step-text">${stepText}</div>
                    <div class="adventure-choices">${choicesHtml}</div>
                    <button class="btn btn-small btn-danger adventure-abandon" onclick="abandonAdventureUI(${idx})" ${game.gameOver || game.pendingRebirth ? "disabled" : ""}>Отказаться</button>
                `;
            } else {
                // В процессе — прогресс-бар (для приключений с duration)
                const {pct, timeLeft} = adventureStepProgress(adventure);

                card.innerHTML = `
                    <div class="adventure-card-header">
                        <span class="adventure-name">${adv.name}</span>
                        <span class="adventure-step">Этап ${adventure.currentStep + 1}/${adv.steps.length}</span>
                    </div>
                    ${historyHtml}
                    ${adventure.stepDuration > 0 ? `
                    <div class="adventure-progress-container" data-adv-idx="${idx}">
                        <div class="adventure-progress-bar" style="width:${pct}%"></div>
                        <span class="adventure-progress-text">${pct}% · осталось ${timeLeft} ${_plural(timeLeft, 'год', 'года', 'лет')}</span>
                    </div>` : ''}
                    <button class="btn btn-small btn-danger adventure-abandon" onclick="abandonAdventureUI(${idx})" ${game.gameOver || game.pendingRebirth ? "disabled" : ""}>Отказаться</button>
                `;
            }

            container.appendChild(card);
        });
    }

    // ── Слухи ──
    if (hasRumors) {
        const rumorHeader = document.createElement("h3");
        rumorHeader.textContent = "Слухи";
        container.appendChild(rumorHeader);
        const busy = game.isTravelBusy();
        if (busy && !(hasActive && game.expedition)) {
            const notice = document.createElement("div");
            notice.className = "adventure-busy";
            notice.textContent = !game.expedition ? "Сначала завершите текущее приключение"
                : game.getActiveBodyPerks().autoExpedition && game._autoExpeditionEnabled !== false
                    ? "Отключите автоповтор в «Походах» и дождитесь возвращения."
                    : "Доступно после возвращения из похода.";
            container.appendChild(notice);
        }

        game.adventureRumors.forEach((rumor) => {
            const adv = ADVENTURES.find(a => a.id === rumor.id);
            if (!adv) return;

            const isAscend = rumor.id.startsWith("ascend_") || rumor.id.startsWith("ascend2_");
            const yearsLeft = isAscend ? Infinity : Math.max(0, 100 - (game.years - rumor.appearedYear));
            const cost = adv.ascendCost || {};
            const hasEntryCost = (!cost.stones || game.stones >= cost.stones) && (!cost.essence || game.daoEssence >= cost.essence) && (!cost.dust || game.artifactDust >= cost.dust);
            const canAccept = !game.gameOver && !game.pendingRebirth && !busy
                && (adv.condition(game) || game.canKeepAscensionRumor(adv.id))
                && !game.completedAdventures.includes(adv.id) && hasEntryCost;

            const info = game.getAdventureRumorInfo(adv);

            const card = document.createElement("div");
            card.className = "adventure-card adventure-rumor";
            card.id = `adventure-card-${adv.id}`;
            card.tabIndex = -1;
            card.innerHTML = `
                <div class="adventure-card-header">
                    <span class="adventure-name">${info.name}</span>
                    ${isAscend ? '<span class="adventure-rumor-timer" style="color:#eebb44">\u2728 Постоянное</span>' : `<span class="adventure-rumor-timer">Истекает через ${yearsLeft} ${_plural(yearsLeft, 'год', 'года', 'лет')}</span>`}
                </div>
                <div class="adventure-desc">${info.description}</div>
                ${adv.ascendCost ? `<div class="adventure-reqs-summary" style="color:#cc7a3a">\u2728 Стоимость: ${adv.ascendCost.stones ? adv.ascendCost.stones + " камней" : ""}${adv.ascendCost.essence ? ", " + adv.ascendCost.essence + " эссенции" : ""}${adv.ascendCost.dust ? ", " + adv.ascendCost.dust + " пыли" : ""}</div>` : ""}
                ${busy ? "" : `<div class="adventure-actions">
                    ${canAccept
                        ? `<button class="btn btn-small btn-primary" onclick="acceptAdventureUI('${adv.id}')">Начать приключение</button>`
                        : `<span class="adventure-busy">${!hasEntryCost ? "Недостаточно ресурсов для входа" : "Условия не выполнены"}</span>`
                    }
                </div>`}
            `;
            container.appendChild(card);
        });
    }
}

// До первой встречи с ивой не раскрываем название тела и будущие свойства.
function springRetryHints(level) {
    const actions = [
        "Вернитесь с добычей из Леса Духовных Трав. Сажать семя заново не нужно.",
        "Поделитесь ци с озером или оставьте Праотцу подношение из пыли.",
        "Понаблюдайте за стадом у водопоя или соберите кристаллы памяти в Руинах.",
        "Откройте дверь узнице или медитируйте в Бездне."
    ];
    const pending = SPRING_STAGES.flatMap((stage, i) => game.isSpringStageBlocked(i + 1)
        ? [`<p data-spring-retry="${i + 1}">${level ? `<strong>${stage.name}</strong> · ` : ""}${actions[i]}</p>`] : []);
    if (!pending.length) return "";
    const when = game.flags.betrayedSect ? "В другой жизни без предательства" : "Не предавая секту,";
    const what = pending.length === 1 ? "один из этих поступков" : "по одному поступку для каждого испытания";
    const instruction = !level && pending.length === 1
        ? game.flags.betrayedSect ? "Вернуться к иве можно в другой жизни без предательства." : "Ива ждёт вас. Не предавайте секту до возвращения."
        : `${when} повторите ${what}.`;
    return `<p>${instruction}</p>` + pending.join("");
}

// Доступ к семени остаётся и после того, как его сменила другая награда.
function renderSpringCard(container, open) {
    const spring = game.prestige.spring;
    const level = game.getSpringLevel(true);
    if (!spring?.marks.seed && !game.canPlantSpringSeed()) return;
    const retry = springRetryHints(level);
    const betrayed = game.flags.betrayedSect && level < 4;
    const card = document.createElement(level ? "details" : "section");
    card.className = "spring-card";
    if (!spring?.marks.seed) {
        card.innerHTML = '<strong>Семя Жизни</strong><p>В деревне Сотни Весен для таких семян держат свободные грядки. Если посадите семя, после перерождения сможете найти своё дерево. Бонус к карме за эту жизнь сохранится (+30%).</p>';
        const button = document.createElement("button");
        button.className = "btn btn-small btn-primary";
        button.textContent = "Оставить семя в Роще Ожидания";
        button.onclick = () => game.plantSpringSeed();
        card.appendChild(button);
    } else if (!level) {
        const warning = betrayed && spring.interval
            ? "<p>Вы предали секту. До перерождения дар ивы недоступен.</p>" : "";
        const hint = spring.interval ? "Вернитесь с добычей из Леса Духовных Трав. У своего дерева ищите дощечку с прежним именем."
            : "Семя посажено. После перерождения вернитесь в Лес Духовных Трав.";
        card.innerHTML = `<strong>Роща Ожидания</strong>${warning}${retry || `<p>${hint}</p>`}`;
    } else {
        const stages = SPRING_STAGES.slice(0, level);
        const current = stages[level - 1];
        const active = game.getSpringLevel() ? "Крестьянин" : "Дары действуют только у Крестьянина";
        const { end, birth } = spring.interval;
        const warning = betrayed ? "<p><strong>Вы предали секту.</strong> Открытые свойства и отметки сохраняются.</p>" : "";
        const hint = retry || (current.hint ? `<p><em>${current.hint}</em></p>` : "");
        const found = !retry && SPRING_STAGES[level]?.marks.find(key => spring.marks[key]);
        const trace = found ? {
            lake: "Вы уже поделились ци с озером.",
            gift: "Ладонь помнит тепло искры Праотца.",
            herd: "Вы уже провели десять лет у водопоя.",
            memory: "В кристалле памяти журчит ручей.",
            open: "Вы уже открыли дверь узнице.",
            breath: "Вы уже сидели в медитации у Сердца Бездны."
        }[found] : "";
        let year = 0;
        const history = stages.map(stage => {
            year = Math.max(year, ...stage.marks.map(key => spring.marks[key].year));
            return `<p><strong>${stage.name} · год ${year}</strong> · ${stage.effect}<br><em>${stage.story}</em></p>`;
        }).join("");
        const carry = level === 3 && (!spring.marks.breath || game.isSpringStageBlocked(4))
            ? "<p>Каждые два успешных похода в Бездну за прошлую жизнь сокращают путь Крестьянина к испытанию на один поход, максимум на пять.</p>" : "";
        const status = betrayed ? " · Новые ступени закрыты до перерождения" : retry ? " · Повторите испытание" : "";
        card.innerHTML = `<summary>★ Вечная Весна ${current.name} · ${active}${status}</summary>
            ${warning}${hint}${trace ? `<p>${trace}</p>` : ""}${carry}<p>Из книги смотрителей. «Год ${end}. Показался росток. Год ${birth}. Ива перестала расти». Число колец — ${birth - end}.</p>${history}`;
        card.open = !!open;
    }
    container.appendChild(card);
}

function acceptAdventureUI(adventureId) {
    game.acceptAdventure(adventureId);
    renderAdventures();
}

function chooseAdventureUI(adventureIdx, choiceIdx) {
    game.chooseAdventureOption(adventureIdx, choiceIdx);
    renderAdventures();
}

function abandonAdventureUI(idx) {
    game.abandonAdventure(idx);
    renderAdventures();
}
