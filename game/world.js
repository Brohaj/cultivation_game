// ============================================================
// GAME/WORLD.JS — Эпохи, мировые события, достижения, игровые события
// Зависит от: game/state.js, game/formulas.js, game/techniques.js
// ============================================================

// Метка относится ко всей сцене, включая реплику после выдачи награды.
// У одноразовых сюжетных откликов и открытий есть собственные ключи.
const CHRONICLE_EVENTS = new Set([
    "disciple_help_in_courtyard", "fox_demon_echo", "apothecary_return", "caravan_ally_return",
    "elder_patriarch_reveal", "granny_return", "hermit_master_return", "star_prophecy_fulfilled",
    "torn_scroll", "torn_scroll_2", "sect_recruitment", "abyss_forbidden_tome",
    "artifact_trial_reward", "artifact_heavenly", "wandering_blacksmith_grid",
    "find_weapon", "find_armor", "find_accessory", "find_treasure",
]);

function chronicleEventMeta(event) {
    const important = event.important ?? (event.type === "danger" || event.type === "breakthrough" ||
        !!event.chainId || event.id?.startsWith("rebirth_") || CHRONICLE_EVENTS.has(event.id));
    return { important };
}

Object.assign(game, {
    // === ЭПОХИ ===

    getCurrentEra() {
        let currentEra = ERAS[0];
        for (const era of ERAS) {
            if (this.years >= era.startYear) currentEra = era;
        }
        return currentEra;
    },

    // === БОНУСЫ ЭПОХ (перманентные) ===

    // Проверяет, достигнута ли эпоха (мировое время не сбрасывается)
    hasReachedEra(eraId) {
        const era = ERAS.find(e => e.id === eraId);
        if (!era) return false;
        return this.years >= era.startYear;
    },

    // Бонус к доходу камней (+1 с Золотой Эры)
    getEraStoneIncomeBonus() {
        return this.hasReachedEra("golden") ? 1 : 0;
    },

    // Бонус к слотам формаций (+1 с Раскола Небес)
    getEraFormationSlotBonus() {
        return this.hasReachedEra("heavenly_schism") ? 1 : 0;
    },

    // Софткап статов (100 → 150 → 200 по эпохам)
    getEraStatSoftcap() {
        if (this.hasReachedEra("chaos")) return 200;
        if (this.hasReachedEra("desolation")) return 150;
        return 100;
    },

    // Divine-тир вознесения техник (с Пробуждения Древних)
    isDivineTechAscendUnlocked() {
        return this.hasReachedEra("awakening");
    },

    // Скидка на кармические улучшения (-20% с Нового Порядка)
    getEraKarmaDiscount() {
        return this.hasReachedEra("new_order") ? 0.20 : 0;
    },

    // Кап прорыва (95% → 100% с Разрушения Дао)
    getEraBreakthroughCap() {
        return this.hasReachedEra("dao_erosion") ? 1.0 : 0.95;
    },

    // === ПЕРЕХОД ЭПОХИ ===

    _onEraChange(era) {
        const messages = {
            conflict: [
                "У чайной на перевале повесили вторую доску для объявлений. На одной ищут попутчиков, на другой — пропавших.",
                "Каждое утро седая женщина стирает имя сына со второй доски и пишет его на первой."
            ],
            invasion: [
                "Ворота на перевале держат вместе праведные и демонические культиваторы. На ночь они меняются караулами.",
                "В чайной кипятят воду для раненых. Даже у свежей ци привкус гари."
            ],
            golden: [
                "За одним столом в чайной старые враги спорят, кому достались лучшие трофеи. Хозяйка вывешивает у входа дощечку.",
                "«За разбитую посуду обе стороны платят поровну»."
            ],
            twilight: [
                "На Небесном Аукционе бронзовое зеркало показало, как его отливают. Мастер в отражении вдруг обернулся.",
                "Хозяин торгов накрыл зеркало шёлком. Из-под ткани ещё долго доносился стук молотка."
            ],
            heavenly_schism: [
                "На рассвете в долину спустились два посланника с противоречащими друг другу указами. На обоих подлинная печать Двора.",
                "К вечеру река потекла вспять. Оба посланника отправились искать переправу."
            ],
            desolation: [
                "От главного зала на перевале остались только ступени.",
                "Уцелевшие наставники смели пепел со ступеней и рассадили на них учеников. На первый урок каждый принёс по горсти земли для нового сада."
            ],
            awakening: [
                "В долину спустился великан и попросил назвать гору, на которой стоит. Ответа он не понял.",
                "Пастух вывел палкой на земле старое имя с межевого камня. Великан сел на траву и заплакал."
            ],
            immortal_war: [
                "По ночам в море теряются корабли. На картах ещё отмечены созвездия, которых уже нет.",
                "Вчера старый кормчий провёл флотилию домой по отражению звёзд в древнем бронзовом зеркале."
            ],
            new_order: [
                "На перевале разобрали последнюю заставу. Караваны идут без охраны.",
                "У бывшего стражника спрашивают, что он теперь будет делать. «Сначала пройду по этой дороге до конца»."
            ],
            dao_erosion: [
                "В чайной на перевале раздался звон разбитой посуды. Только тогда чашка соскользнула с края стола.",
                "Сильнейшие мастера ищут выход в Изначальный Хаос."
            ],
            chaos: [
                "От прежних небес осталась полоска света над горами. За ней уже различимы берега других миров.",
                "На перевале пахнет дымом. Кто-то поставил воду для чая."
            ]
        };
        // Механические бонусы (перманентные)
        const bonuses = {
            golden:          "Мир изменился: +1 камень дохода в год.",
            twilight:        "Мир изменился: артефакты высших рангов могут нести редкие свойства.",
            heavenly_schism: "Мир изменился: +1 слот формации.",
            desolation:      "Теперь сила и дух дают полную прибавку к медитации до 150 вместо 100.",
            awakening:       "Техники можно вознести до божественного качества.",
            new_order:       "Мир изменился: кармические улучшения стоят на 20% меньше.",
            dao_erosion:     "Шанс прорыва теперь может достигать 100%.",
            chaos:           "Теперь сила и дух дают полную прибавку к медитации до 200 вместо 150."
        };

        const lines = messages[era.id];
        if (lines) {
            addLog(lines[0], "reward", { important: true });
            if (lines[1]) addLog(lines[1], "breakthrough", { important: true });
        }
        if (bonuses[era.id]) {
            addLog(bonuses[era.id], "system", { important: true });
        }
    },

    // === МИРОВЫЕ СОБЫТИЯ ===

    checkWorldEvent() {
        if (this.worldEvent) {
            if (this.years >= this.worldEvent.startYear + this.worldEvent.duration) {
                addLog(`Мировое событие «${this.worldEvent.name}» завершилось.`, "system", { important: true });
                this.worldEvent = null;
            }
            return;
        }
        if (this.years - this.lastWorldEventYear < 150) return;
        if (Math.random() > 0.03) return;

        const available = WORLD_EVENTS.filter(we => this.years >= we.minYear && (!we.minRealm || this.realmIndex >= we.minRealm));
        if (available.length === 0) return;

        const we = available[Math.floor(Math.random() * available.length)];
        this.worldEvent = {
            id: we.id,
            name: we.name,
            startYear: this.years,
            duration: we.duration,
            modifiers: { ...we.modifiers },
            color: we.color
        };
        this.lastWorldEventYear = this.years;
        addLog(`Мировое событие · ${we.name}. ${we.description} Продлится ${countedResource(we.duration, "years")}.`,
            "breakthrough", { important: true });
    },

    // === ДОСТИЖЕНИЯ ===

    checkMilestones() {
        // Трекинг: Глава Секты (rank 4) → перманентный маркер
        if (this.sect && this.getSectRankIndex() >= 4) {
            const key = "mastered_sect_" + this.sect.id;
            if (!this.prestige.permanentMilestones.includes(key)) {
                this.prestige.permanentMilestones.push(key);
            }
        }
        for (const m of MILESTONES) this._checkMilestone(m);
    },

    // Условие может исчезнуть до следующего тика, например при заточке
    // на паузе. Сразу проверяем затронутые цели без обхода всего каталога.
    checkMilestonesById(...ids) {
        for (const id of ids) this._checkMilestone(MILESTONE_BY_ID.get(id));
    },

    checkPowerMilestones() {
        this.checkMilestonesById("combat_power_50", "combat_power_200", "combat_power_500");
    },

    _checkMilestone(m) {
        if (this.milestones.includes(m.id) || !m.check(this)) return;
        this.milestones.push(m.id);
        if (this.prestige.permanentMilestones.includes(m.id)) return;
        this.prestige.permanentMilestones.push(m.id);
        const tierInfo = MILESTONE_TIERS[m.tier] || MILESTONE_TIERS.bronze;
        const reward = m.unlock ? ` ${m.unlock}` : "";
        addLog(`${tierInfo.icon} "${m.name}"${reward}`, "breakthrough", { important: true });
    },

    // === СОБЫТИЯ ===

    triggerEvent() {
        if (this.gameOver || this.pendingRebirth) return;
        this._lastEventTime = Date.now();

        const era = this.getCurrentEra();

        const chainEvent = this.getChainEvent();
        if (chainEvent) {
            this.executeEvent(chainEvent);
            return;
        }

        // 50% шанс что события не будет (разгрузка лога)
        if (Math.random() < 0.50) return;

        // Пасхалки — редкие (5% шанс на проверку, потом выбор из доступных)
        if (Math.random() < 0.05) {
            const availableEnc = MANHUA_ENCOUNTERS.filter(enc => !enc.condition || enc.condition(this));
            if (availableEnc.length > 0) {
                const enc = availableEnc[Math.floor(Math.random() * availableEnc.length)];
                const logType = enc.type === "danger" ? "danger" : "event";
                const meta = chronicleEventMeta(enc);
                addLog(enc.text, logType, meta);
                const result = enc.effect(this);
                if (result) addLog(result, logType, meta);
                this.checkMilestones();
                updateUI();
                return;
            }
        }

        const available = EVENTS.filter(e => !e.condition || e.condition(this));
        if (available.length === 0) return;

        const weighted = available.map(e => {
            // Сюжетная встреча может временно получить больший вес без второго броска.
            let weight = e.weight ? e.weight(this) : 1;
            if (e.type === "danger") weight *= (era ? era.dangerWeight : 1);
            if (e.type === "reward") {
                weight *= (era ? era.rewardWeight : 1);
                // Удача увеличивает вес наградных событий
                weight *= (1 + this.getRewardLuckBonus());
            }
            if (this.worldEvent) {
                if (e.type === "danger" && this.worldEvent.modifiers.dangerWeight) {
                    weight *= this.worldEvent.modifiers.dangerWeight;
                }
                if (e.type === "reward" && this.worldEvent.modifiers.rewardWeight) {
                    weight *= this.worldEvent.modifiers.rewardWeight;
                }
            }
            return { event: e, weight };
        });

        const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
        let roll = Math.random() * totalWeight;
        let chosen = weighted[0].event;
        for (const w of weighted) {
            roll -= w.weight;
            if (roll <= 0) { chosen = w.event; break; }
        }

        this.executeEvent(chosen);
    },

    executeEvent(event) {
        // Запоминаем ресурсы для расчёта бонусов
        const savedStones = this.stones;
        const savedPills = this.pills;
        const savedContribution = this.sect?.contribution;

        const meta = chronicleEventMeta(event);
        addLog(event.text, event.type, meta);
        const result = event.effect(this);
        if (result) {
            addLog(result, event.type === "danger" ? "danger" : "reward", meta);
            if (event.id?.startsWith("rebirth_")) this.recordPersonalEvent("trace", event.text + "\n" + result);
        }
        if (this.sect?.contribution !== savedContribution) this._syncSectRank();

        // Общий бонус за опасные события (секта + техники + артефакты + формации + тело)
        if (event.type === "danger") {
            const dangerBonus = this.getDangerRewardBonus();
            if (dangerBonus > 0) {
                const gainedStones = this.stones - savedStones;
                const gainedPills = this.pills - savedPills;
                if (gainedStones > 0) {
                    const extraStones = Math.max(1, Math.floor(gainedStones * dangerBonus));
                    this.stones += extraStones;
                    addLog(`Бонус за опасность: ${formatCountedReward(extraStones, "stones")} (+${Math.round(dangerBonus * 100)}%)`, "reward", { important: true });
                }
                if (gainedPills > 0) {
                    const extraPills = Math.max(1, Math.floor(gainedPills * dangerBonus));
                    this.pills += extraPills;
                    addLog(`Бонус за опасность: ${formatCountedReward(extraPills, "pills")}`, "reward", { important: true });
                }
            }
        }

        // Бонус удачи к наградам (только для reward событий)
        if (event.type === "reward") {
            const luckBonus = this.getRewardLuckBonus();
            if (luckBonus > 0) {
                const extraStones = Math.floor((this.stones - savedStones) * luckBonus);
                const extraPills = Math.floor((this.pills - savedPills) * luckBonus);
                if (extraStones > 0) { this.stones += extraStones; addLog(`Удача: ${formatCountedReward(extraStones, "stones")}`, "reward", meta); }
                if (extraPills > 0) { this.pills += extraPills; addLog(`Удача: ${formatCountedReward(extraPills, "pills")}`, "reward", meta); }
            }
        }

        this.checkQiCap();
        this.checkMilestones();
        updateUI();
    },

    getChainEvent() {
        for (const chain of EVENT_CHAINS) {
            if (chain.condition && !chain.condition(this)) continue;
            if (chain.minYearsBetween) {
                const lastYear = this.flags[`${chain.chainId}_year`];
                if (lastYear && this.years - lastYear < chain.minYearsBetween) continue;
            }
            if (Math.random() < 0.3) {
                return chain;
            }
        }
        return null;
    },
});
