// Подсказка на карточке описывает дар будущего героя. Внизу окна — точный перенос сейчас.
const BODY_LEGACY_HINTS = {
    peasant: "Одна оставшаяся пилюля ци.",
    merchant_son: "10% оставшихся камней, до 100.",
    wanderer_disciple: "Двойная скорость практики одной знакомой техники до прежнего уровня, максимум до 4-го.",
    alchemist_heir: "От 50% до 100% оставшейся пыли и эссенции по звёздам тела.",
    wandering_warrior: "С первой звезды кольцо переносит 10, 20 или 30 лучших вещей сверх надетых по Памяти.",
    demon_heir: "10% собственной боевой мощи (от 1 до 20). При угрозе демона базовый риск растёт на 5 п. п.",
    dao_hermit: "Одна знакомая техника начинается со 2-го уровня при повторном изучении.",
    sect_genius: "Первая секта примет как минимум во Внутренние Ученики.",
    fortune_child: "Две дополнительные единицы удачи.",
    ancient_smith: "Воля Дао, накопленная при неудачной заточке.",
    heavens_child: "Скидка до 30 камней на первый платный поход.",
    ancient_reincarnation: "Первая выбранная формация начинает как минимум с 1-го уровня.",
    golden_arhat: "Один неиспользованный Свиток Воли Дао.",
};

function legacyTechniqueName(id) {
    return TECHNIQUES_ORIGINAL_NAMES[id] || TECHNIQUES.find(t => t.id === id)?.name || "";
}

function describeBodyLegacy(legacy) {
    if (legacy?.trainingId) return `«${legacyTechniqueName(legacy.trainingId)}» получит ×2 опыта от практики до ур. ${legacy.trainingTarget}.`;
    if (legacy?.familiarId) return `«${legacyTechniqueName(legacy.familiarId)}» начнётся с ур. 2 при первом изучении.`;
    if (legacy?.combatPower) return `Боевая мощь +${legacy.combatPower}. Если встреча с демоном возможна, к базовому риску прибавляется 5 п. п. до применения защиты и ограничения.`;
    if (legacy?.recommendation) return BODY_LEGACY_HINTS.sect_genius;
    if (legacy?.travelCredit) return BODY_LEGACY_HINTS.heavens_child;
    if (legacy?.firstFormation) return BODY_LEGACY_HINTS.ancient_reincarnation;
    return "";
}

function renderLegacyPreview(bodyId) {
    const t = game.getRebirthInheritance(bodyId);
    const gear = t.equipment;
    const bodyName = id => REBIRTH_BODIES.find(b => b.id === id)?.name || "";
    const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const names = items => items.map(a => escape(a.name) + (a.enhance ? ` +${a.enhance}` : "")).join(", ");
    const amounts = [[t.stones, "Камни"], [t.pills, "Пилюли ци"], [t.dust, "Пыль"], [t.essence, "Эссенция"],
        [t.scrolls, "Свиток Воли Дао"], [t.luck, "Удача"], [t.will, "Воля Дао"]]
        .filter(([n]) => n > 0).map(([n, label]) => `${label} +${n}`);
    const parts = [];
    if (amounts.length) parts.push(`<p>${amounts.join(" · ")}</p>`);
    const breath = t.moon.some(batch => batch.id === "breath");
    if (t.moon.length) {
        parts.push(`<p id="legacy-moon">Лунное Озеро · ${t.moon.map(batch => escape(moonBatchName(batch))).join(", ")}.
            Только на следующую жизнь.${breath ? " Второе Дыхание займёт ячейку сокровища." : ""}</p>`);
    } else if (game.sect?.id === "moon_lake" && game.getMoonWorkshop().sealed.length) {
        parts.push("<p>Запечатанные партии Озера пропадут. Для передачи припасов нужно достичь Золотого Ядра. При старте с Ядра или выше нужен хотя бы один прорыв.</p>");
    }
    if (t.options.length) {
        const id = t.legacy.trainingId || t.legacy.familiarId;
        const options = t.options.map(tech => `<option value="${tech.id}" ${tech.id === id ? "selected" : ""}>${escape(legacyTechniqueName(tech.id))} · ур. ${game.techLevels[tech.id]}</option>`).join("");
        parts.push(`<label for="legacy-technique-choice">Знакомая техника</label>
            <select id="legacy-technique-choice" onchange="game.chooseBodyLegacy(this.value); renderRebirthContent()">${options}</select>`);
        const fromBook = game.getSelectedInheritance(bodyId) === id;
        const knownAtStart = fromBook
            || REBIRTH_BODIES.find(b => b.id === bodyId)?.startTechniques.includes(id);
        const required = TECHNIQUES.find(t => t.id === id)?.requirement?.realm || 0;
        const when = fromBook && required > game.getStartingRealmForBody(bodyId)
            ? `Книга откроет технику на ступени «${REALMS[required].name}».`
            : knownAtStart ? "Техника уже выбрана для начала пути." : "Технику предстоит получить заново.";
        const hidden = game.getHiddenTrainingRecord(id);
        parts.push(`<p>${when}
            ${t.legacy.trainingId && hidden > 1 ? `Скрытая секта уже помнит её до ур. ${hidden}. Ускорения не складываются.` : ""}</p>`);
    } else if (t.qualified && ["wanderer_disciple", "dao_hermit"].includes(t.from)) {
        parts.push("<p>Для памяти нужна техника от 2-го уровня. Уникальные техники тела и секты передать нельзя.</p>");
    }
    const gift = describeBodyLegacy(t.legacy);
    if (gift) parts.push(`<p>${escape(gift)}</p>`);
    if (t.qualified && t.from === "sect_genius" && !t.legacy) parts.push("<p>Новое тело уже даёт повышенный ранг. Рекомендация его не увеличит.</p>");
    if (t.legacy?.firstFormation && game.getActiveBodyPerks(bodyId).formationBonus) parts.push("<p>Действует более высокий стартовый уровень от нового тела.</p>");
    if (gear.slots) {
        const worn = gear.worn.filter(item => !breath || item.slot !== "treasure");
        const replaced = gear.worn.filter(item => breath && item.slot === "treasure");
        parts.push(`<p>Память артефактов · ${gear.worn.length} из ${gear.slots}${gear.freeSlots ? ` (от нового тела +${gear.freeSlots})` : ""}.
            ${worn.length ? `Будут надеты — ${names(worn)}.` : ""}
            ${replaced.length ? `В сумку — ${names(replaced)}.` : ""}
            ${!gear.worn.length ? "Нет надетых предметов." : ""}</p>`);
    }
    if (gear.canPrioritize) {
        parts.push(`<label class="legacy-armor"><input type="checkbox" id="legacy-armor-first" ${game.pendingRebirth.armorFirst ? "checked" : ""}
            onchange="game.prioritizeLifeArmor(this.checked); renderRebirthContent()">
            <span>Сначала сохранить броню с долголетием «${names([gear.armor])}». Она займёт одно место в Памяти.</span></label>`);
    }
    if (gear.ring.length) parts.push(`<details data-rebirth-detail="legacy-ring"><summary>В сумку из кольца Воина · ${gear.ring.length}</summary><p>${names(gear.ring)}</p></details>`);
    if (!t.qualified) parts.push("<p>Для нового дара тела нужно достичь Золотого Ядра и продвинуться хотя бы на одну подступень за жизнь.</p>");
    if (!parts.length) parts.push("<p>Условия передачи не выполнены. " + BODY_LEGACY_HINTS[t.from] + "</p>");
    return `<section class="v2-rebirth-summary" id="legacy-preview"><strong>Наследство · ${bodyName(t.from)} → ${bodyName(bodyId)}</strong>${parts.join("")}</section>`;
}
