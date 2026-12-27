// ============================================================
// GAME/ADVENTURES.JS — Логика приключений: слухи, квесты, шаги, выбор
// Зависит от: game/state.js, data/adventures.js
// ============================================================

Object.assign(game, {
    // Общий resolver для проверки, превью и UI. Зависит только от контента
    // и уже принятых решений, не от текущих статов/реалма персонажа.
    getAdventureCheck(adv, choice, flags = {}) {
        const raw = typeof choice.check === "function" ? choice.check(flags) : choice.check;
        if (!raw) return raw;
        const budget = ADVENTURE_CHALLENGE_SCALING[adv.challengeRealm];
        if (!budget) return raw;
        const resolved = { ...raw };
        for (const key of ["strength", "spirit", "luck", "combatPower"]) {
            if (resolved[key]) resolved[key] = Math.ceil(resolved[key] * budget[key]);
        }
        return resolved;
    },

    // === СЛУХИ ===

    // Карта и улика появляются до стычки. При поражении номер этапа не меняется.
    getAdventureRumorInfo(adv) {
        const early = adv.beforeEncounter;
        if (!early || this.flags[early.flag]) return adv;
        return { name: early.name || adv.name, description: early.description };
    },

    _getAvailableAdventureRumors() {
        return ADVENTURES.filter(adv =>
            adv.rumorSource !== "story"
            && !adv.ascendCost
            && adv.condition(this)
            && !this.completedAdventures.includes(adv.id)
            && !this.adventureRumors.some(r => r.id === adv.id)
            && !this.activeAdventures.some(a => a.id === adv.id)
        );
    },

    // Заработанные испытания могут ждать оплаты всю жизнь. Они не занимают
    // место обычного слуха и не сбрасывают уже накопленное ожидание.
    _temporaryRumorCount() {
        return this.adventureRumors.filter(r => !r.id.startsWith("ascend")).length;
    },

    _syncAdventureDiscovery() {
        if (!this.adventureDiscovery) {
            this.adventureDiscovery = { poolKey: "", waitYears: 0, lastCompleteYear: null };
        }
        const available = this._getAvailableAdventureRumors();
        const poolKey = available.length
            ? `${this.realmIndex}:${available.map(a => a.id).sort().join(",")}`
            : "";
        if (this.adventureDiscovery.poolKey !== poolKey) {
            this.adventureDiscovery.poolKey = poolKey;
            this.adventureDiscovery.waitYears = 0;
        }
        return available;
    },

    canDiscoverAdventureRumor(adventureId) {
        if (this.gameOver || this.pendingRebirth) return false;
        const available = this._syncAdventureDiscovery();
        if (!available.some(a => a.id === adventureId)) return false;
        if (this._temporaryRumorCount() || this.activeAdventures.length) return false;
        const lastComplete = this.adventureDiscovery.lastCompleteYear;
        if (lastComplete !== null && this.years - lastComplete < 50) return false;
        return this.adventureDiscovery.waitYears >= 3;
    },

    discoverAdventureRumor(adventureId) {
        if (!this.canDiscoverAdventureRumor(adventureId)) return false;
        return this.addAdventureRumor(adventureId);
    },

    // Единственный накопительный таймер слухов: только годы с доступными квестами.
    tickAdventureRumors() {
        const previousPool = this.adventureDiscovery ? this.adventureDiscovery.poolKey : "";
        const available = this._syncAdventureDiscovery();
        const discovery = this.adventureDiscovery;
        if (this.gameOver || this.pendingRebirth || !available.length
            || this._temporaryRumorCount() || this.activeAdventures.length
            || (discovery.lastCompleteYear !== null && this.years - discovery.lastCompleteYear < 50)) {
            discovery.waitYears = 0;
            return false;
        }
        // Новый реалм или пул не наследует ожидание от прежних условий.
        if (previousPool !== discovery.poolKey) return false;
        discovery.waitYears++;
        if (discovery.waitYears < 3) return false;
        const chance = Math.min(1, (discovery.waitYears - 2) * 0.01);
        if (Math.random() >= chance) return false;
        const adv = available[Math.floor(Math.random() * available.length)];
        if (!this.discoverAdventureRumor(adv.id)) return false;
        addLog(`До вас дошёл слух: "${adv.rumor}"`, "event", { important: true });
        return true;
    },

    addAdventureRumor(adventureId) {
        const adv = ADVENTURES.find(a => a.id === adventureId);
        if (!adv || (!adv.condition(this) && !this._hasEarnedDepth(adventureId))) return false;
        // Не дублировать
        if (this.adventureRumors.find(r => r.id === adventureId)) return false;
        if (this.activeAdventures.find(a => a.id === adventureId)) return false;
        // Одноразовые — не давать повторно завершённые
        if (this.completedAdventures && this.completedAdventures.includes(adventureId)) return false;
        if (!adv.ascendCost && adv.rumorSource !== "story" && this._temporaryRumorCount() >= 5) return false;

        this.adventureRumors.push({
            id: adventureId,
            appearedYear: this.years
        });
        if (this.adventureDiscovery && !adv.ascendCost) this.adventureDiscovery.waitYears = 0;
        return true;
    },

    // Порог мог быть пройден со скидкой ещё до оплаты первого испытания.
    // Сохраняем максимальную заработанную глубину только до перерождения.
    rememberEarnedDepth(locationId, announce = true) {
        const wins = this.expeditionCompletions[locationId] || 0;
        const tier = this.ascendedLocations[locationId] || 0;
        const key = "earned_depth_" + locationId;
        const first = "ascend_" + locationId;
        const second = "ascend2_" + locationId;
        if (tier) this.adventureRumors = this.adventureRumors.filter(r => r.id !== first && (tier < 2 || r.id !== second));
        if (tier >= 2 || !LOCATION_ASCENDED[locationId]) return false;
        const nextId = tier ? second : first;
        const adv = ADVENTURES.find(a => a.id === nextId);
        if (!adv) return false;
        if (LOCATION_ASCENDED_2[locationId] && wins >= this.getLocationAscensionRequirement(locationId, 2)) {
            this.flags[key] = 2;
        } else if (wins >= this.getLocationAscensionRequirement(locationId, 1)) {
            this.flags[key] = Math.max(1, this.flags[key] || 0);
        }
        if (!(this.flags[key] > tier) || !this.addAdventureRumor(nextId)) return false;
        if (announce) addLog(`Походы открыли испытание «${adv.name}».`, "breakthrough", { important: true });
        return true;
    },

    syncEarnedDepths() {
        for (const { id } of LOCATIONS) {
            if (this.expeditionCompletions[id]) this.rememberEarnedDepth(id, false);
        }
    },

    _hasEarnedDepth(adventureId) {
        if (!this.canKeepAscensionRumor(adventureId)) return false;
        const second = adventureId.startsWith("ascend2_");
        const locationId = adventureId.slice(second ? "ascend2_".length : "ascend_".length);
        return this.flags["earned_depth_" + locationId] >= (second ? 2 : 1);
    },

    // Уже найденное испытание углубления остаётся доступным после смены тела/секты,
    // даже если текущая скидка к числу походов больше не действует.
    canKeepAscensionRumor(adventureId) {
        const second = adventureId.startsWith("ascend2_");
        if (!second && !adventureId.startsWith("ascend_")) return false;
        const locationId = adventureId.slice(second ? "ascend2_".length : "ascend_".length);
        if (!LOCATIONS.some(loc => loc.id === locationId)) return false;
        const tier = this.ascendedLocations[locationId] || 0;
        return second ? tier === 1 : tier === 0;
    },

    // === ПРИНЯТЬ ПРИКЛЮЧЕНИЕ ===

    acceptAdventure(adventureId) {
        if (this.gameOver || this.pendingRebirth || this.isTravelBusy()) return false;
        const rumorIdx = this.adventureRumors.findIndex(r => r.id === adventureId);
        if (rumorIdx === -1) return false;

        const adv = ADVENTURES.find(a => a.id === adventureId);
        if (!adv || (!adv.condition(this) && !this.canKeepAscensionRumor(adventureId))
            || this.completedAdventures.includes(adventureId)) return false;

        // Стоимость входа (для приключений вознесения)
        if (adv.ascendCost) {
            const c = adv.ascendCost;
            if ((c.stones && this.stones < c.stones) || (c.essence && this.daoEssence < c.essence) || (c.dust && this.artifactDust < c.dust)) {
                addLog("Недостаточно ресурсов для этого приключения.", "danger");
                return false;
            }
            if (c.stones) this.stones -= c.stones;
            if (c.essence) this.daoEssence -= c.essence;
            if (c.dust) this.artifactDust -= c.dust;
            const parts = [];
            if (c.stones) parts.push(formatCountedReward(-c.stones, "stones"));
            if (c.essence) parts.push(`-${c.essence} эссенции`);
            if (c.dust) parts.push(`-${c.dust} пыли`);
            addLog(`Подготовка к испытанию: ${parts.join(", ")}`, "system");
        }

        // Удалить слух
        this.adventureRumors.splice(rumorIdx, 1);

        // Создать активное приключение (сразу ждёт выбора на шаге 0)
        this.activeAdventures.push({
            id: adventureId,
            currentStep: 0,
            stepStartYear: this.years,
            stepDuration: 0,
            flags: {},
            awaitingChoice: true,
            completedSteps: []
        });

        addLog(`Приключение начато: "${adv.name}"!`, "breakthrough", { important: false });
        updateUI();
        return true;
    },

    // === ВЫБОР НА ШАГЕ ===

    // Длительность одна для превью и исполнения; финальное исследование вознесения занимает 20 лет.
    getAdventureChoiceDuration(adventure, choice, outcome) {
        const duration = choice.duration || 0;
        const isAscension = adventure.id.startsWith("ascend_") || adventure.id.startsWith("ascend2_");
        const isFinalReward = outcome && outcome.rewards && outcome.nextStep === undefined;
        return isAscension && isFinalReward && duration === 0 ? 20 : duration;
    },

    chooseAdventureOption(adventureIdx, choiceIdx) {
        if (this.gameOver || this.pendingRebirth || this.expedition) return false;
        const adventure = this.activeAdventures[adventureIdx];
        if (!adventure || !adventure.awaitingChoice) return false;

        const adv = ADVENTURES.find(a => a.id === adventure.id);
        if (!adv) return false;
        if (adv.id === "elder_betrayal" && !this.isSectCrisisHome()) return false;

        const step = adv.steps[adventure.currentStep];
        if (!step) return false;

        const choice = step.choices[choiceIdx];
        if (!choice) return false;

        // Стоимость может зависеть от сведений, полученных на предыдущем шаге.
        const cost = typeof choice.cost === "function" ? choice.cost(adventure.flags) : choice.cost;
        if (cost) {
            if (cost.stones && this.stones < cost.stones) return false;
            if (cost.essence && this.daoEssence < cost.essence) return false;
            if (cost.pills && this.pills < cost.pills) return false;
            if (cost.dust && this.artifactDust < cost.dust) return false;
        }

        // Проверить check (может быть объектом или функцией от флагов)
        let passed = true;
        const check = this.getAdventureCheck(adv, choice, adventure.flags);
        if (check) {
            if (check.strength && this.strength + this.getArtifactBonus("strength") < check.strength) passed = false;
            if (check.spirit && this.spirit + this.getArtifactBonus("spirit") < check.spirit) passed = false;
            if (check.luck && this.luck + this.getArtifactBonus("luck") < check.luck) passed = false;
            if (check.combatPower && this.getCombatPower() < check.combatPower) passed = false;
            if (check.hasSect && !this.sect) passed = false;
            // Проверка флага
            if (check.flag && !adventure.flags[check.flag]) {
                // Альтернативный флаг заменяет только этот флаг, а не остальные проверки.
                if (!choice.altCheck?.flag || !adventure.flags[choice.altCheck.flag]) {
                    passed = false;
                }
            }
        }

        const outcome = passed ? choice.success : choice.fail;
        if (!outcome) return false; // Нет fail-ветки = нельзя провалить

        // Списать стоимость только после того, как найден допустимый исход.
        if (cost) {
            if (cost.stones) this.stones -= cost.stones;
            if (cost.essence) this.daoEssence -= cost.essence;
            if (cost.pills) this.pills -= cost.pills;
            if (cost.dust) this.artifactDust -= cost.dust;
        }

        // Ветку с наградами сохраняем ссылкой на данные: функции не переживают JSON-сейв.
        if (outcome.rewards) {
            adventure._pendingOutcome = {
                stepIdx: adventure.currentStep,
                choiceIdx: choiceIdx,
                passed: passed
            };
        } else if (outcome.effect) {
            const stepResults = [];
            outcome.effect(this, adventure.flags, stepResults);
            if (stepResults.length > 0) addLog(`Награды: ${stepResults.join(", ")}`, "reward", { important: true });
        }

        // Установить флаг
        if (outcome.flag) {
            adventure.flags[outcome.flag] = true;
        }

        // Сохранить историю шага
        adventure.completedSteps.push({
            stepIdx: adventure.currentStep,
            choiceIdx: choiceIdx,
            choiceText: choice.text,
            passed: passed,
            failText: (!passed && outcome.failText) ? outcome.failText : null
        });

        // Лог
        addLog(`${adv.name}: ${choice.text}`, "event", { important: true });
        if (!passed && outcome.failText) {
            addLog(outcome.failText, "danger", { important: true });
        }

        // Определить следующее состояние
        const dur = this.getAdventureChoiceDuration(adventure, choice, outcome);
        const isFinalReward = outcome.rewards && outcome.nextStep === undefined;
        if (outcome.rewards) {
            adventure._pendingRewards = typeof outcome.rewards === "function"
                ? outcome.rewards(adventure.flags)
                : outcome.rewards;
        }
        adventure.awaitingChoice = false;
        adventure.stepDuration = dur;
        adventure.stepStartYear = this.years;
        if (isFinalReward) {
            adventure._finalStep = true;
            if (dur === 0) this._completeAdventure(adventureIdx);
        } else if (outcome.nextStep !== undefined) {
            adventure._nextStep = outcome.nextStep;
            if (dur === 0) this._advanceAdventureStep(adventureIdx, false);
        }

        if (adv.id === "demon_lair" && passed && outcome.flag === "purified" && this.isSoulTainted()) {
            this.prestige.soulTainted = false;
            addLog("На Алтаре Кровавой Луны погасла последняя руна. Скверна покинула вашу душу.", "reward", { important: true });
            saveGame();
        }
        updateUI();
        return true;
    },

    // === ТИК (из passYear) ===

    tickAdventures() {
        if (this.flags.liu_pursuit) this.resumeSectCrisis();
        // Приглашение зависит от поступка в храме, а не от случайного пула слухов.
        if (this.flags.lotus_invitation_year <= this.years && !this.activeAdventures.length
            && !this.flags.lotus_invited && this.addAdventureRumor("ninth_lantern")) {
            this.flags.lotus_invited = true;
            addLog(ADVENTURES.find(a => a.id === "ninth_lantern").rumor, "event", { important: true });
        }
        if (this.flags.liu_sword_pending && this.hasArtifactSpace()) {
            this.grantLiuSword(this.flags.liu_sword_pending === "purified");
        }
        // Истечение слухов (100 лет)
        this.adventureRumors = this.adventureRumors.filter(r => {
            const adv = ADVENTURES.find(a => a.id === r.id);
            if (!adv || (!adv.condition(this) && !this.canKeepAscensionRumor(r.id))
                || this.completedAdventures.includes(r.id)) return false;
            if (this.years - r.appearedYear >= 100 && !r.id.startsWith("ascend")) {
                addLog(`Слух о "${this.getAdventureRumorInfo(adv).name}" развеялся...`, "system");
                return false;
            }
            return true;
        });

        // Слухи продолжают жить, даже пока герой в походе.
        if (this.expedition) return;
        // Тик активных приключений
        for (let i = this.activeAdventures.length - 1; i >= 0; i--) {
            const adventure = this.activeAdventures[i];
            if (adventure.awaitingChoice) continue; // Ждём решения игрока

            const elapsed = this.years - adventure.stepStartYear;
            if (elapsed >= adventure.stepDuration) {
                if (adventure._finalStep) {
                    this._completeAdventure(i);
                } else if (adventure._nextStep !== undefined) {
                    this._advanceAdventureStep(i);
                }
            }
        }
    },

    _advanceAdventureStep(idx, announce = true) {
        const adventure = this.activeAdventures[idx];
        if (!adventure || adventure._nextStep === undefined) return;

        const adv = ADVENTURES.find(a => a.id === adventure.id);
        const outcome = adv ? this._getAdventureRewardOutcome(adventure, adv) : null;
        const rewards = adventure._pendingRewards || (outcome
            ? (typeof outcome.rewards === "function" ? outcome.rewards(adventure.flags) : outcome.rewards)
            : null);

        // Погасить переход и награды до эффектов: повторный тик не выдаст их ещё раз.
        adventure.currentStep = adventure._nextStep;
        delete adventure._nextStep;
        delete adventure._pendingOutcome;
        delete adventure._pendingRewards;
        delete adventure._pendingEffect;
        delete adventure._finalStep;
        adventure.stepDuration = 0;

        if (rewards) {
            const results = this._grantAdventureRewards(rewards, adventure, outcome);
            if (results.length > 0) addLog(`Награды: ${results.join(", ")}`, "reward", { important: true });
            this.checkMilestones();
        }
        adventure.awaitingChoice = true;
        if (adv && announce) {
            addLog(`${adv.name}: новый этап приключения!`, "event", { important: false });
        }
        updateUI();
    },

    // === ЗАВЕРШЕНИЕ ===

    isSectCrisisHome() {
        return !!this.sect && (!this.flags.sect_crisis_sect || this.flags.sect_crisis_sect === this.sect.id);
    },

    // Возврата в прежнюю школу не будет. Уже заслуженный меч доставят
    // независимо от смены школы, а незавершённое дело останется в ней.
    endSectCrisisOnBetrayal() {
        if (!this.isSectCrisisHome()) return;
        const pursuit = this._parkLiuPursuit();
        if (!this.flags.sect_crisis_step && !pursuit && this.flags.liu_trail_age === undefined) return;
        this.flags.sect_crisis_sect = this.sect.id;
        delete this.flags.liu_pursuit;
        delete this.flags.liu_trail_age;
        if (pursuit) addLog("Погоню за Лю продолжат ученики прежней школы.", "system", { important: true });
    },

    _parkLiuPursuit() {
        const index = this.activeAdventures.findIndex(a => a.id === "elder_betrayal");
        if (index >= 0) this.flags.liu_pursuit = this.activeAdventures.splice(index, 1)[0];
        const rumor = this.adventureRumors.findIndex(r => r.id === "elder_betrayal");
        if (rumor >= 0) {
            const [trail] = this.adventureRumors.splice(rumor, 1);
            this.flags.liu_trail_age = this.years - trail.appearedYear;
        }
        return index >= 0;
    },

    resumeSectCrisis() {
        const pursuit = this.flags.liu_pursuit;
        if (pursuit && (pursuit.id !== "elder_betrayal" || ![0, 1].includes(pursuit.currentStep)
            || !pursuit.awaitingChoice || !Array.isArray(pursuit.completedSteps) || !pursuit.flags
            || typeof pursuit.flags !== "object" || Array.isArray(pursuit.flags))) {
            delete this.flags.liu_pursuit;
        }
        if (!this.isSectCrisisHome()) {
            this._parkLiuPursuit();
            return;
        }
        if (!this.flags.sect_crisis_step && (this.flags.liu_pursuit || this.flags.liu_trail_age !== undefined)) {
            this.flags.sect_crisis_step = 2;
            this.flags.sect_crisis_year = this.years;
        }
        if (!this.flags.sect_crisis_step) return;
        this.flags.sect_crisis_sect = this.sect.id;
        // Раньше любое завершение погони могло открыть благодарность.
        // В спорном случае возвращаем встречу, а не бесплатную награду.
        if (this.flags.sect_crisis_step === 3 && !this.flags.liu_defeated) {
            if (this.hasClaimedLiuSword()) this.flags.liu_defeated = true;
            else this.flags.sect_crisis_step = 2;
        }
        if (this.flags.liu_pursuit && !this.isTravelBusy()) {
            this.activeAdventures.push(this.flags.liu_pursuit);
            delete this.flags.liu_pursuit;
        }
        if (this.flags.liu_trail_age !== undefined && this.addAdventureRumor("elder_betrayal")) {
            this.adventureRumors[this.adventureRumors.length - 1].appearedYear -= this.flags.liu_trail_age;
            delete this.flags.liu_trail_age;
        }
    },

    defeatLiu(purified = false, results) {
        if (!this.isSectCrisisHome() || this.flags.liu_defeated) return null;
        this.flags.sect_crisis_sect = this.sect.id;
        this.flags.liu_defeated = true;
        delete this.flags.liu_escaped;
        delete this.flags.liu_trail_age;
        this.flags.sect_crisis_step = 3;
        this.flags.sect_crisis_year = this.years;
        this.adventureRumors = this.adventureRumors.filter(r => r.id !== "elder_betrayal");
        if (this.hasClaimedLiuSword()) return null;
        if (!this.hasArtifactSpace()) {
            this.flags.liu_sword_pending = purified ? "purified" : "ordinary";
            addLog("Для меча Лю нет места. Освободите ячейку, и в следующем году вам доставят трофей.", "system", { important: true });
            return null;
        }
        return this.grantLiuSword(purified, results);
    },

    hasClaimedLiuSword() {
        if (this.flags.liu_sword_claimed) return true;
        // Завершение погони ещё не означает ни победу, ни получение меча.
        const legacyClaim = this.artifacts.some(art =>
            (art.uniqueReward === "liu_sword" || ["Меч Старейшины Лю", "Очищенный Меч Лю"].includes(art.name))
            && (art.rewardBirthYear === undefined || art.rewardBirthYear === this.birthYear)
        );
        if (legacyClaim) this.flags.liu_sword_claimed = true;
        return legacyClaim;
    },

    grantLiuSword(purified = false, results) {
        if (this.hasClaimedLiuSword()) return null;
        const sword = this.generateArtifact("rare", "weapon");
        if (!sword) return null;
        sword.name = purified ? "Очищенный Меч Лю" : "Меч Старейшины Лю";
        sword.uniqueReward = "liu_sword";
        sword.rewardBirthYear = this.birthYear;
        if (!this.addArtifact(sword)) return null;
        this.flags.liu_sword_claimed = true;
        delete this.flags.liu_sword_pending;
        if (results) results.push(`артефакт: ${sword.name}`);
        return sword;
    },

    _getAdventureRewardOutcome(adventure, adv) {
        // Старые сейвы не содержат ссылки, но сохраняют текст выбора и результат проверки.
        const history = adventure.completedSteps || [];
        const selected = adventure._pendingOutcome || history[history.length - 1];
        if (!selected) return null;
        const step = adv.steps[selected.stepIdx];
        if (!step) return null;
        const choiceIdx = Number.isInteger(selected.choiceIdx)
            ? selected.choiceIdx
            : step.choices.findIndex(c => c.text === selected.choiceText || c.legacyTexts?.includes(selected.choiceText));
        const choice = step.choices[choiceIdx];
        if (!choice) return null;
        const outcome = selected.passed === false ? choice.fail : choice.success;
        return outcome && outcome.rewards ? outcome : null;
    },

    // Сюжетная награда идёт перед общим бонусом за завершение. У каждой
    // свой остаток до потолка, оба результата попадают в итог приключения.
    grantAdventureDao(share, source, results) {
        if (!this.sect || this.realmIndex < 3) return;
        const gained = this.addDaoProgress(Math.floor(this.daoNeeded() * share));
        results.push(this.formatDaoGain(gained) + (gained > 0 ? ` (${source})` : ""));
    },

    _grantAdventureRewards(rewards, adventure, outcome) {
        const results = [];

        // Камни
        if (rewards.stones && rewards.stones.max > 0) {
            const base = rewards.stones.min + Math.random() * (rewards.stones.max - rewards.stones.min);
            const amount = Math.floor(base * (1 + this.realmIndex * 0.2));
            this.stones += amount;
            results.push(formatCountedReward(amount, "stones"));
        }
        if (rewards.bonusStones) {
            this.stones += rewards.bonusStones;
            results.push(formatCountedReward(rewards.bonusStones, "stones") + " (тайник)");
        }

        // Эссенция
        if (rewards.essence && rewards.essence.max > 0) {
            const base = rewards.essence.min + Math.random() * (rewards.essence.max - rewards.essence.min);
            const amount = Math.floor(base);
            this.daoEssence += amount;
            results.push(`+${amount} эссенции`);
        }

        // Пилюли
        if (rewards.pills && rewards.pills.max > 0) {
            const base = rewards.pills.min + Math.random() * (rewards.pills.max - rewards.pills.min);
            const amount = Math.floor(base);
            if (amount > 0) {
                this.pills += amount;
                results.push(formatCountedReward(amount, "pills"));
            }
        }

        // Пыль артефактов
        if (rewards.dust && rewards.dust.max > 0) {
            const base = rewards.dust.min + Math.random() * (rewards.dust.max - rewards.dust.min);
            const amount = Math.floor(base);
            if (amount > 0) {
                this.artifactDust += amount;
                results.push(`+${amount} пыли`);
            }
        }

        // Артефакт
        if (rewards.artifactChance && Math.random() < rewards.artifactChance) {
            const tierOrder = ["common", "uncommon", "rare", "epic", "legendary", "divine"];
            let minTier = rewards.artifactMinTier || null;
            let art;
            if (minTier) {
                const minIdx = tierOrder.indexOf(minTier);
                let tier = this._rollArtifactTier();
                const rolledIdx = tierOrder.indexOf(tier);
                if (rolledIdx < minIdx) tier = minTier;
                art = this.generateArtifact(tier);
            } else {
                art = this.generateArtifact();
            }
            if (art && this.addArtifact(art)) {
                results.push(`артефакт: ${art.name}`);
            }
        }

        // Техника
        if (rewards.techniqueChance && Math.random() < rewards.techniqueChance) {
            const unlearned = this.getRewardTechniquePool();
            if (unlearned.length > 0) {
                const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                this.learnTechnique(tech.id);
                results.push(`техника: ${tech.name}`);
            }
        }

        // Свиток
        if (rewards.scrollChance && Math.random() < rewards.scrollChance) {
            const added = this.addDaoScroll(1);
            if (added > 0) results.push(formatCountedReward(added, "scrolls") + " Воли Дао");
        }

        // Вклад секты
        if (rewards.contribution && this.sect) {
            this.sect.contribution += rewards.contribution;
            this._syncSectRank();
            results.push(`+${rewards.contribution} вклад секты`);
        }

        // Бонус статов
        if (rewards.bonusStats) {
            if (rewards.bonusStats.strength) { this.strength += rewards.bonusStats.strength; results.push(`+${rewards.bonusStats.strength} сила`); }
            if (rewards.bonusStats.spirit) { this.spirit += rewards.bonusStats.spirit; results.push(`+${rewards.bonusStats.spirit} дух`); }
            if (rewards.bonusStats.luck) { this.luck += rewards.bonusStats.luck; results.push(`+${rewards.bonusStats.luck} удача`); }
        }

        // Эффект выбранной ветки
        if (outcome && outcome.effect) {
            outcome.effect(this, adventure.flags, results);
        }
        return results;
    },

    _completeAdventure(idx) {
        const adventure = this.activeAdventures[idx];
        if (!adventure) return;

        const adv = ADVENTURES.find(a => a.id === adventure.id);
        if (!adv) {
            this.activeAdventures.splice(idx, 1);
            return;
        }

        const outcome = this._getAdventureRewardOutcome(adventure, adv);
        // Старый сейв мог пометить промежуточный выбор как финал до исправления данных.
        if (outcome && outcome.nextStep !== undefined) {
            adventure._nextStep = outcome.nextStep;
            this._advanceAdventureStep(idx);
            return;
        }

        // Удаляем до вызова эффектов, чтобы повторный тик не выдал награды второй раз.
        this.activeAdventures.splice(idx, 1);
        if (this.completedAdventures && this.completedAdventures.includes(adv.id)) return;

        const rewards = adventure._pendingRewards || (outcome
            ? (typeof outcome.rewards === "function" ? outcome.rewards(adventure.flags) : outcome.rewards)
            : {});
        // Развязке важно, что герой знал до награды. В сохранение попадает уже готовый текст.
        const ending = typeof outcome?.ending === "function"
            ? outcome.ending(adventure.flags, this)
            : outcome?.ending;
        if (ending) addLog(ending, "event", { important: true });
        const lastChoice = adventure.completedSteps?.at(-1);
        const decision = [lastChoice?.choiceText, ending || lastChoice?.failText].filter(Boolean);
        if (decision.length) this.recordPersonalEvent("adventure", [adv.name, ...decision].join("\n"));
        const results = this._grantAdventureRewards(rewards, adventure, outcome);

        if (adv.id.startsWith("ascend_")) this.rememberEarnedDepth(adv.id.slice("ascend_".length));

        // Дао прогресс от приключения (+5-15%)
        if (this.realmIndex >= 3 && this.sect) {
            const daoSpeedBonus = this.getDaoSpeedMultiplier();
            const daoGain = this.daoNeeded() * (0.05 + Math.random() * 0.10) * daoSpeedBonus;
            const gained = this.addDaoProgress(daoGain);
            const result = this.formatDaoGain(gained);
            if (gained > 0 || !results.includes(result)) results.push(result);
        }

        addLog(`Приключение "${adv.name}" завершено!`, "breakthrough", { important: true });
        if (results.length > 0) {
            addLog(`Награды: ${results.join(", ")}`, "reward", { important: true });
        }

        this.lastAdventureReward = {
            id: adv.id,
            name: adv.name,
            rewards: results.slice(),
            year: this.years
        };
        // Провал уже попал в хронику при выборе, повторно показываем его только в карточке.
        if (ending || outcome?.failText) this.lastAdventureReward.ending = ending || outcome.failText;

        // Кулдаун для pity-системы
        this._lastAdventureCompleteYear = this.years;
        this.adventureDiscovery = { poolKey: "", waitYears: 0, lastCompleteYear: this.years };

        // Одноразовое — запомнить завершённое (текущая жизнь + перманентно)
        if (!this.completedAdventures) this.completedAdventures = [];
        if (!this.completedAdventures.includes(adv.id)) {
            this.completedAdventures.push(adv.id);
        }
        const advKey = "completed_adventure_" + adv.id;
        if (!this.prestige.permanentMilestones.includes(advKey)) {
            this.prestige.permanentMilestones.push(advKey);
            if (adv.id === "ascend2_spirit_forest") {
                addLog("В «Книге прошлых жизней» навсегда открыта страница Восстановления Древесной Ци. Её можно выбрать при старте с Золотого Ядра.", "reward", { important: true });
            }
        }
        // Счётчик общих завершений (с повторами, за все жизни)
        this.prestige.totalAdventures = (this.prestige.totalAdventures || 0) + 1;
        // Повторное прохождение в новой жизни может открыть другую развязку.
        this.recordSpringTrial(adventure);
        this.recordAdventureLore(adventure);

        this.checkMilestones();
        updateUI();
    },

    // === ОТКАЗ ===

    abandonAdventure(idx) {
        if (this.gameOver || this.pendingRebirth) return false;
        const adventure = this.activeAdventures[idx];
        if (!adventure) return false;

        const adv = ADVENTURES.find(a => a.id === adventure.id);
        addLog(`Приключение "${adv ? adv.name : "???"}" прервано.`, "system", { important: true });
        this.activeAdventures.splice(idx, 1);
        if (adv?.ascendCost && this.canKeepAscensionRumor(adv.id)) {
            this.adventureRumors.push({ id: adv.id, appearedYear: this.years });
        }
        updateUI();
        return true;
    }
});
