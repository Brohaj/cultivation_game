// ============================================================
// GAME/EXPEDITIONS.JS — Тайные Царства: экспедиции
// Зависит от: game/state.js, data/locations.js, game/artifacts.js
// ============================================================

// В карточках и заголовках остаются имена из data/locations.js.
// Для рассказа в Хрониках нужны направления пути на каждой глубине.
const EXPEDITION_ROUTES = {
    spirit_forest: [
        ["в Лес Духовных Трав", "из Леса Духовных Трав"],
        ["в Сердце Древнего Леса", "из Сердца Древнего Леса"],
        ["к Корню Мира", "от Корня Мира"]
    ],
    beast_cave: [
        ["в Пещеру Древнего Зверя", "из Пещеры Древнего Зверя"],
        ["в Логово Праотца Зверей", "из Логова Праотца Зверей"],
        ["в Охотничьи Угодья Праотца", "из Охотничьих Угодий Праотца"]
    ],
    forgotten_ruins: [
        ["в Руины Забытой Секты", "из Руин Забытой Секты"],
        ["в Запретный Архив Секты", "из Запретного Архива Секты"],
        ["на поиски Тайны Совета Девяти", "с поисков Тайны Совета Девяти"]
    ],
    heavenly_auction: [
        ["на Небесный Аукцион", "с Небесного Аукциона"],
        ["на Небесный Чёрный Рынок", "с Небесного Чёрного Рынка"]
    ],
    demon_abyss: [
        ["в Бездну Демонов", "из Бездны Демонов"],
        ["в Сердце Бездны", "из Сердца Бездны"]
    ],
    immortal_palace: [
        ["во Дворец Павшего Бессмертного", "из Дворца Павшего Бессмертного"],
        ["в Тронный Зал Бессмертного", "из Тронного Зала Бессмертного"]
    ],
    sect_secret_realm: [
        ["в Тайное Царство Секты", "из Тайного Царства Секты"],
        ["в Истинное Царство Секты", "из Истинного Царства Секты"]
    ]
};

Object.assign(game, {
    // У героя одна поездка. Слухи и отложенные сюжетные встречи её не занимают.
    isTravelBusy() {
        return !!this.expedition || this.activeAdventures.length > 0;
    },

    // === ВОЗНЕСЕНИЕ ЛОКАЦИИ ===

    canAscendLocation(locationId) {
        if (this.gameOver || this.pendingRebirth || this.isTravelBusy()) return false;
        if (!ADVENTURES.some(adv => adv.id === `ascend_${locationId}`)) return false;
        if (this.ascendedLocations[locationId]) return false;
        if ((this.expeditionCompletions?.[locationId] || 0) < this.getLocationAscensionRequirement(locationId, 1)) return false;
        const cost = LOCATION_ASCEND_COST;
        return this.stones >= cost.stones && this.daoEssence >= cost.essence && this.artifactDust >= cost.dust;
    },

    ascendLocation(locationId) {
        if (!this.canAscendLocation(locationId)) return false;
        const cost = LOCATION_ASCEND_COST;
        this.stones -= cost.stones;
        this.daoEssence -= cost.essence;
        this.artifactDust -= cost.dust;
        this.ascendedLocations[locationId] = (this.ascendedLocations[locationId] || 0) + 1;
        this.rememberEarnedDepth(locationId);
        const ascData = LOCATION_ASCENDED[locationId];
        const name = ascData ? ascData.name : locationId;
        addLog(`Тайное Царство вознесено! ${name} — награды удвоены.`, "breakthrough", { important: true });
        updateUI();
        return true;
    },

    getLocationName(locationId, tier = this.ascendedLocations[locationId] || 0) {
        if (tier >= 2 && typeof LOCATION_ASCENDED_2 !== "undefined" && LOCATION_ASCENDED_2[locationId]) {
            return LOCATION_ASCENDED_2[locationId].name;
        }
        if (tier >= 1 && LOCATION_ASCENDED[locationId]) {
            return LOCATION_ASCENDED[locationId].name;
        }
        const loc = LOCATIONS.find(l => l.id === locationId);
        return loc ? loc.name : locationId;
    },

    getLocationDescription(locationId, tier = this.ascendedLocations[locationId] || 0) {
        if (tier >= 2 && typeof LOCATION_ASCENDED_2 !== "undefined" && LOCATION_ASCENDED_2[locationId]) {
            return LOCATION_ASCENDED_2[locationId].description;
        }
        if (tier >= 1 && LOCATION_ASCENDED[locationId]) {
            return LOCATION_ASCENDED[locationId].description;
        }
        const loc = LOCATIONS.find(l => l.id === locationId);
        return loc ? loc.description : "";
    },

    // Первый и второй уровни глубины требуют 10 и 20 общих успешных походов.
    // Боевые тело и секта сокращают именно число походов; Аукцион остаётся торговым путём.
    getLocationAscensionRequirement(locationId, destinationTier = 1) {
        const base = destinationTier >= 2 ? 20 : 10;
        if (locationId === "heavenly_auction") return base;
        const body = this.getActiveBodyPerks().expeditionProgressReduction || 0;
        const sect = this.getSectBonus("expeditionProgressReduction");
        const reduction = Math.min(0.35, Math.max(0, body + sect));
        const spring = locationId === "demon_abyss" && destinationTier === 1 && this.getSpringLevel() === 3
            ? this.flags.springAbyssCarry || 0 : 0;
        return Math.max(1, Math.ceil(base * (1 - reduction)) - spring);
    },

    // === ПРОВЕРКА ДОСТУПА ===

    hasHuntRoute(locationId) {
        return locationId === CRIMSON_HUNT.locationId && this.sect?.id === CRIMSON_HUNT.sectId;
    },

    getExpeditionDepth(locationId) {
        // Риск и добыча относятся к глубине на момент оплаты охоты.
        if (this.expedition?.mode === "hunt" && this.expedition.locationId === locationId) {
            return this.expedition.huntDepth;
        }
        return this.ascendedLocations[locationId] || 0;
    },

    getExpeditionName(locationId, mode = "regular") {
        const name = this.getLocationName(locationId, this.getExpeditionDepth(locationId));
        return mode === "hunt" ? `Охота · ${name}` : name;
    },

    getExpeditionRoute(locationId) {
        const depth = this.getExpeditionDepth(locationId);
        const route = EXPEDITION_ROUTES[locationId]?.[depth];
        if (route) return route;
        const name = this.getLocationName(locationId, depth);
        return [`в царство «${name}»`, `из царства «${name}»`];
    },

    getExpeditionEntry(loc) {
        const depth = this.getExpeditionDepth(loc.id);
        const price = (loc.entryCost || 0) * (1 + depth);
        const credit = Math.min(price, this.bodyLegacy?.travelCredit || 0);
        return { cost: price - credit, credit };
    },

    canStartExpedition(locationId, mode = "regular") {
        if (this.gameOver || this.pendingRebirth || this.isTravelBusy()) return false;
        if (mode !== "regular" && mode !== "hunt") return false;
        if (mode === "hunt" && (!this.hasHuntRoute(locationId) || !this.hasArtifactSpace())) return false;

        const loc = LOCATIONS.find(l => l.id === locationId);
        if (!loc) return false;
        if (this.realmIndex < loc.minRealm) return false;
        if (loc.combatCheck && this.getCombatPower() < loc.combatCheck) return false;
        if (this.stones < this.getExpeditionEntry(loc).cost) return false;
        if (loc.requiresSectRank) {
            if (!this.sect) return false;
            const rank = this.getCurrentSectRank();
            const reqRankIdx = SECT_RANKS.findIndex(r => r.id === loc.requiresSectRank);
            if (this.getSectRankIndex() < reqRankIdx) return false;
        }
        return true;
    },

    hasExpeditionPractice() {
        return this.prestige.permanentMilestones.includes(SEASONED_TRAVELER.id);
    },

    // Временная тренировка принадлежит походу. Явный выбор или расписание
    // отменяют возврат к медитации даже при выборе того же занятия.
    syncExpeditionPractice() {
        if (!this.expedition || this.gameOver || this.pendingRebirth) return;
        const scheduled = this.getPracticePlanActivity();
        if (scheduled) {
            this.expedition.autoPractice = false;
            this.currentActivity = scheduled;
        } else if (this.expedition.autoPractice) {
            // Старое сохранение могло включить тренировку ещё до получения награды.
            this.expedition.autoPractice = this.hasExpeditionPractice();
            this.currentActivity = this.expedition.autoPractice ? this.getSectPracticeActivity() : "meditation";
        }
    },

    _endExpedition() {
        const resumeMeditation = this.expedition.autoPractice;
        const pausedAt = this.expedition.adventurePausedAt;
        if (pausedAt != null) {
            for (const adventure of this.activeAdventures) {
                adventure.stepStartYear += this.years - pausedAt;
            }
        }
        this.expedition = null;
        this._expeditionJustEnded = true;
        // План после получения наград может выбрать уже другую цель.
        this.currentActivity = this.getPracticePlanActivity()
            || (resumeMeditation ? "meditation" : this.currentActivity);
        // Погоня, прерванная сменой секты, возобновляется до попытки автоповтора.
        if (this.flags.liu_pursuit) this.resumeSectCrisis();
    },

    // === СТАРТ ЭКСПЕДИЦИИ ===

    startExpedition(locationId, mode = "regular") {
        if (!this.canStartExpedition(locationId, mode)) return false;
        const loc = LOCATIONS.find(l => l.id === locationId);
        if (!loc) return false;

        // Оплата входа
        const entry = this.getExpeditionEntry(loc);
        this.stones -= entry.cost;
        if (entry.credit) delete this.bodyLegacy.travelCredit;

        this._lastExpeditionId = locationId;
        this._lastExpeditionMode = mode;
        const rewardMultipliers = this.getExpeditionRewardMultipliers(loc);
        // Ци и Дао компенсируют только время обычного маршрута, в том числе на охоте.
        const cultivationReward = this.getExpeditionCultivationReward(loc);
        this.expedition = {
            locationId, mode, entry,
            startYear: this.years,
            baseDuration: mode === "hunt" ? CRIMSON_HUNT.duration : loc.duration,
            travelDuration: mode === "hunt" ? this.getExpeditionDuration(loc, mode) : cultivationReward.duration,
            ...(mode === "hunt" ? { huntDepth: this.ascendedLocations[locationId] || 0 } : {}),
            autoPractice: this.currentActivity === "meditation" && this.hasExpeditionPractice(),
            rewardMultipliers,
            cultivationReward
        };
        this.syncExpeditionPractice();

        const estDuration = this.getAdjustedExpeditionDuration();
        const [to] = this.getExpeditionRoute(loc.id);
        const hunt = mode === "hunt";
        addLog(`Вы отправились ${to}${hunt ? " на охоту" : ""}. Срок — ${countedResource(estDuration, "years")}.`,
            "breakthrough", { important: false, breakTrip: hunt });
        updateUI();
        return true;
    },

    // Условия похода фиксируются при отправлении; новые ускорения действуют на следующий.
    getAdjustedExpeditionDuration() {
        if (!this.expedition) return 0;
        const promisedDuration = this.expedition.travelDuration ?? this.expedition.cultivationReward?.duration;
        if (Number.isFinite(promisedDuration) && promisedDuration >= 10) return promisedDuration;
        const base = this.expedition.baseDuration || this.expedition.duration || 0;
        return this.getExpeditionDuration({ duration: base });
    },

    getExpeditionDuration(loc, mode = "regular") {
        const speedBonus = this.getFormationBonus("expeditionSpeed")
            + (this.getActiveBodyPerks().expeditionSpeed || 0)
            + this.getArtifactBonus("expeditionSpeed") * 0.01;
        const speed = 1 + Math.max(0, speedBonus);
        const regular = Math.max(10, Math.floor(loc.duration / speed));
        // Ускорения не должны превращать трофей в бесплатную награду на минимальном сроке.
        return mode === "hunt" && loc.id === CRIMSON_HUNT.locationId
            ? Math.max(regular + 1, Math.floor(CRIMSON_HUNT.duration / speed)) : regular;
    },

    // === ЭФФЕКТИВНАЯ ОПАСНОСТЬ (с учётом эпохи, мировых событий и вознесения) ===

    _getLocDangerBase(loc) {
        if (!loc) return 0;
        if (this.getExpeditionDepth(loc.id) && loc.ascend && loc.ascend.dangerLevel !== undefined) {
            return loc.ascend.dangerLevel;
        }
        return loc.dangerLevel || 0;
    },

    getEffectiveDangerLevel(loc) {
        const base = this._getLocDangerBase(loc);
        if (base <= 0) return 0;
        let mult = 1;
        const era = this.getCurrentEra();
        if (era && era.dangerWeight) mult *= era.dangerWeight;
        if (this.worldEvent && this.worldEvent.modifiers.dangerWeight) {
            mult *= this.worldEvent.modifiers.dangerWeight;
        }
        return Math.floor(base * mult);
    },

    // === ПРОВЕРКА ЗАВЕРШЕНИЯ (вызывается из passYear) ===

    // Шанс провала экспедиции за год (0 если мощь >= effectiveDanger)
    getExpeditionFailChance(loc = LOCATIONS.find(l => l.id === this.expedition?.locationId)) {
        if (!loc) return 0;
        const danger = this.getEffectiveDangerLevel(loc);
        if (danger <= 0) return 0;
        const power = this.getCombatPower();
        if (power >= danger) return 0;
        // Чем сильнее не дотягиваешь, тем выше шанс (максимум 25% в год).
        const deficit = (danger - power) / danger;
        return Math.min(0.25, deficit * 0.30);
    },

    // Условный прогноз при неизменной мощи и опасности. В игре бросок идёт каждый год.
    getExpeditionRisk(loc, years) {
        const annual = this.getExpeditionFailChance(loc);
        const total = 1 - Math.pow(1 - annual, Math.max(0, years));
        return { annual, total };
    },

    tickExpedition() {
        if (!this.expedition || this.gameOver || this.pendingRebirth || this._paused) return;

        // Проверка провала (каждый год)
        const failChance = this.getExpeditionFailChance();
        if (failChance > 0 && Math.random() < failChance) {
            this._failExpedition();
            return;
        }

        const elapsed = this.years - this.expedition.startYear;
        if (elapsed >= this.getAdjustedExpeditionDuration()) {
            this._completeExpedition();
        }
    },

    _failExpedition() {
        if (!this.expedition) return;
        const loc = LOCATIONS.find(l => l.id === this.expedition.locationId);
        const from = loc ? this.getExpeditionRoute(loc.id)[1] : "из похода";
        const elapsed = this.years - this.expedition.startYear;

        const failure = this.expedition.mode === "hunt" ? "Охота сорвалась." : "Пришлось отступить.";
        addLog(`${failure} Вы вернулись ${from} ни с чем.`, "danger", { important: true });
        addLog(`В пути — ${countedResource(elapsed, "years")} из ${this.getAdjustedExpeditionDuration()}.`, "system", { important: false });

        this._endExpedition();
        updateUI();
    },

    // === РАСЧЁТ НАГРАД ===

    // Общая модель для выдачи наград и их предпросмотра.
    getExpeditionRewardMultipliers(loc) {
        if (this.expedition && this.expedition.locationId === loc.id && this.expedition.rewardMultipliers) {
            return this.expedition.rewardMultipliers;
        }
        const era = this.getCurrentEra();
        const modifiers = (this.worldEvent && this.worldEvent.modifiers) || {};
        const eraBonus = Math.max(0, (era ? era.rewardWeight || 1 : 1) - 1);
        const eventBonus = Math.max(0, (modifiers.expeditionReward || 1) - 1);
        const stoneEventBonus = Math.max(0, (modifiers.stoneIncome || 1) - 1);
        const dangerBonus = this._getLocDangerBase(loc) > 0 ? this.getDangerRewardBonus() : 0;
        const ascTier = this.getExpeditionDepth(loc.id);
        const ascendMult = ascTier >= 2 ? 2.5 : ascTier >= 1 ? 2 : 1;
        const bonus = Math.min(3, eraBonus + eventBonus + dangerBonus);
        const stoneBonus = Math.min(3, eraBonus + eventBonus + dangerBonus + stoneEventBonus);
        const total = (1 + bonus) * ascendMult;
        const stoneTotal = (1 + stoneBonus) * ascendMult;
        const rewardRealm = Math.max(0, Math.min(this.realmIndex, loc.minRealm + 2 * ascTier, 10));
        const realmMult = 1 + rewardRealm * 0.3;
        const luckMult = 1 + this.getRewardLuckBonus();
        return {
            eraName: era ? era.name : "",
            eventName: this.worldEvent ? this.worldEvent.name : "",
            total, stoneTotal, bonus, stoneBonus, era: eraBonus, event: eventBonus,
            danger: dangerBonus, ascend: ascendMult, realm: realmMult, luck: luckMult,
            stones: stoneTotal * realmMult * luckMult,
            resources: total * luckMult, pills: total,
        };
    },

    // Для незавершённого снимка фиксируем доступные при загрузке условия.
    ensureExpeditionRewardSnapshot() {
        if (!this.expedition) return;
        const loc = LOCATIONS.find(l => l.id === this.expedition.locationId);
        if (!loc) return;
        if (!this.expedition.rewardMultipliers) this.expedition.rewardMultipliers = this.getExpeditionRewardMultipliers(loc);
        if (!this.expedition.cultivationReward) this.expedition.cultivationReward = this.getExpeditionCultivationReward(loc);
    },

    getExpeditionArtifactReward(loc, mode = this.expedition?.locationId === loc.id ? this.expedition?.mode : "regular") {
        const rewards = loc.rewards;
        const ascData = this.getExpeditionDepth(loc.id) && loc.ascend ? loc.ascend : null;
        const tiers = ARTIFACT_TIER_ORDER;
        const maxTier = (ascData && ascData.artifactMaxTier) || rewards.artifactMaxTier || null;
        let minTier = (ascData && ascData.artifactMinTier) || rewards.artifactMinTier || null;
        const perks = this.getActiveBodyPerks();
        const tierBonus = perks.artifactTierBonus || 0;
        if (tierBonus) {
            const minIdx = minTier ? tiers.indexOf(minTier) : 0;
            minTier = tiers[Math.min(tiers.length - 1, minIdx + tierBonus)];
        }
        // Повышение тира телом соблюдает верхнюю границу самой локации.
        if (minTier && maxTier && tiers.indexOf(minTier) > tiers.indexOf(maxTier)) minTier = maxTier;
        // Мощный Воин сохраняет преимущество, даже когда его личный риск уже нулевой.
        const low = tiers.indexOf(minTier || tiers[0]);
        const high = tiers.indexOf(maxTier || tiers.at(-1));
        const qualityRolls = high > low && this._getLocDangerBase(loc) > 0
            ? perks.artifactQualityRolls || 1 : 1;
        const belowMax = high > low ? ARTIFACT_TIER_CDF[high - 1] : 0;
        const topTierChance = rewards.artifactChance ? 1 - belowMax ** qualityRolls : 0;
        const luck = Math.max(0, this.getTotalLuck());
        const hunt = mode === "hunt" && loc.id === CRIMSON_HUNT.locationId;
        const totalChance = hunt ? 1 : (rewards.artifactChance || 0) * (1 + 0.5 * luck / (luck + 50));
        return {
            minTier, maxTier, qualityRolls, topTierChance,
            firstChance: Math.min(1, totalChance),
            secondChance: Math.min(1, Math.max(0, totalChance - 1)),
            extraArtifact: !!(rewards.artifactChance && perks.extraArtifact),
        };
    },

    getExpeditionScrollReward(loc) {
        const ascTier = this.getExpeditionDepth(loc.id);
        const ascChance = ascTier >= 1 && loc.ascend ? loc.ascend.scrollChance || 0 : 0;
        return { guaranteed: ascTier >= 2 ? 1 : 0, chance: loc.rewards.scrollChance || ascChance };
    },

    getExpeditionCultivationReward(loc) {
        if (this.expedition && this.expedition.locationId === loc.id && this.expedition.cultivationReward) {
            return this.expedition.cultivationReward;
        }
        const duration = this.getExpeditionDuration(loc);
        const ascTier = this.getExpeditionDepth(loc.id);
        const grade = loc.cultivationRealm === null ? null : Math.min(10, loc.cultivationRealm + 2 * ascTier);
        const relevance = grade === null ? 0 : Math.pow(0.5, Math.max(0, this.realmIndex - grade));
        const needed = this.qiNeeded();
        const meditationQi = this.getMeditationQiPerSec(false) * GAME_SECONDS_PER_YEAR * duration;
        const qi = Number.isFinite(needed)
            ? Math.floor(Math.max(0, Math.min(needed, meditationQi * EXPEDITION_CULTIVATION.qiReturn * relevance))) : 0;
        const sectMultiplier = this.sect && (loc.daoSect === this.sect.id || loc.daoSect === "current_sect") ? 2 : 1;
        let daoMin = 0;
        if (this.realmIndex >= 3 && this.sect && loc.daoSect !== "no_dao" && grade !== null) {
            const rewardRealm = Math.min(this.realmIndex, grade);
            const base = 15 + rewardRealm * 8 + (this.subLevel - 1) * 3;
            daoMin = base * duration / EXPEDITION_CULTIVATION.daoYears * sectMultiplier * this.getDaoSpeedMultiplier();
        }
        return { qi, meditationQi, duration, grade, relevance,
            daoMin, daoMax: daoMin * 1.5, sectMultiplier, sectId: this.sect ? this.sect.id : null };
    },

    getExpeditionDaoReward(loc) {
        const reward = this.getExpeditionCultivationReward(loc);
        // Постижение относится к Пути секты, в которой был начат поход.
        const sameSect = this.sect && this.sect.id === reward.sectId;
        return { min: sameSect ? reward.daoMin : 0, max: sameSect ? reward.daoMax : 0, sectMultiplier: reward.sectMultiplier };
    },

    _completeExpedition() {
        if (!this.expedition) return;
        const loc = LOCATIONS.find(l => l.id === this.expedition.locationId);
        if (!loc) {
            this._endExpedition();
            return;
        }

        const mode = this.expedition.mode || "regular";
        const name = this.getExpeditionName(loc.id, mode);
        const rewards = loc.rewards;
        const results = [];
        let importantReward = false;
        this.recordFlameHunt(loc);

        const era = this.getCurrentEra();
        const mult = this.getExpeditionRewardMultipliers(loc);

        if (rewards.stones && rewards.stones.max > 0) {
            const stoneBase = rewards.stones.min + Math.random() * (rewards.stones.max - rewards.stones.min);
            const stoneReward = Math.floor(stoneBase * mult.stones);
            this.stones += stoneReward;
            results.push(formatCountedReward(stoneReward, "stones"));
        }

        // Эссенция Дао
        if (rewards.essence && rewards.essence.max > 0) {
            const essBase = rewards.essence.min + Math.random() * (rewards.essence.max - rewards.essence.min);
            const essReward = Math.floor(essBase * mult.resources);
            this.daoEssence += essReward;
            results.push(formatCountedReward(essReward, "essence"));
        }

        // Пыль артефактов
        if (rewards.dust && rewards.dust.max > 0) {
            const dustBase = rewards.dust.min + Math.random() * (rewards.dust.max - rewards.dust.min);
            const dustReward = Math.floor(dustBase * mult.resources);
            if (dustReward > 0) {
                this.artifactDust += dustReward;
                results.push(formatCountedReward(dustReward, "dust"));
            }
        }

        // Пилюли
        if (rewards.pills) {
            const pillBase = rewards.pills.min + Math.random() * (rewards.pills.max - rewards.pills.min);
            const pillReward = Math.floor(pillBase * mult.pills);
            if (pillReward > 0) {
                this.pills += pillReward;
                results.push(formatCountedReward(pillReward, "pills"));
            }
        }

        // Артефакт (шанс масштабируется удачей; если >100%, остаток — шанс второго)
        if (rewards.artifactChance) {
            const artifactReward = this.getExpeditionArtifactReward(loc);
            const { minTier, maxTier, qualityRolls } = artifactReward;
            const rollArt = () => {
                const rolled = ARTIFACT_TIER_ORDER.indexOf(this._rollArtifactTier(qualityRolls));
                const low = minTier ? ARTIFACT_TIER_ORDER.indexOf(minTier) : 0;
                const high = maxTier ? ARTIFACT_TIER_ORDER.indexOf(maxTier) : ARTIFACT_TIER_ORDER.length - 1;
                return this.generateArtifact(ARTIFACT_TIER_ORDER[Math.min(high, Math.max(low, rolled))]);
            };

            // Первый артефакт
            if (mode === "hunt" || Math.random() < artifactReward.firstChance) {
                const art = rollArt();
                if (this.addArtifact(art, mode === "hunt")) {
                    results.push(`артефакт: ${art.name}`);
                }
            }

            // Второй артефакт: только остаток сверх 100%.
            if (artifactReward.secondChance > 0) {
                if (Math.random() < artifactReward.secondChance) {
                    const art = rollArt();
                    if (this.addArtifact(art)) {
                        results.push(`артефакт (бонус): ${art.name}`);
                    }
                }
            }

            // Дополнительный артефакт соблюдает те же границы тира локации.
            if (artifactReward.extraArtifact && mode === "hunt" && !this.hasArtifactSpace(true)) {
                results.push("нет места для дополнительного артефакта Дитя Небес");
                importantReward = true;
            } else if (artifactReward.extraArtifact) {
                const extraArt = rollArt();
                // Трофей уже в рюкзаке, его место больше не удерживаем.
                if (this.addArtifact(extraArt, mode === "hunt")) {
                    results.push(`доп. артефакт: ${extraArt.name}`);
                }
            }
        }

        // Свиток Воли Дао (шанс, включая ascend)
        const scrollReward = this.getExpeditionScrollReward(loc);
        if (scrollReward.guaranteed || (scrollReward.chance && Math.random() < scrollReward.chance)) {
            const added = this.addDaoScroll(scrollReward.guaranteed || 1);
            if (added > 0) {
                results.push(formatCountedReward(added, "scrolls") + " Воли Дао");
                // На второй глубине свиток входит в каждую выплату.
                // Случайная находка остаётся отдельным событием.
                if (!scrollReward.guaranteed) importantReward = true;
            }
        }

        // Техника (редкий шанс)
        if (rewards.techniqueChance && Math.random() < rewards.techniqueChance) {
            // Найти технику, которой у игрока нет
            const unlearned = this.getRewardTechniquePool();
            if (unlearned.length > 0) {
                const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                this.learnTechnique(tech.id);
                results.push(`техника: ${tech.name}`);
                importantReward = true;
            }
        }

        const cultivationReward = this.getExpeditionCultivationReward(loc);
        if (this.sect?.id === "moon_lake" && cultivationReward.sectId === "moon_lake") {
            const key = loc.id === "forgotten_ruins" ? "moonRuins" : loc.id === "demon_abyss" ? "moonAbyss" : null;
            if (key) this.flags[key] = Math.min(3, (this.flags[key] || 0) + 1);
        }
        if (cultivationReward.qi > 0) {
            const qiGain = this.addQi(cultivationReward.qi);
            if (qiGain > 0) results.push(formatQiGain(qiGain));
        }

        const daoReward = this.getExpeditionDaoReward(loc);
        if (daoReward.max > 0) {
            const rolledDao = daoReward.min + Math.random() * (daoReward.max - daoReward.min);
            const daoGain = this.addDaoProgress(rolledDao);
            results.push(this.formatDaoGain(daoGain) + (daoGain > 0 && daoReward.sectMultiplier > 1 ? " (×2 секта)" : ""));
        }

        const depth = this.getExpeditionDepth(loc.id);
        const [, from] = this.getExpeditionRoute(loc.id);
        const hunt = mode === "hunt";
        addLog(`${hunt ? "Охота удалась. " : ""}Вы вернулись ${from}.`, "breakthrough",
            hunt ? { important: true } : { important: true, trip: loc.id, tripName: name });
        const bonusParts = [];
        if (mult.era > 0.01) bonusParts.push(`${mult.eraName || era.name} +${Math.round(mult.era * 100)}%`);
        if (mult.event > 0.01) bonusParts.push(`${mult.eventName || "мировое событие"} +${Math.round(mult.event * 100)}%`);
        if (mult.danger > 0.01) bonusParts.push(`опасность +${Math.round(mult.danger * 100)}%`);
        if (mult.bonus > 0.01) bonusParts.push(`итого ×${mult.total.toFixed(2)}`);
        const bonusSuffix = bonusParts.length > 0 ? ` (${bonusParts.join(", ")})` : "";
        addLog(`Награды: ${results.join(", ")}${bonusSuffix}`, "reward", { important: importantReward });

        // Сохраняем последнюю награду для отображения в UI
        this.lastExpeditionReward = {
            locationId: loc.id,
            locationName: name,
            mode,
            rewards: results.slice(),
            year: this.years
        };

        this._endExpedition();

        // Флаги для достижений
        this.flags.completedExpedition = true;
        this.flags["expedition_" + loc.id] = true;
        // Учитываем опасность царства на этой глубине, даже если герой свёл свой риск к нулю.
        if (this._getLocDangerBase(loc) > 0) {
            this.flags.combatExpeditionsCompleted = (this.flags.combatExpeditionsCompleted || 0) + 1;
        }
        // Счётчик завершений для вознесения
        if (!this.expeditionCompletions) this.expeditionCompletions = {};
        this.expeditionCompletions[loc.id] = (this.expeditionCompletions[loc.id] || 0) + 1;
        this.prestige.expeditionsCompleted = (this.prestige.expeditionsCompleted || 0) + 1;
        this.recordExpeditionLore(loc.id, depth, mode);

        this.rememberEarnedDepth(loc.id);

        // Шанс услышать слух о приключении во время экспедиции
        this._rollExpeditionRumor();

        // Награда за 50-е возвращение действует уже в следующем автопоходе Воина.
        this.checkMilestones();
        const autoPerks = this.getActiveBodyPerks();
        if (autoPerks.autoExpedition && this._autoExpeditionEnabled !== false && !this.isTravelBusy()) {
            const restarted = this.startExpedition(loc.id, mode);
            if (!restarted) {
                const reason = hunt && !this.hasHuntRoute(loc.id) ? "вы покинули Орден" :
                    hunt && !this.hasArtifactSpace() ? "нет места для трофея" :
                    this.stones < this.getExpeditionEntry(loc).cost ? "не хватает камней" : "путь закрыт";
                addLog(`Повтор ${hunt ? "охоты" : "похода"} остановлен — ${reason}.`, "system", { important: true });
            }
        }

        updateUI();
    },

    // Шанс слуха о приключении после экспедиции (~20%)
    _rollExpeditionRumor() {
        if (Math.random() > 0.20) return;

        const available = this._getAvailableAdventureRumors().filter(a => this.canDiscoverAdventureRumor(a.id));
        if (available.length === 0) return;

        const adv = available[Math.floor(Math.random() * available.length)];
        if (this.discoverAdventureRumor(adv.id)) {
            addLog(`В дороге вам рассказали: «${adv.rumor}»`, "event", { important: true });
        }
    },

    // Прогресс экспедиции (0-1)
    getExpeditionProgress() {
        if (!this.expedition) return 0;
        const elapsed = this.years - this.expedition.startYear;
        return Math.min(1, elapsed / this.getAdjustedExpeditionDuration());
    },

    // Оставшееся время
    getExpeditionTimeLeft() {
        if (!this.expedition) return 0;
        const elapsed = this.years - this.expedition.startYear;
        return Math.max(0, this.getAdjustedExpeditionDuration() - elapsed);
    },
});
