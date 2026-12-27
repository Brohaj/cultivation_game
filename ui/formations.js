// Карточки формаций V2. Загружается после artifacts.js; игровые обработчики прежние.
(function () {
    const descriptions = {
        qiPillar: "В нефрите из Леса Духовных Трав золотые жилки сходятся, как у листа.",
        breakthroughAltar: "На месте первого прорыва основателя Нефритовой Чистоты в камне остались два следа босых ног.",
        bodyPagoda: "У Пещеры Древнего Зверя в основание пагоды вдавлены две ладони.",
        bladeArena: "На арене Ордена есть зарубки от каждого клинка и одна борозда шире меча.",
        alchemyFurnace: "На чертеже из Руин уцелел даже размер скамейки для того, кто раздувает мехи.",
        wisdomLibrary: "Алхимики Лунного Озера переписывают свитки из Руин вместе с заметками на полях.",
        absorptionAltar: "Кто положит на чёрный камень трофей, тот снова услышит шум минувшей схватки.",
        realmGate: "Отшельник соединил тропы тайных царств там, где сходятся ветры.",
        fateHall: "На Вершине Ветров можно проследить нить своей судьбы до первого узла."
    };

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function effectText(formation, level) {
        const amount = formatUiPercent(game.getFormationEffect(formation, level) * 100, 2);
        const effects = {
            qi: `+${amount} к накоплению ци`,
            techXpSpeed: `+${amount} к обучению техник`,
            pillEffect: `+${amount} к ци от пилюль`,
            karmaBonus: `+${amount} к карме за жизнь`,
            expeditionSpeed: `+${amount} к скорости походов`,
            combatPower: `+${amount} к боевой мощи`,
            dangerReward: `+${amount} к наградам опасных событий`,
            breakthroughBonus: `+${amount} к шансу прорыва`,
            demonReduction: game.flags.abyssDemonChoice === "accepted"
                ? `−${amount} к риску демона до множителя сделки ×0,6`
                : `−${amount} к шансу внутреннего демона при провале`
        };
        return effects[formation.effectKey] || formation.description;
    }

    function card(formation, selected, maxSlots, perks) {
        const closedLife = !!(game.gameOver || game.pendingRebirth || game.flags.abyssDemonChoice === "pending");
        const savedLevel = game.formations[formation.id] || 0;
        const level = selected ? savedLevel : savedLevel || Math.min(perks.formationBonus || 0, formation.maxLevel);
        const maximum = level >= formation.maxLevel;
        const nextLevel = level + 1;
        const daoReady = !formation.sect || (game.daoLevel || 0) >= nextLevel;
        const row = element("article", `formation-row v2-formation-card${selected ? " v2-formation-active" : ""}`);
        row.dataset.formationCard = formation.id;
        row.style.setProperty("--v2-formation-accent", formation.color);

        const heading = element("div", "v2-formation-heading");
        heading.appendChild(element("h4", "v2-formation-name", formation.name));
        heading.appendChild(element("span", "v2-formation-level", `${selected ? "Уровень" : "Старт"} ${level} / ${formation.maxLevel}`));
        row.appendChild(heading);

        const progress = element("div", "v2-formation-progress");
        progress.setAttribute("role", "progressbar");
        progress.setAttribute("aria-label", `Уровень формации «${formation.name}»${selected ? "" : " после выбора"}`);
        progress.setAttribute("aria-valuemin", "0");
        progress.setAttribute("aria-valuemax", String(formation.maxLevel));
        progress.setAttribute("aria-valuenow", String(level));
        const fill = element("span", "v2-formation-progress-fill");
        fill.style.width = `${Math.min(100, level / formation.maxLevel * 100)}%`;
        progress.appendChild(fill);
        row.appendChild(progress);
        row.appendChild(element("p", "v2-formation-lore", descriptions[formation.id] || window.V2_HELP?.formationLore?.[formation.id] || formation.description));

        const effect = element("p", "v2-formation-bonus");
        effect.appendChild(element("span", "v2-formation-bonus-label", selected ? level ? "Сейчас: " : "С уровня 1: " : level ? "После выбора: " : "За уровень: "));
        const active = formation.id === "wardCircle" ? Math.min(game.daoLevel, level) : level;
        effect.appendChild(document.createTextNode(level && !active ? "нужно Дао 1" : effectText(formation, active || 1)));
        effect.title = formation.description;
        row.appendChild(effect);
        if (formation.id === "wardCircle") {
            const hint = level > active ? `Дао ограничивает защиту. Действует ${active} из ${level} ур. ` : "";
            const levels = [8, 12, 16].map(n => (game.getFormationEffect(formation, n) * 100).toLocaleString("ru-RU", {maximumFractionDigits: 2}));
            row.appendChild(element("p", "v2-formation-lore", hint + (game.isSoulTainted() ? "Скверна вдвое ослабляет Круг. " : "")
                + `Ур. 8 / 12 / 16 снижают риск на ${levels.join(" / ")} п. п.`));
        }
        if (formation.id === "alchemyFurnace" && game.sect?.id === "moon_lake") {
            const bonus = level < 5 ? "С ур. 5 рецепты требуют на 10% меньше пыли."
                : level < 10 ? "С ур. 10 можно запасти две защиты."
                : level < 15 ? "С ур. 15 защита восстанавливается за 40 лет."
                : level < 20 ? "С ур. 20 Полная Луна даёт 50% шкалы ци." : "Все улучшения лунных рецептов открыты.";
            row.appendChild(element("p", "v2-formation-lore", bonus));
        }
        if (formation.id === "wardCircle" && selected) {
            const raw = game.getDemonChance();
            const previewLevel = Math.min(nextLevel, formation.maxLevel);
            const protection = game.getDemonProtection() + (maximum || !daoReady ? 0 :
                game.getFormationEffect(formation, previewLevel) - game.getFormationEffect(formation, active));
            const after = game.getEffectiveDemonChance(protection);
            const reserve = Math.max(0, protection - raw);
            const pct = v => formatUiPercent(v * 100, 2);
            const preview = element("p", "v2-formation-bonus",
                `Демон при провале: ${pct(game.getEffectiveDemonChance())}${maximum || !daoReady ? "" : ` → ${pct(after)}`}. Запас защиты${maximum || !daoReady ? "" : " после улучшения"}: ${pct(reserve)}.`);
            preview.title = "Запас — снижение сверх текущего риска. Он пригодится при более трудном прорыве.";
            row.appendChild(preview);
        }

        const action = element("div", "v2-formation-footer");
        if (!selected) {
            const canSelect = !closedLife && game.selectedFormations.length < maxSlots;
            action.appendChild(element("span", "v2-formation-condition", canSelect ? "Займёт 1 место" : closedLife ? "Путь завершён" : "Все места заняты"));
            const button = element("button", "btn btn-small btn-primary-outline v2-formation-button", "Выбрать · бесплатно");
            button.type = "button";
            button.dataset.formationSelect = formation.id;
            button.disabled = !canSelect;
            button.title = "Выбор сохраняется до новой жизни. Оплаченный «Пересмотр пути» позволяет одну замену с потерей уровней.";
            button.addEventListener("click", () => selectFormationUI(formation.id));
            action.appendChild(button);
        } else if (maximum) {
            action.appendChild(element("span", "v2-formation-complete", "Формация завершена · максимальный уровень"));
        } else {
            const step = element("div", "v2-formation-next");
            step.appendChild(element("span", `v2-formation-condition${daoReady ? " v2-formation-ready" : " v2-formation-needs-dao"}`, formation.sect ? `Следующий уровень: Дао ${nextLevel}` : `Следующий уровень: ${nextLevel}`));
            action.appendChild(step);
            const {cost, used} = game.getFormationUpgradeQuote(formation.id);
            if (used) {
                const credit = game.getFormationRespecCredit(formation.id);
                row.appendChild(element("p", "v2-formation-bonus",
                    `Скидка за пересмотр пути · остаток ${credit} ◇, в цене учтено ${used} ◇.`));
            }
            const multiplier = game.getFormationLevelPriceMult(formation.id, nextLevel);
            const button = element("button", "btn btn-small btn-secondary v2-formation-button");
            button.type = "button";
            button.dataset.formation = formation.id;
            // update.js обновляет доступность кнопок с data-cost только по камням.
            // При нехватке Дао этот атрибут появится после следующего полного рендера.
            if (daoReady && !closedLife) button.dataset.cost = String(cost);
            button.appendChild(document.createTextNode("Улучшить "));
            const price = element("span", "v2-resource-stones v2-formation-price");
            price.appendChild(element("span", "v2-formation-stone-icon", "◇"));
            price.firstChild.setAttribute("aria-hidden", "true");
            price.appendChild(document.createTextNode(` ${cost.toLocaleString("ru-RU")}`));
            button.appendChild(price);
            button.disabled = closedLife || !daoReady || game.stones < cost;
            button.title = `Уровень ${nextLevel}: ${effectText(formation, nextLevel)}. Улучшение стоит ${cost} духовных камней.${!daoReady ? ` Сначала развейте путь секты до Дао ${nextLevel}.` : ""}`;
            if (multiplier > 1) button.title += ` На этом уровне цена умножается на ${multiplier.toLocaleString("ru-RU")} до скидки.`;
            button.setAttribute("aria-label", `Улучшить ${formation.name} до уровня ${nextLevel} за ${cost} духовных камней`);
            button.addEventListener("click", () => buyFormationUI(formation.id));
            action.appendChild(button);
        }
        row.appendChild(action);
        return row;
    }

    window.renderFormations = function renderFormations() {
        if (deferUIRender(renderFormations)) return;
        const container = document.getElementById("formations-list");
        if (!container) return;
        container.classList.add("v2-formations-list");
        if (game.realmIndex < 3) {
            container.replaceChildren();
            return;
        }
        const perks = game.getActiveBodyPerks();
        const maxSlots = MAX_FORMATION_SLOTS + (perks.formationSlots || 0)
            + (game.prestige.karmaUpgrades.formationSlot || 0) + game.getEraFormationSlotBonus();
        const fragment = document.createDocumentFragment();
        const count = document.getElementById("v2-formation-summary");
        if (count) count.textContent = `· ${game.selectedFormations.length}/${maxSlots}`;

        const unlocked = game.prestige.unlockedFormations || [];
        const sect = game.sect && SECTS.find(s => s.id === game.sect.id);
        const secondPlan = sect?.formations[1];
        if (secondPlan && !unlocked.includes(secondPlan)) {
            const formation = CULT_FORMATIONS.find(f => f.id === secondPlan);
            const rank = getSectRanks(sect.id)[game.getSectFormationRank()];
            const hint = element("p", "v2-formations-rule", `Чертёж «${formation.name}» откроется в ранге «${rank.name}».`);
            hint.title = formation.description;
            fragment.appendChild(hint);
        }
        const chosen = game.selectedFormations.map(id => CULT_FORMATIONS.find(f => f.id === id)).filter(Boolean);
        const available = CULT_FORMATIONS.filter(f => !game.isFormationSelected(f.id) && (!f.sect || unlocked.includes(f.id)));
        for (const [title, formations, selected] of [["Действующие", chosen, true], ["Доступные для выбора", available, false]]) {
            if (!formations.length) continue;
            const group = element("div", "v2-formations-group");
            if (!selected) group.appendChild(element("h4", "v2-formations-group-title", title));
            const grid = element("div", "v2-formations-grid");
            grid.setAttribute("aria-label", title);
            for (const formation of formations) grid.appendChild(card(formation, selected, maxSlots, perks));
            group.appendChild(grid);
            fragment.appendChild(group);
        }
        if (!chosen.length && !available.length && !sect) fragment.appendChild(element("p", "v2-formations-empty", "Вступите в секту, чтобы получить первый чертёж формации."));
        if (typeof renderFormationRespec === "function") renderFormationRespec(fragment);
        container.replaceChildren(fragment);
    };
})();
