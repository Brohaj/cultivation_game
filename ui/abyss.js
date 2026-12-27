// Нативное окно исключает действия с фоновыми панелями до решения, в том числе с клавиатуры.
function syncAbyssChoiceUI() {
    const dialog = document.getElementById("abyss-choice");
    if (!dialog) return;
    if (game.flags.abyssDemonChoice !== "pending" || game.pendingRebirth || game.gameOver) {
        if (dialog.open) dialog.close();
        return;
    }
    const next = game.getDemonSetback();
    const reflected = game.getMirrorSect() === "abyss_cult";
    document.getElementById("abyss-school").textContent = (reflected ? "Зеркало Сердца Дао" : "Культ Бездны") + " · один выбор за жизнь";
    document.getElementById("abyss-risk").closest("section").hidden = reflected;
    document.getElementById("abyss-soul-warning").hidden = game.getLifePeakRealm() >= 10;
    const losses = [
        next.spring ? `Вечная Весна сохранит ступень и уровни Дао. Подуровень ${game.subLevel} → ${next.subLevel}. Ци и опыт текущего уровня Дао сгорят.`
            : `«${REALMS[game.realmIndex].name}» → «${REALMS[next.realmIndex].name}», первый подуровень. Вы потеряете всю ци.`,
        `Сила −${game.strength - next.strength}, дух −${game.spirit - next.spirit}, удача −${game.luck - next.luck}.`
    ];
    if (next.daoLoss) losses.push(`Дао −${next.daoLoss} ур.`);
    if (next.hiddenDao) losses.push("Уровни Дао сохранятся. Опыт текущего уровня обнулится.");
    if (next.hiddenGuard) {
        const reason = next.hiddenGuardMastery === 4 ? "При повторном откате четыре освоенные техники" : "Пять освоенных техник";
        losses.push(`${reason} сохранят предел жизни до восстановления или ухода из Скрытой Секты. Эта защита сработает лишь раз за жизнь.`);
    }
    if (next.secondBreath) losses.push(`Второе Дыхание рассыплется и даст ${next.secondBreath.until - game.years} лет на восстановление.`);
    document.getElementById("abyss-setback").textContent = losses.join(" ");
    const age = document.getElementById("abyss-age");
    const lethal = game.characterAge() >= next.maxAge;
    age.classList.toggle("abyss-fatal", lethal);
    age.textContent = `Ваш возраст — ${game.characterAge()}. Предел жизни после отката — ${next.maxAge}.`
        + (lethal ? " Без продления жизни вы умрёте в следующем году." : "");
    const percent = chance => (chance * 100).toLocaleString("ru-RU", {maximumFractionDigits: 2}) + "%";
    const reduced = game.getEffectiveDemonChance(game.getDemonProtection(), true);
    document.getElementById("abyss-risk").textContent =
        `Риск при текущих условиях ${percent(game.getEffectiveDemonChance())} → ${percent(reduced)}.`;
    const preview = Object.create(game);
    preview.flags = { ...game.flags, abyssDemonChoice: "devoured", mirrorDevour: reflected };
    if (game.flags.hiddenRecovery?.age) preview.flags.hiddenRecovery = {
        ...game.flags.hiddenRecovery, age: Math.floor(game.flags.hiddenRecovery.age * .75)
    };
    const fatal = game.characterAge() >= preview.maxAge();
    const devour = document.getElementById("abyss-devour");
    devour.classList.toggle("abyss-fatal", fatal);
    devour.textContent = `Вы избежите отката и ничего не будете должны демону. До конца жизни накопление ци +${percent(preview.getDevourBonus())}. Предел жизни ${game.maxAge()} → ${preview.maxAge()}. Риск встречи прежний.`
        + (fatal ? " Без продления жизни вы умрёте в следующем году." : "");
    if (!dialog.open) dialog.showModal();
}

// Статичные кнопки не теряют фокус при накоплении ци и смене доступного обряда.
function updateSoulCleansing() {
    const panel = document.getElementById("soul-cleansing");
    if (!panel) return;
    const tainted = game.isSoulTainted();
    const pact = game.willTaintSoul();
    const warning = document.getElementById("soul-rebirth-warning");
    document.getElementById("soul-pact").hidden = !pact;
    warning.hidden = !pact && !tainted;
    const options = document.getElementById("soul-options");
    options.hidden = !tainted || !!game.pendingRebirth || game.gameOver;
    if (options.hidden && panel.open) panel.close();
    if (warning.hidden) return;
    const write = (node, text) => {
        if (node.textContent !== text) node.textContent = text;
    };
    write(warning, pact ? "Вы приняли демона. Если рассеете культивацию сейчас, скверна перейдёт в следующее тело."
        : "Перерождение не снимет скверну. Способы очищения доступны во вкладке «Культивация».");
    if (options.hidden) return;

    const { karma, fight, moon, altar } = game.getSoulCleansing();
    const ready = karma.ready || fight.ready || moon.ready;
    write(options, "Душа осквернена · " + (ready ? "Выбрать обряд"
        : altar.ready ? "Очищение доступно в приключении" : "Способы очищения"));
    const route = (id, info, progress) => {
        const status = document.getElementById("soul-" + id + "-status");
        write(status, [progress, info.reason].filter(Boolean).join(" "));
        const button = document.getElementById("soul-cleanse-" + id);
        if (button) button.disabled = !info.ready;
    };
    write(document.getElementById("soul-cleanse-karma"), "Отдать " + karma.cost + " кармы");
    route("karma", karma, `Свободная карма ${game.prestige.karma}/${karma.cost}.`);
    const charge = Math.min(100, Math.floor(game.qi / game.qiNeeded() * 100));
    route("fight", fight, `Боевая мощь ${fight.power}/${fight.requiredPower}, шкала ци ${charge}%. Если условия выполнены, победа гарантирована.`);
    const moonKnown = game.sect?.id === "moon_lake" && game.getSectRankIndex() >= 2 && game.flags.moonRuins >= 3;
    document.getElementById("soul-moon-status").closest(".soul-route").hidden = !moonKnown;
    if (moonKnown) {
        const pills = Math.min(game.refinedPills, moon.refined);
        route("moon", moon, `Очищенные пилюли ${pills}/${moon.refined}, пыль ${game.artifactDust}/${moon.dust}, эссенция ${game.daoEssence}/${moon.essence}.`
            + (moon.pills ? ` Обычные пилюли для очистки ${game.pills}/${moon.pills}. Расход пыли уже учтён.` : ""));
    }
    document.getElementById("soul-altar-status").closest(".soul-route").hidden = !altar.atAltar;
    if (altar.atAltar) route("altar", altar, `Дух с экипировкой ${altar.spirit}/${altar.requiredSpirit}. Полное очищение Алтаря праведной ци снимет скверну.`);
}

function updateSectDefense() {
    const panel = document.getElementById("sect-defense");
    if (!panel) return;
    const button = document.getElementById("bind-jade-seal");
    const seal = game.getJadeSeal();
    let text = "";
    button.hidden = true;
    if (seal.equipped && !seal.used && (seal.reflected || seal.points)) {
        text = `Печать · ${seal.points}/${seal.cost} · ${seal.reflected ? "медитируйте с полной ци" : "вместо +10 п. п. к шансу прорыва"}`;
        button.hidden = !seal.canSeal;
        button.title = "Когда первая защита иссякнет, печать один раз отразит демона на этой ступени. При прорыве техника должна быть активна. Вы потеряете ци и опыт текущего уровня Дао.";
    } else if (game.flags.jadeSeal === game.realmIndex) {
        text = seal.ready ? "Печать готова · сохранит ступень и подуровень" : "Печать спит · активируйте технику";
    } else if (game.sect?.id === "crimson_flame" || game.getMirrorSect() === "crimson_flame") {
        const battle = game.getFlameBattle();
        if (battle.enabled) text = `Бой с демоном · ${battle.power} / ${battle.difficulty} мощи · победа ${(battle.chance * 100).toLocaleString("ru-RU",{maximumFractionDigits:1})}%`;
        if (game.flags.flameVictory) text += (text ? " · " : "") + "За победу +5 п. п. к шансу прорыва";
    }
    panel.hidden = !text;
    if (text) document.getElementById("sect-defense-text").textContent = text;
}
