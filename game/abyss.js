const SECOND_BREATH_YEARS = { short: 300, long: 500, adaptive: 200 };

// Последствия внутреннего демона одинаковы при обычной встрече и при отказе от сделки.
Object.assign(game, {
    getDevourBonus() {
        return this.flags.abyssDemonChoice === "devoured" ? (this.flags.mirrorDevour ? .15 : .25) : 0;
    },

    canOfferDemonChoice() {
        return !this.isSoulTainted() && !this.flags.abyssDemonChoice &&
            (this.sect?.id === "abyss_cult" || this.getMirrorSect() === "abyss_cult");
    },

    isSoulTainted() {
        return this.prestige.soulTainted === true;
    },

    willTaintSoul() {
        return this.flags.abyssDemonChoice === "accepted" &&
            Math.max(this.getLifePeakRealm(), this.pendingRebirth?.peakRealm || 0) < 10;
    },

    getSoulCleansing() {
        const closed = !this.isSoulTainted() ? "Душа чиста." :
            this.gameOver || this.pendingRebirth ? "Эта жизнь завершена." :
            this.flags.abyssDemonChoice === "pending" ? "Сначала ответьте демону." : "";
        const blocked = closed || (this.isTravelBusy() ? "Сначала вернитесь из похода или приключения." : "");
        const status = (reason, details) => ({...details, ready: !reason, reason});
        const {karma: cost, power: requiredPower, refined, essence} = SOUL_RITES;
        const power = this.getCombatPower();
        const {pills, totalDust: dust} = this.getMoonRecipeCost(SOUL_RITES);
        const lair = ADVENTURES.find(a => a.id === "demon_lair");
        const choice = lair.steps[1].choices.find(c => c.success?.flag === "purified");
        const requiredSpirit = this.getAdventureCheck(lair, choice).spirit;
        const spirit = this.spirit + this.getArtifactBonus("spirit");
        const trip = this.activeAdventures.find(a => a.id === lair.id);
        const atAltar = trip?.currentStep === 1 && trip.awaitingChoice;
        const altarPassed = this.completedAdventures.includes(lair.id) ||
            trip?.completedSteps?.some(step => step.stepIdx === 1);
        const moonClosed = this.isBetrayedSect("moon_lake") ||
            (this.sect && this.sect.id !== "moon_lake" && this.flags.betrayedSect);
        return {
            karma: status(blocked || (this.realmIndex < 4 ? "Достигните Зарождающейся Души." :
                this.prestige.karma < cost ? `Не хватает ${cost - this.prestige.karma} ед. кармы.` : ""), {cost}),
            fight: status(blocked || (this.realmIndex < 6 ? "Достигните Слияния с Пустотой." :
                power < requiredPower ? "Увеличьте боевую мощь." :
                this.qi < this.qiNeeded() ? "Заполните шкалу ци." : ""), {power, requiredPower}),
            moon: status(blocked || (moonClosed ? "В этой жизни путь в Лунное Озеро закрыт." :
                this.sect?.id !== "moon_lake" ? "Вступите в Лунное Озеро." :
                this.getSectRankIndex() < 2 ? "Достигните ранга Ядрового Ученика." :
                (this.flags.moonRuins || 0) < 3 ? `Успешные походы в Руины в рядах Озера · ${this.flags.moonRuins || 0}/3.` :
                this.pills < pills || this.artifactDust < dust || this.daoEssence < essence ?
                    "Соберите припасы для обряда." : ""), {pills, refined, dust, essence}),
            altar: status(closed || (altarPassed ? "В этой жизни вы уже сделали выбор у Алтаря." :
                this.realmIndex < lair.challengeRealm && !trip ? "Достигните Слияния Тела." :
                !atAltar ? "Найдите Алтарь в приключении «Бездна Кровавой Луны»." :
                spirit < requiredSpirit ? "Увеличьте дух перед очищением Алтаря." : ""), {spirit, requiredSpirit, atAltar: !!atAltar})
        };
    },

    cleanseSoul(method) {
        // Алтарь очищает душу только через успешную развилку приключения.
        if (!["karma", "fight", "moon"].includes(method)) return false;
        const rite = this.getSoulCleansing()[method];
        if (!rite.ready) return false;
        if (method === "karma") {
            this.prestige.karmaSpent = this._getTotalKarmaSpent() + rite.cost;
            this.prestige.karma -= rite.cost;
            this.logPersonal("demon", `Вы отдали ${rite.cost} кармы. Демон считал вместе с вами. Последнее число вы произнесли в одиночку. Душа чиста.`, "reward");
        } else if (method === "fight") {
            this.qi = 0;
            delete this.flags.ironBodyShare;
            this.logPersonal("demon", "Вы ударили демона в грудь. Дыхание перехватило у обоих. От третьего удара демон рассыпался в прах. Ци исчерпана, душа чиста.", "reward");
        } else {
            this.pills -= rite.pills;
            this.refinedPills -= Math.min(this.refinedPills, rite.refined);
            this.artifactDust -= rite.dust;
            this.daoEssence -= rite.essence;
            this.logPersonal("demon", "Лекарка Лунного Озера соскребла со дна котла чёрный осадок. «Вот и всё, что от него осталось». Душа чиста.", "reward");
        }
        this.prestige.soulTainted = false;
        saveGame();
        updateUI();
        return true;
    },

    getJadeSeal() {
        const reflected = this.getMirrorSect() === "jade_purity";
        const native = this.sect?.id === "jade_purity";
        const equipped = reflected || (native && this.isTechEquipped("jade_barrier"));
        const prep = this.getJadePreparation();
        const points = reflected ? Math.floor((this.flags.mirrorJadeTicks || 0) / prep.ticksPerPoint) : prep.points;
        const cost = reflected ? 15 : 10;
        const used = !!this.flags.sealedRealms?.includes(this.realmIndex);
        const ready = this.flags.jadeSeal === this.realmIndex && equipped;
        const canSeal = equipped && !used && points >= cost && !this.gameOver && !this.pendingRebirth
            && this.flags.abyssDemonChoice !== "pending" && this.realmIndex >= 3 && this.qi >= this.qiNeeded();
        return { native, reflected, equipped, points, cost, used, ready, canSeal };
    },

    bindJadeSeal() {
        if (!this.getJadeSeal().canSeal) return false;
        (this.flags.sealedRealms ??= []).push(this.realmIndex);
        this.flags.jadeSeal = this.realmIndex;
        this.jadeMeditationTicks = 0;
        delete this.flags.mirrorJadeTicks;
        addLog("Нефритовая печать готова. На этой ступени она один раз отразит демона, если техника останется активной.", "reward", { important: true });
        saveGame();
        updateUI();
        return true;
    },

    getFlameBattle() {
        const reflected = this.getMirrorSect() === "crimson_flame";
        const native = this.sect?.id === "crimson_flame";
        const enabled = reflected || (native && this.isTechEquipped("flame_tempering"));
        const power = this.getCombatPower();
        // Мощь у порога Махаяны около 300. Между подуровнями противник растёт плавно.
        const difficulty = Math.max(50, 50 * (this.realmIndex - 2) + 10 * (this.subLevel - 1));
        const ratio = power / difficulty;
        const base = ratio <= 1.25 ? Math.max(.10, .50 + .80 * (ratio - 1)) : Math.min(.85, .70 + .60 * (ratio - 1.25));
        const hunts = this.flags.flameHunts || 0;
        const chance = Math.min(1, base + hunts * .05) * (reflected ? .75 : 1);
        return { enabled, reflected, native, power, difficulty, chance, hunts, minDanger: Math.ceil(difficulty * .4) };
    },

    recordFlameHunt(loc) {
        if (this.sect?.id !== "crimson_flame" && this.getMirrorSect() !== "crimson_flame") return;
        const battle = this.getFlameBattle();
        if (battle.hunts >= 3 || this.getEffectiveDangerLevel(loc) < battle.minDanger) return;
        this.flags.flameHunts = battle.hunts + 1;
        addLog("Закалка в походе даёт +5 п. п. к шансу победы в следующем бою с демоном.", "reward", { important: true });
    },

    // Проверяем только после первой бесплатной защиты. Лунная пилюля оставляет
    // обычный провал, а Пламя и Нефрит сжигают весь запас ци.
    trySectDefense() {
        if (this.tryMoonDefense()) return "moon";
        let defense;
        if (this.flags.jadeSeal != null && this.getJadeSeal().ready) {
            delete this.flags.jadeSeal;
            this.daoProgress = 0;
            defense = "jade";
            this.logPersonal("demon", "Печать треснула под пальцами демона. Вы сохранили ступень, подуровень и уровни Дао. Ци и опыт текущего уровня Дао сгорели.", "reward");
        } else {
            const battle = this.getFlameBattle();
            if (!battle.enabled) return null;
            delete this.flags.flameHunts;
            if (Math.random() >= battle.chance) {
                this.logPersonal("demon", "Демон одолел вас в бою.", "danger");
                return null;
            }
            this.flags.flameVictory = true;
            defense = "flame";
            this.logPersonal("demon", "Вы одолели демона. Ци исчерпана. Шанс следующего прорыва вырос на 5 п. п.", "reward");
        }
        this.qi = 0;
        delete this.flags.ironBodyShare;
        return defense;
    },

    getSecondBreathVariant() {
        const variant = this.flags.secondBreath?.variant || this.secondBreathVariant;
        return Object.hasOwn(SECOND_BREATH_YEARS, variant) ? variant : "short";
    },

    getSecondBreath(lifespan) {
        const breath = this.flags.secondBreath;
        if (!breath || this.years >= breath.until) return null;
        return (lifespan ?? this.naturalMaxAge()) <= this.characterAge() + 1 ? breath : null;
    },

    // В прогнозе меняется только сам прогноз. Перед смертью на следующем
    // годовом тике даём отсрочку, если причиной стало именно падение ступени.
    applySecondBreathSetback(setback) {
        const treasure = this.equippedArtifacts.treasure;
        if (!treasure?.secondBreath || this.flags.secondBreath || !this.artifacts.includes(treasure)
            || this.gameOver || this.pendingRebirth || setback.lost <= 0
            || setback.maxAge > this.characterAge() + 1 || this.maxAge() <= this.characterAge() + 1) return;
        const variant = this.getSecondBreathVariant();
        const duration = SECOND_BREATH_YEARS[variant];
        const origin = setback.realmIndex * SUB_LEVELS + setback.subLevel - 1;
        setback.secondBreath = {
            variant, started: this.years, until: this.years + duration,
            origin, highest: origin,
            target: this.realmIndex * SUB_LEVELS + this.subLevel - 1
        };
        setback.maxAge = this.characterAge() + duration;
    },

    syncSecondBreath(recovered = false) {
        const breath = this.flags.secondBreath;
        if (!breath) return;
        if (!this.getSecondBreath()) {
            delete this.flags.secondBreath;
            this.logPersonal("demon", this.years >= breath.until ? "Второе Дыхание иссякло." : "Срока жизни снова хватает. Второе Дыхание угасло.");
            return;
        }
        if (!recovered || breath.variant !== "adaptive") return;
        // Повторный откат не сбрасывает уже оплаченные подуровни.
        const reached = Math.min(breath.target, this.realmIndex * SUB_LEVELS + this.subLevel - 1);
        if (reached <= breath.highest) return;
        const extra = (reached - breath.highest) * 50;
        breath.until += extra;
        breath.highest = reached;
        addLog(`Второе Дыхание продлилось ещё на ${extra} лет.`, "reward", { important: true });
    },

    getDemonSetback() {
        const originalLoss = this.getHiddenRealmLoss(Math.min(this.getDemonRealmLoss(), this.realmIndex));
        const lost = this.getReadyMoonDefense() === "soul" ? Math.min(originalLoss, 1) : originalLoss;
        const percent = this.getActiveBodyPerks().demonStatPct || 0;
        const flat = Math.min(Math.floor(lost * 1.5) + 1, 6);
        const remaining = value => Math.max(1, percent ? Math.floor(value * (1 - percent)) : value - flat);
        // При откате активные техники сохраняются.
        const after = Object.create(this);
        after.realmIndex = this.realmIndex - lost;
        after.subLevel = 1;
        const setback = {
            lost, realmIndex: after.realmIndex, subLevel: 1,
            maxAge: after.maxAge(), daoLoss: Math.min(this.daoLevel, Math.max(0, originalLoss - 1)),
            strength: remaining(this.strength), spirit: remaining(this.spirit), luck: remaining(this.luck)
        };
        this.applyHiddenSetback(setback);
        this.applyMoonSetback(setback, originalLoss);
        const result = this.withSpringSetback(setback);
        this.applySecondBreathSetback(result);
        return result;
    },

    _applyDemonSetback(suppressed = false) {
        // Подробности остаются видны по строкам в ленте, в журнале это одна встреча.
        const encounter = [];
        const report = (text, type = "danger") => {
            encounter.push(text);
            addLog(text, type, { important: true });
        };
        const setback = this.getDemonSetback();
        const oldRealm = REALMS[this.realmIndex].name;
        const newRealm = REALMS[setback.realmIndex].name;
        // Текст демона зависит от пути Дао
        const demonSect = this.sect ? SECTS.find(s => s.id === this.sect.id) : null;
        const demonPath = demonSect ? demonSect.daoPath : null;
        const demonTexts = {
            water: "Пусти воду по старому руслу. До нижней деревни и дождь доберётся.",
            sword: "Сосчитай тех, кто вышел в дозор. Теперь сосчитай тех, кто вернулся.",
            alchemy: "У тебя одна пилюля на двоих. Сколько ты отломишь себе?",
            void: "Ты у всех спрашиваешь цену. А во сколько ты оценил себя?",
            freedom: "Ты волен идти куда угодно. Почему же каждый раз приходишь ко мне?"
        };
        const demonVoice = demonPath && demonTexts[demonPath] ? demonTexts[demonPath] : "Прислушайся. Чей это голос?";
        report(`\u2620 Внутренний демон шепчет вашим голосом. «${demonVoice}»`);
        if (suppressed) report("Вы подавили демона и приняли откат.", "event");
        if (setback.spring) {
            report(`Вечная Весна удержала ступень «${oldRealm}». Подуровень ${this.subLevel} → ${setback.subLevel}. Ци и опыт текущего уровня Дао потеряны.`, "event");
            this.daoProgress = 0;
        } else {
            report(`Откат на ${setback.lost} ${_plural(setback.lost, "ступень", "ступени", "ступеней")}. ${oldRealm} → ${newRealm}, первый подуровень.`);
        }
        report(`Сила ${this.strength} → ${setback.strength}, дух ${this.spirit} → ${setback.spirit}, удача ${this.luck} → ${setback.luck}.`);
        this.commitHiddenSetback(setback);
        this.commitMoonSetback(setback);
        this.rememberSpringSetback(setback);
        if (this.realmIndex !== setback.realmIndex) delete this.flags.jadeSeal;
        this.realmIndex = setback.realmIndex;
        this.subLevel = setback.subLevel;
        if (setback.secondBreath) {
            this.removeArtifact(this.equippedArtifacts.treasure.id);
            this.flags.secondBreath = setback.secondBreath;
            report(`Второе Дыхание рассыпалось. На восстановление осталось ${setback.secondBreath.until - this.years} лет.`, "reward");
        }
        this.qi = 0;
        delete this.flags.ironBodyShare;
        delete this.flags.attemptedBreakthrough;
        this.strength = setback.strength;
        this.spirit = setback.spirit;
        this.luck = setback.luck;
        if (setback.daoLoss > 0) {
            const oldDao = this.daoLevel;
            this.daoLevel -= setback.daoLoss;
            this.daoProgress = 0;
            report(`Уровень Дао ${oldDao} → ${this.daoLevel} (−${setback.daoLoss}). Опыт текущего уровня потерян.`);
        }
        report("Ци исчерпана. Активные техники остались с вами.");
        const age = this.characterAge();
        if (age >= setback.maxAge) {
            report(`Предел жизни рухнул до ${setback.maxAge}. Вам уже ${countedResource(age, "years")}. Без продления жизни вы умрёте в следующем году.`);
        } else {
            this.flags.survivedDemon = true;
            if (setback.maxAge - age <= 20) {
                report(`⚠ Предел жизни — ${countedResource(setback.maxAge, "years")}. ${_plural(setback.maxAge - age, "Остался", "Осталось", "Осталось")} всего ${countedResource(setback.maxAge - age, "years")}.`);
            }
        }
        this.recordPersonalEvent("demon", encounter.join(" "));
    },

    resolveAbyssChoice(decision) {
        const mirrored = this.getMirrorSect() === "abyss_cult";
        if (this.gameOver || this.pendingRebirth || this.isSoulTainted() || this.flags.abyssDemonChoice !== "pending"
            || (!mirrored && this.sect?.id !== "abyss_cult")
            || !["suppressed", "accepted", "devoured"].includes(decision)
            || (mirrored && decision === "accepted")) return false;
        this.flags.abyssDemonChoice = decision;
        const resume = this.flags.abyssResume;
        delete this.flags.abyssResume;
        if (decision === "accepted") {
            this.logPersonal("demon", "«Договорились». Ваши губы не шевельнулись. Отката нет. Риск новых встреч −40%, скорость постижения Дао −15%. Демону уйдёт 40% итоговой кармы."
                + (this.willTaintSoul() ? " Если за эту жизнь вы не достигнете бессмертия, демон осквернит душу."
                    : " В этой жизни вы уже достигли бессмертия. Сделка не оставит скверны."), "event");
        } else if (decision === "devoured") {
            if (mirrored) this.flags.mirrorDevour = true;
            if (this.flags.hiddenRecovery?.age) this.flags.hiddenRecovery.age = Math.floor(this.flags.hiddenRecovery.age * .75);
            this.logPersonal("demon", `Вы поглотили демона и избежали отката. До конца жизни накопление ци +${this.getDevourBonus() * 100}%, естественный предел жизни −25%. Риск встречи прежний. Долга нет.`, "event");
        } else {
            this._applyDemonSetback(true);
        }
        this.checkMilestones();
        if (resume) this.start();
        saveGame();
        syncAbyssChoiceUI();
        updateUI();
        return true;
    },
});
