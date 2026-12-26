// ============================================================
// GAME/LIFECYCLE.JS — Тики, годы, старт/стоп, сброс
// Зависит от: всех game/*.js
// ============================================================

const TICK_RATE = 5; // тиков в секунду (200ms каждый)

Object.assign(game, {
    _getBestArtifact() {
        if (!this.artifacts || this.artifacts.length === 0) return null;
        const tierOrder = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, divine: 5 };
        return this.artifacts.reduce((best, art) => {
            if (!best) return art;
            return (tierOrder[art.tier] || 0) > (tierOrder[best.tier] || 0) ? art : best;
        }, null);
    },

    setDebugSpeed(speed) {
        this.debugSpeed = speed;
        if (!this._paused && this.tickTimer) this.start();
        addLog(`Скорость: x${speed}`, "system");
        updateUI();
    },

    debugGive(type) {
        switch (type) {
            case "stones":   this.stones += 1000; addLog("[DEBUG] +1000 камней", "system"); break;
            case "essence":  this.daoEssence += 1000; addLog("[DEBUG] +1000 эссенции", "system"); break;
            case "dust":     this.artifactDust += 1000; addLog("[DEBUG] +1000 пыли", "system"); break;
            case "artifact":
                const art = this.generateArtifact();
                this.addArtifact(art);
                break;
            case "scroll":
                const added = this.addDaoScroll(1);
                if (added > 0) addLog("[DEBUG] +1 Свиток Воли Дао", "system");
                break;
        }
        updateUI();
    },

    // === ТИКИ ===

    tick() {
        if (this._paused || this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return;
        // Если за этот тик растёт скорость, он уже состоялся и не должен повторяться.
        this._lastTickTime = Date.now();
        if (typeof this.tickPracticePlan === 'function') this.tickPracticePlan();
        const tickFraction = 1 / TICK_RATE; // доля секунды за 1 тик
        if (typeof this.tickDiscipleLearning === "function") this.tickDiscipleLearning(tickFraction);
        {
            // Авто-активность + пассивная прокачка статов
            const PASSIVE_STAT_RATE = 0.15;
            const statMap = { body: "strength", dao: "spirit", fate: "luck" };
            const activeStat = statMap[this.currentActivity]; // null если медитация

            if (this.currentActivity === "meditation" && !this.expedition) {
                if (this.sect?.id === "jade_purity" && this.qi >= this.qiNeeded()) {
                    // Тик, на котором заполнилась ци, уже потрачен на её накопление.
                    const prep = this.getJadePreparation();
                    if (prep.available && prep.ticks < prep.maxTicks) {
                        this.jadeMeditationTicks = prep.ticks + 1;
                        if (this.jadeMeditationTicks % prep.ticksPerPoint === 0) updateUI();
                    }
                }
                this.qi += this.qiPerSec() * tickFraction;
                this.totalMeditations++;
                this.checkQiCap();
            }

            // У выбранной характеристики полная скорость, у остальных — PASSIVE_STAT_RATE.
            for (const stat of ["strength", "spirit", "luck"]) {
                const rate = (stat === activeStat) ? 1.0 : PASSIVE_STAT_RATE;
                this.activityXP[stat] = (this.activityXP[stat] || 0) + this.statXpPerTick(stat) * tickFraction * rate;
                this._checkStatLevelUp(stat);
            }

            // Постижение Дао (реалм 3+ и есть секта)
            if (this.realmIndex >= 3 && this.sect) {
                const sect = SECTS.find(s => s.id === this.sect.id);
                if (sect && sect.daoActivity) {
                    const activities = Array.isArray(sect.daoActivity) ? sect.daoActivity : [sect.daoActivity];
                    let givesDao = false;
                    if (sect.id === "hidden_hermit" && this.currentActivity !== "meditation") {
                        // Скрытая секта: любая активность кроме медитации.
                        givesDao = true;
                    } else if (activities.includes(this.currentActivity)) {
                        givesDao = true;
                    }
                    if (givesDao) this.daoProgress += this.getDaoTrainingGain(tickFraction / 5);
                }
            }
            this._checkDaoLevelUp();

            // Совместимость: разовая выдача остатка оплаченного XP старого сейва.
            this._tickInsightXP();

            // Пассивная прокачка техник (только экипированные)
            for (const techId of this.equippedTechniques) {
                const tech = TECHNIQUES.find(t => t.id === techId);
                if (tech) this.trainEquippedTechnique(tech, tickFraction);
            }
        }
        updateTickUI();
    },

    passYear() {
        if (this._paused || this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return;
        this._lastYearTime = Date.now();
        {
            if (this.gameOver) return;
            this.years++;

            // === Доход камней ===
            let income = this._calcStoneIncome();
            if (this.worldEvent && this.worldEvent.modifiers.stoneIncome) {
                income = Math.floor(income * this.worldEvent.modifiers.stoneIncome);
            }
            this.stones += income;

            // Трекинг лет медитации (для заданий секты) — постижение Дао тоже считается
            if (!this.expedition && (this.currentActivity === "meditation" || this.currentActivity === "dao")) {
                this.meditationYears++;
            }

            // === Атмосферный лог каждые 50 лет ===
            const charAge = this.characterAge();
            if (charAge % 50 === 0 && charAge > 0) {
                this._logLifeUpdate(charAge);
            }

            // Проверка эпохи
            const era = this.getCurrentEra();
            const prevEra = this._lastEra;
            if (era && era.id !== prevEra) {
                this._lastEra = era.id;
                if (prevEra) {
                    addLog(`\u2550\u2550\u2550 Наступила новая эпоха: ${era.name} \u2550\u2550\u2550`, "breakthrough");
                    addLog(era.description, "system");
                    this._onEraChange(era);
                }
            }

            this.checkWorldEvent();
            this.tickAdventureRumors();
            // Гарантированный бой: если реалм 2+ и ещё нет победы, каждый год ~15% шанс
            if (this.realmIndex >= 2 && !this.flags.wonCombat && Math.random() < 0.15) {
                const power = 1 + this.realmIndex;
                if (this.getCombatPower() >= power) {
                    this.flags.wonCombat = true;
                    this.stones += 5;
                    addLog("На дороге вас атаковал демонический зверь — и вы его одолели! +5 камней. (Первая Победа!)", "event");
                }
            }
            this.checkMilestones();
            this.tickSectMission();
            if (typeof this.tickDisciples === "function") this.tickDisciples();
            this.tickExpedition();
            this.tickAdventures();

            // Авто-функции (тир 3 вознесений тел)
            const autoPerks = this.getActiveBodyPerks();
            // Авто-рефайн пилюль (Архиалхимик ★3, тоггл)
            if (autoPerks.autoRefine && this._autoRefineEnabled !== false) {
                for (let t = 1; t <= 3; t++) {
                    while (this.canRefinePill(t)) this.refinePillTier(t);
                }
            }
            // Авто-вознесение техник (Воплощение Дао)
            if (autoPerks.autoAscendTech && this._autoAscendEnabled !== false) {
                for (const techId of this.techniques) {
                    const info = this.getTechAscendInfo(techId);
                    if (info && !info.locked && !info.lethal && this.daoEssence >= info.essence) {
                        this.ascendTechnique(techId);
                    }
                }
            }

            // === Дебаг-автоматизация ===
            const da = this._debugAuto || {};
            // Авто-прорыв (когда ци и дао заполнены, пока нет демона)
            if (da.breakthrough && this.canBreakthrough() && this.getEffectiveDemonChance() <= 0) {
                this.breakthrough();
            }
            // Авто-задания секты
            if (da.sectMissions && this.sect && this.sectMissions) {
                for (let i = 0; i < this.sectMissions.length; i++) {
                    if (this.canCompleteSectMission(i)) {
                        this.completeSectMission(i);
                    }
                }
            }
            // Авто-повтор экспедиций
            if (da.expeditions && !this.expedition) {
                const lastLoc = this._lastExpeditionId;
                if (lastLoc && this.canStartExpedition(lastLoc, this._lastExpeditionMode)) {
                    this.startExpedition(lastLoc, this._lastExpeditionMode);
                }
            }
            // Авто-озарение за эссенцию
            if (da.insight && typeof this.buyInsight === "function") {
                if (this.canBuyInsight()) this.buyInsight();
            }

            // Смерть (по возрасту персонажа, не мировому времени)
            const maxAge = this.maxAge();
            if (maxAge !== Infinity && charAge >= maxAge) {
                addLog("Ваше тело не выдержало бремени времени...", "danger");
                addLog(`Прожито ${charAge} лет. Мировой год: ${this.years}. Ступень: «${REALMS[this.realmIndex].name}», ${SUB_LEVEL_NAMES[this.subLevel - 1]}.`, "system");
                addLog("Но путь не заканчивается... Перерождение ждёт.", "system");
                this.gameOver = true;
                this.flags.diedNaturally = true;
                this.stop();
                saveGame();
                if (typeof showRebirthModal === "function") showRebirthModal(true);
                return;
            }

            if (maxAge !== Infinity && maxAge - charAge === 10) {
                addLog("Вы чувствуете приближение старости. Осталось мало времени...", "danger");
            } else if (maxAge !== Infinity && charAge === Math.floor(maxAge * 0.75)) {
                const remaining = maxAge - charAge;
                addLog(`Тело стареет. Осталось ~${remaining} лет жизни. Подумайте о прорыве или перерождении.`, "danger");
            }
        }
        updateUI();
    },

    // === УПРАВЛЕНИЕ ИГРОЙ ===

    getSpeedMultiplier() {
        const _tfPerks = this.getActiveBodyPerks();
        const timeFlow = (this.prestige.karmaUpgrades.timeFlow || 0) + (_tfPerks.freeUpgradeLevel || 0);
        const techTimeSpeed = this.getTechBonus("timeSpeed");
        const artifactTimeSpeed = this.getArtifactBonus("timeSpeed") * 0.01;
        return 1 + timeFlow * 0.25 + techTimeSpeed + artifactTimeSpeed;
    },

    _getTimerIntervals(totalSpeed) {
        const yearMs = Math.max(1, Math.floor(5000 / totalSpeed));
        return { tickMs: yearMs / (5 * TICK_RATE), yearMs, eventMs: 3 * yearMs };
    },
    _getTimerProgress(now = Date.now()) {
        const intervals = this._timerIntervals || this._getTimerIntervals(this.getSpeedMultiplier() * (this.debugSpeed || 1));
        const progress = (last, interval) => Math.max(0, Math.min(1,
            (now - (Number.isFinite(last) ? last : now)) / interval));
        return { tick: progress(this._lastTickTime, intervals.tickMs),
            year: progress(this._lastYearTime, intervals.yearMs),
            event: progress(this._lastEventTime, intervals.eventMs) };
    },

    getYearTimerProgress() {
        if (this._paused) return this._pauseTimerProgress?.year || 0;
        if (this.yearTimer) return this._getTimerProgress().year;
        return this._stoppedTimerProgress?.year || 0;
    },

    pause() {
        if (this.gameOver || this.pendingRebirth || this._paused) return;
        this._paused = true;
        this.stop();
        this._pauseTimerProgress ||= { tick: 0, year: 0, event: 0 };
    },

    // Загрузка не наследует фазу таймеров предыдущего персонажа.
    _restorePauseState(data = {}) {
        this.stop();
        this._paused = data.paused === true;
        const raw = data.pausedTimerProgress || {};
        const fraction = key => Number.isFinite(raw[key]) ? Math.max(0, Math.min(1, raw[key])) : 0;
        this._pauseTimerProgress = this._paused
            ? { tick: fraction('tick'), year: fraction('year'), event: fraction('event') } : null;
        this._stoppedTimerProgress = this._pauseTimerProgress;
        this._timerIntervals = null;
        this._lastTickTime = this._lastYearTime = this._lastEventTime = null;
    },

    start(restoredProgress = null) {
        if (this.flags.abyssDemonChoice === "pending") return;
        const progress = restoredProgress ?? (this._paused ? this._pauseTimerProgress
            : this.tickTimer ? this._getTimerProgress() : null);
        // Остановить предыдущие таймеры чтобы не дублировать
        this.stop();
        if (this.gameOver || this.pendingRebirth) return;
        this._paused = false;
        this._pauseTimerProgress = null;
        this._stoppedTimerProgress = null;
        const speedMult = this.getSpeedMultiplier();
        const totalSpeed = speedMult * (this.debugSpeed || 1);
        this._currentSpeedMult = speedMult;
        const {tickMs,yearMs,eventMs} = this._getTimerIntervals(totalSpeed);
        this._timerIntervals = { tickMs, yearMs, eventMs };
        const generation = this._timerGeneration;
        // Любой из таймеров может проснуться первым. Время выдаём один раз,
        // в порядке тика, года и события, даже если браузер задержал короткий интервал.
        const active = () => this._timerGeneration === generation && !this._paused
            && !this.gameOver && !this.pendingRebirth;
        const callback = () => {
            if (active() && !document.hidden && !this._backgrounded) this._advanceClock(false);
        };
        const schedule = (field, interval, fraction) => {
            const delay = Math.max(1, Math.floor(interval));
            if (!fraction) {
                this[field] = setInterval(callback, delay);
            } else {
                this[field] = setTimeout(() => {
                    if (!active()) return;
                    this[field] = setInterval(callback, delay);
                    callback();
                }, Math.max(1, Math.ceil(interval * (1 - fraction))));
            }
        };
        schedule('tickTimer', tickMs, progress?.tick || 0);
        schedule('yearTimer', yearMs, progress?.year || 0);
        schedule('eventTimer', eventMs, progress?.event || 0);
        this._lastEra = this.getCurrentEra().id;
        const now = Date.now();
        this._backgrounded = !!document.hidden;
        this._lastTickTime = now - (progress?.tick || 0) * tickMs;
        this._lastYearTime = now - (progress?.year || 0) * yearMs;
        this._lastEventTime = now - (progress?.event || 0) * eventMs;
        startAutoSave();
        this._startVisibilityHandler();
    },

    stop() {
        if (this.tickTimer || this.yearTimer || this.eventTimer) {
            this._stoppedTimerProgress = this._getTimerProgress();
            if (this._paused) this._pauseTimerProgress = this._stoppedTimerProgress;
        }
        this._timerGeneration = (this._timerGeneration || 0) + 1;
        for (const timer of [this.tickTimer, this.yearTimer, this.eventTimer]) {
            clearInterval(timer);
            clearTimeout(timer);
        }
        this.tickTimer = null;
        this.yearTimer = null;
        this.eventTimer = null;
        stopAutoSave();
        // НЕ удаляем visibility handler — он сам проверяет _paused
    },

    // Считаем сроки в долях миллисекунды, чтобы год всегда включал 25 тиков.
    // Это важно при ×100, когда браузер вызывает таймер реже, чем раз в 2 мс.
    _advanceClock(background) {
        const scale = 5 * TICK_RATE;
        const now = Date.now() * scale;
        const intervals = this._timerIntervals || this._getTimerIntervals(this.getSpeedMultiplier() * (this.debugSpeed || 1));
        const schedule = (key, last, run) => {
            const interval = Math.round(intervals[key + "Ms"] * scale);
            const at = Number.isFinite(last) ? Math.min(now, Math.round(last * scale)) : now;
            return { key, interval, next: at + interval, run };
        };
        const timers = [
            schedule("tick", this._lastTickTime, () => this.tick()),
            schedule("year", this._lastYearTime, () => this.passYear()),
            schedule("event", this._lastEventTime, () => this.triggerEvent()),
        ];
        // При совпадении сначала завершается практика, затем год и только потом событие.
        const first = () => timers.reduce((a,b) => a.next <= b.next ? a : b);
        if (!background && first().next > now) return;
        const from = Math.max(...timers.map(t => t.next - t.interval));
        let limit = from + 200 * timers[1].interval;
        const generation = this._timerGeneration;
        this._catchingUp = true;
        this._clockNeedsUpdate = background;
        this._replaySpeedChanged = false;
        let restart = background;
        try {
            while (!this.gameOver && !this.pendingRebirth && !this._paused && this.tickTimer
                && this._timerGeneration === generation) {
                const action = first();
                const at = action.next;
                if (at > now || at > limit) break;
                action.next += action.interval;
                action.run();
                if (!this._replaySpeedChanged) continue;
                this._replaySpeedChanged = false;
                const speed = this.getSpeedMultiplier();
                if (Math.abs(speed - (this._currentSpeedMult || 1)) < 0.001) continue;
                this._currentSpeedMult = speed;
                restart = true;
                const next = this._getTimerIntervals(speed * (this.debugSpeed || 1));
                limit = at + Math.round((limit - at) * next.yearMs * scale / timers[1].interval);
                for (const timer of timers) {
                    const remaining = (timer.next - at) / timer.interval;
                    timer.interval = Math.round(next[timer.key + "Ms"] * scale);
                    timer.next = at + Math.round(remaining * timer.interval);
                }
            }
        } finally {
            this._catchingUp = false;
        }
        if (this._timerGeneration === generation && this.tickTimer && !this.gameOver && !this.pendingRebirth && !this._paused) {
            if (restart || limit < now) {
                const until = Math.min(now, limit);
                const progress = {};
                for (const t of timers) progress[t.key] = Math.max(0, 1 - (t.next - until) / t.interval);
                this.start(progress);
                if (background) saveGameIfCurrent();
            } else {
                const [tick, year, event] = timers.map(t => (t.next - t.interval) / scale);
                this._lastTickTime = tick;
                this._lastYearTime = year;
                this._lastEventTime = event;
            }
        }
        if (this._clockNeedsUpdate) updateUI();
        else updateTickUI();
    },

    _startVisibilityHandler() {
        if (this._visHandler) return;
        this._visHandler = () => {
            this._backgrounded = !!document.hidden;
            if (this.gameOver || this.pendingRebirth || this._paused || !this.tickTimer) return;
            if (this._backgrounded) saveGameIfCurrent();
            else this._advanceClock(true);
        };
        document.addEventListener("visibilitychange", this._visHandler);
    },
    _stopVisibilityHandler() {
        if (this._visHandler) {
            document.removeEventListener("visibilitychange", this._visHandler);
            this._visHandler = null;
        }
    },

    // Пересчитать таймеры если скорость изменилась (прокачка техники и т.д.)
    refreshTimers() {
        if (this._catchingUp) {
            this._replaySpeedChanged = true;
            return;
        }
        if (this._paused || !this.tickTimer) return;
        const newMult = this.getSpeedMultiplier();
        if (Math.abs(newMult - (this._currentSpeedMult || 1)) < 0.001) return;
        this.start(); // start() сам вызывает stop() первой строкой
    },

    reset(keepPrestige = false, rememberedGear = null) {
        this.stop();
        if (keepPrestige) this.commitHiddenTraining?.();
        this._paused = false;
        this._pauseTimerProgress = this._stoppedTimerProgress = this._timerIntervals = null;
        this._lastTickTime = this._lastYearTime = this._lastEventTime = null;
        const savedPrestige = keepPrestige ? JSON.parse(JSON.stringify(this.prestige)) : null;
        if (!keepPrestige) {
            this._autoAscendEnabled = this._autoExpeditionEnabled = this._autoRefineEnabled = true;
        }
        const savedName = keepPrestige ? this.name : "Культиватор";
        // Мировое время: при перерождении мир продолжает жить
        const worldAge = keepPrestige ? (this.prestige.worldAge || 0) : 0;
        this.name = savedName;
        this.qi = 0;
        this.realmIndex = 0;
        this.subLevel = 1;
        this.years = worldAge;
        this.birthYear = worldAge;
        this.strength = 1;
        this.spirit = 1;
        this.luck = 1;
        this.stones = 0;
        this.pills = 0;
        // autoActive removed — always idle
        this.gameOver = false;
        this.pendingRebirth = null;
        this._maxRealmThisLife = 0;
        this._startingRealmThisLife = 0;
        this.currentActivity = "meditation";
        this.activityXP = { strength: 0, spirit: 0, luck: 0 };
        this.daoProgress = 0;
        this.daoLevel = 0;
        this.jadeMeditationTicks = 0;
        this.bodyLegacy = null;
        this.daoEssence = 0;
        this.artifactDust = 0;
        this.refinedPills = 0;
        this.spiritualPills = 0;
        this.heavenlyPills = 0;
        this.enhanceFailstacks = 0;
        this.daoScrolls = 0;
        this.scrollFailstacksApplied = 0;
        // Секта сбрасывается при перерождении
        this.sect = null;
        this.sectMissions = [];
        this.sectMissionTimer = 0;
        this.disciplesState = typeof createDiscipleState === "function" ? createDiscipleState() : null;
        this.startingTechniqueId = "basic_breathing";
        this.practicePlan = null;
        // Экспедиция сбрасывается
        this.expedition = null;
        this._lastExpeditionId = null;
        this._lastExpeditionMode = "regular";
        this.lastExpeditionReward = null;
        this.ascendedLocations = {};
        this.expeditionCompletions = {};
        // Приключения сбрасываются
        this.adventureRumors = [];
        this.activeAdventures = [];
        this.completedAdventures = [];
        this.adventureDiscovery = { poolKey: "", waitYears: 0, lastCompleteYear: null };
        this._yearsSinceAdventure = 0;
        this._lastAdventureCompleteYear = 0;
        this.lastAdventureReward = null;
        // Формации сбрасываются при перерождении
        this.formations = {};
        this.selectedFormations = [];
        this.flags = {};
        this._insightUses = 0;
        this.techniques = [];
        this.equippedTechniques = [];
        this.techLevels = {};
        this.techXP = {};
        this._pendingInsightXP = null;
        this._insightTicksLeft = 0;
        // Восстановить оригинальные тиры и имена техник (вознесение мутирует глобальный массив)
        for (const t of new Set([...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)])) {
            if (TECHNIQUES_ORIGINAL_TIERS[t.id]) t.tier = TECHNIQUES_ORIGINAL_TIERS[t.id];
            if (TECHNIQUES_ORIGINAL_NAMES[t.id]) t.name = TECHNIQUES_ORIGINAL_NAMES[t.id];
            if (TECHNIQUES_ORIGINAL_DESCRIPTIONS[t.id]) t.description = TECHNIQUES_ORIGINAL_DESCRIPTIONS[t.id];
        }
        // Удалить техники сект из глобального массива (они добавляются при joinSect)
        for (let i = TECHNIQUES.length - 1; i >= 0; i--) {
            if (TECHNIQUES[i].source === "sect") TECHNIQUES.splice(i, 1);
        }
        this.artifacts = keepPrestige ? (rememberedGear ?? this.getArtifactInheritance(this.prestige.lastBody).worn) : [];
        this.equippedArtifacts = { weapon: null, armor: null, accessory: null, treasure: null };
        for (const art of this.artifacts) this.equippedArtifacts[art.slot] = art;
        this.spiritualRoot = null;
        this.milestones = [];
        this.totalMeditations = 0;
        this.meditationYears = 0;
        this.totalBreakthroughs = 0;
        // Мировые события: при перерождении мировое событие может продолжаться
        if (!keepPrestige) {
            this.worldEvent = null;
            this.lastWorldEventYear = 0;
        } else {
            // Сохраняем текущее мировое событие, но если оно уже закончилось — убираем
            if (this.worldEvent && this.years >= this.worldEvent.startYear + this.worldEvent.duration) {
                this.worldEvent = null;
            }
            // lastWorldEventYear сохраняется — мир помнит
        }
        this.debugSpeed = 1;
        this._lastEra = null;
        this._minRootTier = null;
        this.prestige = savedPrestige || { karma: 0, karmaSpent: 0, totalRebirths: 0, qualifiedRebirths: 0, bodyLives: {}, permanentMilestones: [], karmaUpgrades: {}, lastBody: "peasant", formations: {}, bodyAscensions: {}, worldAge: 0, daoLevels: {}, unlockedFormations: [], heavenlyStats: {} };
        this.prestige.qualifiedRebirths ??= 0;
        this.prestige.lifetimeBreakthroughs ??= 0;
        this.prestige.expeditionsCompleted ??= 0;
        this.prestige.previousLife ??= null;
        this.prestige.firstAscension ??= null;
        this.prestige.lastNineSunsYear ??= null;
        this.prestige.bodyLives ||= {};
        this.prestige.hiddenTechMemory ||= {};
        this.prestige.moonArmorPriority ??= false;
        this.daoMemoryRecords = { ...this.prestige.daoLevels };
        this.prestige.heavenlyStats ||= {};
        // Восстановить достижения из перманентных
        this.milestones = [...(this.prestige.permanentMilestones || [])].filter(m => !m.startsWith("visited_sect_"));
        // До успешной записи новой жизни на диске остаётся выбор перерождения.
        if (!keepPrestige) deleteSave();
    },

    // === ДОХОД КАМНЕЙ ===

    _calcStoneIncome() {
        // Реалм: экспоненциальный рост (1, 1, 2, 2, 3, 4, 5, 7, 9, 12, 16, 21, 27, 35, 46)
        let base = Math.max(1, Math.floor(Math.pow(1.3, this.realmIndex)));

        // Секта: стипендия (зависит от ранга)
        if (this.sect) {
            const rankIdx = this.getSectRankIndex();
            const stipends = [1, 2, 4, 8, 15]; // Внешний → Глава Секты
            base += stipends[rankIdx] || 0;
        }

        // Активность: небольшой бонус
        const activityBonus = { meditation: 1, body: 0, dao: 1, fate: 0 };
        base += activityBonus[this.currentActivity] || 0;

        // Артефакты: бонус дохода камней (%)
        const artStoneBonus = this.getArtifactBonus("stoneIncome");
        if (artStoneBonus > 0) {
            base = Math.floor(base * (1 + artStoneBonus * 0.01));
        }

        // Перк тела: Сын Торговца — множитель дохода камней
        const perks = this.getActiveBodyPerks();
        if (perks.stoneIncomeMult) {
            base = Math.floor(base * perks.stoneIncomeMult);
        }

        // Бонус эпохи: Золотая Эра +1
        base += this.getEraStoneIncomeBonus();

        return base;
    },

    // === АТМОСФЕРНЫЕ ЛОГИ ===

    _logLifeUpdate(charAge) {
        const realm = REALMS[this.realmIndex];
        const realmName = realm ? realm.name : "";

        // Фразы зависят от контекста
        if (charAge === 50) {
            addLog("Полвека прошло с начала вашего пути. Мир вокруг тот же — но вы уже другой.", "year");
        } else if (charAge === 100) {
            addLog("Сто лет. Ваши ровесники давно в земле, а вы всё ещё идёте по Пути.", "year");
        } else if (charAge === 500) {
            addLog("Пять веков. Королевства рождались и гибли, пока вы медитировали в горах.", "year");
        } else if (charAge === 1000) {
            addLog("Тысяча лет. Ваше имя стало легендой — или забытым шёпотом в руинах.", "year");
        } else if (charAge === 5000) {
            addLog("Пять тысячелетий. Вы помните мир, которого больше нет.", "year");
        } else if (charAge === 10000) {
            addLog("Десять тысяч лет. Время потеряло значение — остался только Путь.", "year");
        } else {
            // Обычные вехи — короткие атмосферные фразы
            const phrases = this._getLifePhrases();
            const phrase = phrases[Math.floor(Math.random() * phrases.length)];
            addLog(`${phrase} [${charAge} лет, ${realmName}]`, "year");
        }
    },

    _getLifePhrases() {
        const base = [
            "Годы текут, как вода в горном ручье.",
            "Ещё одна веха на бесконечном пути.",
            "Мир изменился. Вы — тоже.",
            "Тишина практики нарушается лишь сменой сезонов.",
        ];

        // Фразы по активности
        if (this.currentActivity === "meditation") {
            base.push(
                "Ци течёт ровнее с каждым годом медитации.",
                "В тишине медитации время течёт незаметно.",
                "Даньтянь расширяется, вмещая всё больше энергии.",
            );
        } else if (this.currentActivity === "body") {
            base.push(
                "Тело закалилось — каждая мышца подобна стальному тросу.",
                "Физическая практика укрепляет не только плоть, но и волю.",
            );
        } else if (this.currentActivity === "dao") {
            base.push(
                "Постижение Дао открывает новые грани реальности.",
                "Мудрость накапливается, как снег на горных вершинах.",
            );
        } else if (this.currentActivity === "fate") {
            base.push(
                "Вы чувствуете, как нити судьбы переплетаются вокруг вас.",
                "Удача — не случайность, а мастерство чтения потоков мира.",
            );
        }

        // Фразы по секте
        if (this.sect) {
            base.push(
                "Секта поддерживает вас ресурсами и знаниями.",
                "Жизнь в секте имеет свой ритм — задания, практика, рост.",
            );
        }

        return base;
    },
});
