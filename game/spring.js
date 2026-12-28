// Вечная Весна занимает место Крестьянина при выборе следующей жизни.
// Происхождение, его освоение и наследство по-прежнему хранятся под id peasant.
const SPRING_TRIALS = {
    ascend2_spirit_forest: ["lake", "gifted_qi"],
    ascend_beast_cave: ["gift", "offered"],
    ascend2_beast_cave: ["herd", "observed", "observed_fail"],
    ascend_forgotten_ruins: ["memory", "ascended_practical"],
    ascend2_forgotten_ruins: ["open", "opened", "opened_fail"],
    ascend_demon_abyss: ["breath", "meditated", "meditated_fail"]
};
const SPRING_STAGES = [
    { name: "I · Земля", marks: ["home"], effect: "+30% к пределу жизни.",
        story: "Вы поворачиваете дощечку на красном шнуре и прикладываете запястье к рисунку смотрительницы. Рука теперь другая. У золотой жилки на конце всё тот же крючок.",
        hint: "В книге смотрителей детской рукой выведено «Озеро под корнями тоже хочет пить». Рядом нарисован огромный зверь. Его с ладони кормят пылью." },
    { name: "II · Огонь", marks: ["lake", "gift"], effect: "При обычном провале возвращается 35% потерянной ци после удержания и Железного Тела.",
        bonus: "При обычном провале возвращает 35% потерянной ци.",
        story: "Вы помните, как грела ладонь искра Праотца. Теперь это тепло разливается от запястья до локтя. Следом тянется золотая жилка.",
        hint: "Из письма хранителя Архива охотникам Ордена. «Мне нужен кристалл памяти с записью водопоя в Угодьях. Хочу увидеть, как пасётся стадо. На этот раз оставьте лук дома»." },
    { name: "III · Вода", marks: ["herd", "memory"], effect: "+30% к скорости постижения Дао. При обычном провале весь опыт Дао сохраняется.",
        bonus: "Скорость Дао +30%. Обычный провал сохраняет опыт Дао.",
        story: "Золотая жилка добралась до ключицы. Теперь между ударами сердца вы слышите, как стадо переходит ручей.",
        hint: "Из журнала караула Запретного Архива. «Сегодня дверь камеры открылась от сквозняка. Опять наставник медитирует на краю Бездны. Передайте ему, что засов у нас последний»." },
    { name: "IV · Воздух", marks: ["open", "breath"], effect: "Откат от демона сохраняет ступень, её предел жизни и уровни Дао. Первый откат оставит I подуровень, следующие удержат до II, III и IV. Счёт отдельный для каждой ступени и жизни. Ци, опыт текущего уровня Дао и часть характеристик теряются.",
        bonus: "При откате от демона сохраняет ступень, её предел жизни и уровни Дао.",
        story: "Вы набрали воздуха на четыре счёта. Под рёбрами одна за другой отозвались четыре точки. Когда-то вы видели их на свитке из дупла." }
];

// Поступки можно совершать в любом порядке. Свойства открываются по порядку.
function completedSpringStages(marks) {
    if (!marks?.home) return 0;
    if (!marks.lake || !marks.gift) return 1;
    if (!marks.herd || !marks.memory) return 2;
    return marks.open && marks.breath ? 4 : 3;
}

Object.assign(game, {
    isSpringStageBlocked(level) {
        return !!this.prestige.spring?.blockedStages?.includes(level);
    },

    getSpringLevel(permanent = false) {
        if (!permanent && (this.prestige.lastBody !== "peasant" || !this.flags.springBody)) return 0;
        const spring = this.prestige.spring;
        const firstBlocked = spring?.blockedStages?.[0];
        return firstBlocked ? firstBlocked - 1 : completedSpringStages(spring?.marks);
    },

    // У родившегося Крестьянина и его следующего воплощения могут быть разные имена.
    getBodyProfile(bodyId, forRebirth = false) {
        const body = REBIRTH_BODIES.find(b => b.id === bodyId);
        const level = bodyId === "peasant" ? this.getSpringLevel(forRebirth) : 0;
        if (!level) return body;
        return {
            ...body, springLevel: level, color: "#d2adff",
            name: "Вечная Весна " + SPRING_STAGES[level - 1].name,
            perkDesc: [body.perkDesc, ...SPRING_STAGES.slice(0, level).map(s => s.bonus || s.effect)].join(" "),
            description: "На дощечке у ивы вы узнаёте своё прежнее имя. Ниже кто-то оставил место для следующего.",
            opening: "Вы просыпаетесь от тихого стука в окно. Ветка ивы касается стекла в такт вашему пульсу."
        };
    },

    _markSpring(key) {
        const spring = this.prestige.spring ??= { marks: {} };
        const { marks } = spring;
        const retry = !this.flags.betrayedSect && spring.blockedStages?.find(n => SPRING_STAGES[n - 1].marks.includes(key));
        if (marks[key] && !retry) return;
        const before = this.getSpringLevel(true);
        const ready = completedSpringStages(marks);
        marks[key] = { year: this.years, life: this.prestige.totalRebirths + 1 };
        if (retry) {
            spring.blockedStages = spring.blockedStages.filter(n => n !== retry);
            if (!spring.blockedStages.length) delete spring.blockedStages;
        }
        // Одно возвращение к иве может завершить сразу несколько ступеней.
        // Уже выданные в этой или прошлых жизнях свойства остаются навсегда.
        const completed = completedSpringStages(marks);
        if (this.flags.betrayedSect && completed > ready) {
            const blocked = spring.blockedStages ??= [];
            for (let n = ready + 1; n <= completed; n++) blocked.push(n);
            this.logPersonal("spring", "После предательства секты золотая жилка потускнела. В другой жизни без предательства повторите по одному поступку за каждый пропущенный дар.", "danger");
            return;
        }
        const after = this.getSpringLevel(true);
        // Запоминаем и отрицательный ответ, чтобы при загрузке отличить эту
        // жизнь от старых сохранений, где Весна начинала действовать у ивы.
        if (!before && after) this.flags.springBody = false;
        if (after === before && key !== "seed") {
            this.logPersonal("spring", marks.seed || this.flags.ancient_tree_seed
                ? "Золотая жилка на запястье дрогнула."
                : "Вы нащупали пульс. Между двумя ударами под пальцами что-то дрогнуло.", "event");
        }
        for (let i = before; i < after; i++) {
            const stage = SPRING_STAGES[i];
            const name = `Вечная Весна ${stage.name}`;
            const gift = i === 0
                ? `При перерождении вместо Крестьянина можно выбрать тело «${name}».`
                : this.getSpringLevel() ? `${name}. ${stage.effect}` : `Открыт новый дар тела «${name}».`;
            this.recordPersonalEvent("spring", `${stage.story} ${gift}`);
            addLog(stage.story, "event", { important: true });
            addLog(gift, "reward", { important: true });
        }
    },

    recordSpringTrial(adventure) {
        const trial = SPRING_TRIALS[adventure.id];
        if (trial && trial.slice(1).some(flag => adventure.flags?.[flag])) this._markSpring(trial[0]);
    },

    canPlantSpringSeed() {
        return !!this.flags.ancient_tree_seed && !this.prestige.spring?.marks.seed
            && !this.gameOver && !this.pendingRebirth && this.flags.abyssDemonChoice !== "pending";
    },

    plantSpringSeed() {
        if (!this.canPlantSpringSeed()) return false;
        this._markSpring("seed");
        // Семя сохраняет общий с Садом множитель кармы до конца этой жизни.
        this.recordLoreEntry("forest", "entrusted");
        this.recordPersonalEvent("spring", FOREST_LORE.additions.entrusted.log);
        saveGame();
        updateUI();
        return true;
    },

    // Вызывать только в подтверждённом перерождении, после выбора нового тела
    // и расчёта мирового года. Ни один дополнительный бросок не нужен.
    prepareSpringRebirth() {
        const spring = this.prestige.spring;
        if (spring?.marks.seed?.life === this.prestige.totalRebirths && !spring.interval) {
            spring.interval = { end: this.years, birth: this.prestige.worldAge };
        }
        // Скидка на порог испытания не добавляет мнимых побед в статистику.
        if (this.prestige.lastBody !== "peasant" || this.getSpringLevel(true) !== 3
            || (spring.marks.breath && !this.isSpringStageBlocked(4))) return 0;
        return Math.min(5, Math.floor((this.expeditionCompletions.demon_abyss || 0) / 2));
    },

    findSpringWillow() {
        const spring = this.prestige.spring;
        if (!spring?.interval || spring.marks.seed.life > this.prestige.totalRebirths) return;
        if (spring.marks.home) {
            if (!this.isSpringStageBlocked(1) || this.flags.betrayedSect) return;
            this._markSpring("home");
            if (this.flags.secondBreath) this.syncSecondBreath();
            return;
        }
        const { end, birth } = spring.interval;
        const home = `В Роще Ожидания на иве висит дощечка с вашим прежним именем. В книге смотрителей хранится срез ветви. Число колец — ${birth - end}. Ива перестала расти в год вашего рождения.`;
        this.recordLoreEntry("forest", "home", home);
        this.recordPersonalEvent("spring", home);
        this._markSpring("home");
        if (this.flags.secondBreath) this.syncSecondBreath();
        return true;
    },

    refundSpringQi(loss) {
        if (this.getSpringLevel() < 2) return;
        const refund = Math.floor(loss * 35 / 100);
        if (refund <= 0) return;
        this.qi += refund;
        addLog(`Вечная Весна вернула ${refund} ци.`, "reward", { important: true });
    },

    withSpringSetback(setback) {
        if (this.getSpringLevel() !== 4) return setback;
        const falls = this.flags.springMemory?.[this.realmIndex]?.falls || 0;
        return { ...setback, spring: true, lost: 0, realmIndex: this.realmIndex,
            subLevel: Math.min(this.subLevel, 1 + falls), maxAge: this.maxAge(), daoLoss: 0 };
    },

    rememberSpringSetback(setback) {
        if (!setback.spring) return;
        const memory = this.flags.springMemory ??= {};
        const record = memory[this.realmIndex] ??= { highest: 1, falls: 0 };
        record.highest = Math.max(record.highest, this.subLevel);
        record.falls = Math.min(SUB_LEVELS - 1, record.falls + 1);
    }
});
