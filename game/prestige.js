// ============================================================
// GAME/PRESTIGE.JS — Духовный корень, карма, перерождение, вознесение тел
// Зависит от: game/state.js, game/formulas.js, game/techniques.js
// ============================================================

Object.assign(game, {
    // === ДУХОВНЫЙ КОРЕНЬ ===

    getMinRootTier() {
        const body = REBIRTH_BODIES.find(b => b.id === this.prestige.lastBody);
        const perks = this.getActiveBodyPerks();
        // Минимум берётся из действующего происхождения и его вознесения.
        // Выбранный в этой жизни корень остаётся неизменным.
        const tiers = [this._minRootTier, body?.minRootTier, perks.minRoot]
            .filter(tier => SPIRITUAL_ROOTS.some(root => root.tier === tier));
        return tiers.sort((a, b) => TIER_ORDER[b] - TIER_ORDER[a])[0] || null;
    },

    getAvailableRoots() {
        const minTier = this.getMinRootTier();
        const available = SPIRITUAL_ROOTS.filter(root => {
            if (minTier) {
                if (TIER_ORDER[root.tier] < TIER_ORDER[minTier]) return false;
                // Сам минимум гарантирован телом; более высокие корни нужно открыть.
                if (root.tier === minTier) return true;
            }
            const req = root.unlock;
            if (!req) return true;
            if (req.rebirths && this.getQualifiedRebirths() < req.rebirths) return false;
            if (req.milestone && !(this.prestige.permanentMilestones || []).includes(req.milestone)) return false;
            return true;
        });
        if (!minTier && !available.some(r => r.id === "common")) {
            const common = SPIRITUAL_ROOTS.find(r => r.id === "common");
            if (common) available.unshift(common);
        }
        return available;
    },

    // Получить разблокированные элементы для выбора (из мастерства сект)
    getUnlockedElements() {
        const map = {
            mastered_sect_jade_purity: "water",
            mastered_sect_crimson_flame: "fire",
            mastered_sect_moon_lake: "wood",
            mastered_sect_hidden_hermit: "wind",
            mastered_abyss: "void"
        };
        const unlocked = [];
        for (const [key, elem] of Object.entries(map)) {
            if ((this.prestige.permanentMilestones || []).includes(key)) {
                unlocked.push(elem);
            }
        }
        return unlocked;
    },

    // Может ли игрок выбирать элементы (кармический апгрейд + есть разблокированные)
    canChooseElements() {
        return ((this.prestige.karmaUpgrades || {}).elementChoice || 0) >= 1 && this.getUnlockedElements().length > 0;
    },

    selectSpiritualRoot(rootId, chosenElements) {
        if (this.spiritualRoot || this.gameOver || this.pendingRebirth) return null;
        const chosen = this.getAvailableRoots().find(r => r.id === rootId);
        if (!chosen) return null;

        let elements = [];
        const maxElements = typeof chosen.elements === "number" ? chosen.elements : (Array.isArray(chosen.elements) ? chosen.elements.length : 0);

        const unlocked = this.getUnlockedElements();
        const selected = Array.isArray(chosenElements) && this.canChooseElements()
            ? [...new Set(chosenElements)].filter(id => unlocked.includes(id) && ELEMENTS.some(e => e.id === id)).slice(0, maxElements)
            : [];
        if (selected.length > 0) {
            elements = selected;
        } else if (typeof chosen.elements === "number" && chosen.elements > 0) {
            const shuffled = [...ELEMENTS].sort(() => Math.random() - 0.5);
            elements = shuffled.slice(0, Math.min(chosen.elements, ELEMENTS.length)).map(e => e.id);
        } else if (Array.isArray(chosen.elements)) {
            elements = [...chosen.elements];
        }

        this.spiritualRoot = {
            id: chosen.id,
            name: chosen.name,
            description: chosen.description,
            qiMultiplier: chosen.qiMultiplier,
            elements: elements,
            tier: chosen.tier,
            color: chosen.color
        };

        if (chosen.statBonus) {
            for (const [stat, val] of Object.entries(chosen.statBonus)) {
                this[stat] = (this[stat] || 0) + val;
            }
        }

        return this.spiritualRoot;
    },

    // === АКТИВНЫЙ ПЕРК ТЕЛА ===
    // Возвращает id перка текущего тела (учитывая вознесение)
    getBodyPerk() {
        const body = REBIRTH_BODIES.find(b => b.id === (this.prestige.lastBody || "peasant"));
        return body ? body.perk : null;
    },

    // Уровень вознесения тела
    getBodyAscensionLevel(bodyId) {
        return (this.prestige.bodyAscensions && this.prestige.bodyAscensions[bodyId]) || 0;
    },

    // Активный перк с учётом вознесения — возвращает объект с параметрами
    getActiveBodyPerks(bodyId = this.prestige.lastBody || "peasant") {
        const body = REBIRTH_BODIES.find(b => b.id === bodyId);
        if (!body) return {};

        const ascLevel = this.getBodyAscensionLevel(bodyId);
        const ascensions = BODY_ASCENSIONS[bodyId];

        // Базовые перки тела
        const perks = { id: body.perk };

        // Перки по типу тела
        switch (body.perk) {
            case "karmaBonus":
                perks.karmaBonus = body.karmaBonus;
                break;
            case "stoneIncome":
                perks.stoneIncomeMult = 1.3;
                perks.formationDiscount = 0.2;
                perks.contributionMult = 2.0;
                perks.canExchange = true;
                break;
            case "xpSpeed":
                // Эффект через технику body_masters_legacy
                break;
            case "alchemist":
                perks.refineCount = 4; // рефайн 4:1 вместо 5:1
                perks.carryOver = 0.5;
                perks.disassembleBonus = 0.5;
                break;
            case "warrior":
                perks.expeditionSpeed = 0.05;
                perks.combatMult = 1.3;
                perks.expeditionProgressReduction = 0.10;
                break;
            case "demonPact":
                perks.karmaBonus = 0.25;
                perks.combatMult = 1.5;
                perks.demonStatPct = 0.5;
                break;
            case "daoInsight":
                perks.ascendDiscount = 0.3;
                break;
            case "sectProdigy":
                perks.sectFromRealm0 = true;
                perks.contributionMult = 1.5;
                break;
            case "fortuneBreak":
                perks.demonReduction = 0.45;
                perks.breakthroughBonus = 0.08;
                break;
            case "masterSmith":
                perks.keepFailstacks = true;
                perks.enhanceBonus = 0.1;
                perks.disassembleBonus = 1.0;
                break;
            case "heavenExplorer":
                perks.expeditionSpeed = 0.10;
                perks.artifactTierBonus = 1;
                break;
            case "ancientPower":
                perks.formationBonus = 2;
                break;
            case "arhatWisdom":
                perks.karmaBonus = 0.5;
                perks.freeUpgradeLevel = 1;
                break;
        }

        // Применить вознесение — перезаписывает/усиливает перки
        if (ascLevel > 0 && ascensions) {
            const asc = ascensions[ascLevel - 1]; // 0-indexed
            if (asc && asc.perkUpgrade) {
                Object.assign(perks, asc.perkUpgrade);
            }
        }

        return perks;
    },

    // === ПЕРЕРОЖДЕНИЕ ===

    getLifePeakRealm() {
        return Math.max(this.realmIndex || 0, this._maxRealmThisLife || 0);
    },

    isCurrentLifeQualified(peakRealm = this.getLifePeakRealm(), startingRealm = this._startingRealmThisLife || 0,
        breakthroughs = this.totalBreakthroughs || 0) {
        return peakRealm >= 3 && (peakRealm > startingRealm || breakthroughs > 0);
    },

    getQualifiedRebirths(includeClosingLife = false) {
        const count = Math.max(0, this.prestige.qualifiedRebirths || 0);
        if (!includeClosingLife || this.pendingRebirth?.progressionCredited) return count;
        const qualifies = this.pendingRebirth?.qualifiedLife ?? this.isCurrentLifeQualified();
        return count + (qualifies ? 1 : 0);
    },

    getBodyLives(bodyId) {
        return Math.max(0, this.prestige.bodyLives?.[bodyId] || 0);
    },

    _creditClosingLife() {
        const pending = this.pendingRebirth;
        if (!pending || pending.progressionCredited) return;
        pending.peakRealm ??= this.getLifePeakRealm();
        pending.startingRealm ??= this._startingRealmThisLife || 0;
        pending.breakthroughs ??= this.totalBreakthroughs || 0;
        pending.qualifiedLife ??= this.isCurrentLifeQualified(pending.peakRealm, pending.startingRealm, pending.breakthroughs);
        pending.closingBodyId ||= this.prestige.lastBody || "peasant";
        if (pending.qualifiedLife) {
            this.prestige.qualifiedRebirths = this.getQualifiedRebirths() + 1;
            this.prestige.bodyLives ||= {};
            this.prestige.bodyLives[pending.closingBodyId] = this.getBodyLives(pending.closingBodyId) + 1;
        }
        pending.progressionCredited = true;
    },

    getSectContributionKarma() {
        if (!this.sect) return 0;
        const ranks = getSectRanks(this.sect.id);
        const headThreshold = ranks.length ? ranks[ranks.length - 1].contribution : 0;
        if (headThreshold <= 0) return 0;
        const progress = Math.max(0, Math.min(1, (this.sect.contribution || 0) / headThreshold));
        // Сложность секты уже учтена в её пороге. Излишек вклада за закрытым
        // реалмом ранга не обходит фактически достигнутый ранг.
        return Math.floor(Math.min(2 * this.getSectRankIndex(), 8 * Math.sqrt(progress)));
    },

    // У достижений, открывающих автоматизацию, своя награда вместо кармы.
    getMilestoneKarma() {
        let count = 0, percent = 0;
        for (const id of this.milestones) {
            const m = MILESTONE_BY_ID.get(id);
            if (!m || m.unlock) continue;
            count++;
            if (this.prestige.totalRebirths >= 1 && ["bronze", "silver", "gold"].includes(m.tier)) percent++;
        }
        return { base: Math.floor(count / 5), percent };
    },

    calculateKarma(naturalDeath, sources = null) {
        // Минимум realm 3 (Золотое Ядро) для получения кармы
        if (this.realmIndex < 3) return 0;

        let karma = 0;
        // Реалм: экспоненциальная прогрессия (—,—,—,4,7,11,17,25,36,50,68,90,118,152,195)
        karma += this.realmIndex;
        const age = Math.floor(this.characterAge() / 500);
        const techniques = Math.floor(this.techniques.length * 0.3);
        karma += age + techniques;
        const milestoneKarma = this.getMilestoneKarma();
        karma += milestoneKarma.base;
        // Прорывы: считаем только с реалма 3+, после Махаяны каждый прорыв ценен
        let btKarma = 0;
        const subLevels = 4; // SUB_LEVELS
        for (let r = 3; r < this.realmIndex; r++) {
            const perBreak = r >= 9 ? 5 + (r - 9) * 3 : 0.5;
            btKarma += subLevels * perBreak;
        }
        if (this.realmIndex >= 3) {
            btKarma += this.subLevel * (this.realmIndex >= 9 ? 5 + (this.realmIndex - 9) * 3 : 0.5);
        }
        karma += Math.floor(btKarma);
        // Бонус от секты: ранг + нормализованный вклад (до +8 у Главы).
        const rank = this.sect ? this.getSectRankIndex() : 0;
        const contribution = this.sect ? this.getSectContributionKarma() : 0;
        karma += rank + contribution;
        // Бонус кармы от тела (базовый + вознесённый) + формации
        const perks = this.getActiveBodyPerks();
        const bodyKarmaBonus = perks.karmaBonus || 0;
        const formationKarmaBonus = this.getFormationBonus("karmaBonus");
        const artifactKarmaBonus = this.getArtifactBonus("karmaBonus") * 0.01;
        const totalKarmaBonus = bodyKarmaBonus + formationKarmaBonus + artifactKarmaBonus;
        if (totalKarmaBonus > 0) {
            karma = Math.floor(karma * (1 + totalKarmaBonus));
        }
        // Множитель кармы от секты (масштабируется рангом: низкий ранг — штраф, высокий — бонус)
        const sectKarmaMult = this.getSectBonus("karmaMultiplier");
        if (sectKarmaMult && sectKarmaMult !== 0) {
            karma = Math.floor(karma * sectKarmaMult);
        }
        // Бонус кармы от достижений: +1% за каждое бронзовое/серебряное/золотое (только после первого перерождения)
        if (milestoneKarma.percent > 0) {
            karma = Math.floor(karma * (100 + milestoneKarma.percent) / 100);
        }
        // Мудрость Полной Жизни: +50% за естественную смерть
        if (naturalDeath) {
            karma = Math.floor(karma * 1.5);
        }
        // Одно семя связывает нынешнюю жизнь с будущей. Второе не удваивает дар.
        // Флаги живут до перерождения; уже начисленная pendingRebirth не пересчитывается.
        if (this.flags.ancient_tree_seed || this.flags.dao_tree_seed) {
            karma = Math.floor(karma * 1.30);
        }
        // Плата за принятие демона взимается с итога этой жизни, включая семя и естественную смерть.
        if (this.flags.abyssDemonChoice === "accepted") karma = Math.floor(karma * 3 / 5);
        if (sources) Object.assign(sources, {
            realm: this.realmIndex, age, techniques, milestones: milestoneKarma.base,
            breakthroughs: Math.floor(btKarma), rank, contribution, bodyKarmaBonus,
            formationKarmaBonus, artifactKarmaBonus, sectKarmaMult, milestonePercent: milestoneKarma.percent,
            seed: !!(this.flags.ancient_tree_seed || this.flags.dao_tree_seed), pact: this.flags.abyssDemonChoice === "accepted"
        });
        return karma;
    },

    getBodyMilestoneRequirements(body, forAscension = false) {
        // После зачётной жизни в теле можно купить первую звезду на ступени
        // возврата. Сам выбор тела получает эту льготу только после оплаты.
        const level = this.getBodyAscensionLevel(body.id);
        const firstOffer = forAscension && level === 0 && this.getBodyLives(body.id) > 0;
        const returnRealm = BODY_ASCENSIONS[body.id]?.[firstOffer ? 0 : level - 1]?.perkUpgrade?.returnRealm;
        return (body.requirement?.milestones || []).map(id => {
            const milestone = MILESTONES.find(m => m.id === id);
            if (milestone?.requiredRealm != null && returnRealm != null) {
                return { requiredRealm: returnRealm, label: REALMS[returnRealm].name, met: this.realmIndex >= returnRealm };
            }
            const requiredRealm = milestone?.requiredRealm;
            // Достижения сохраняются, но ступень нужна в конце текущей жизни.
            const met = requiredRealm != null ? milestone.check(this)
                : this.prestige.permanentMilestones.includes(id) || this.milestones.includes(id);
            const label = requiredRealm != null ? REALMS[requiredRealm].name : milestone?.name || id;
            return { requiredRealm, label, met };
        });
    },

    isBodyUnlocked(bodyId) {
        return this._meetsBodyRequirements(bodyId, false);
    },

    isBodyAscensionAvailable(bodyId) {
        return !!BODY_ASCENSIONS[bodyId] && this._meetsBodyRequirements(bodyId, true);
    },

    _meetsBodyRequirements(bodyId, forAscension) {
        const body = REBIRTH_BODIES.find(b => b.id === bodyId);
        if (!body) return false;
        if (!body.requirement) return true;
        const req = body.requirement;
        if (this.getBodyMilestoneRequirements(body, forAscension).some(r => !r.met)) return false;
        // Заканчивающаяся зачётная жизнь учитывается один раз: после beginRebirth
        // она уже внесена в счётчик, при прямом вызове пока только прогнозируется.
        if (req.rebirths && this.getQualifiedRebirths(true) < req.rebirths) return false;
        return true;
    },

    applyKarmaUpgrades() {
        // Бонус Золотого Архата: +N бесплатных уровней ко всем улучшениям
        const perks = this.getActiveBodyPerks();
        const freeLevel = perks.freeUpgradeLevel || 0;

        for (const upgrade of KARMA_UPGRADES) {
            const baseLevel = this.prestige.karmaUpgrades[upgrade.id] || 0;
            const level = baseLevel + freeLevel;
            if (level <= 0) continue;
            // Множитель ×2 за уровень (для Кармического Наследия)
            const mult = upgrade.effectMultiplier ? Math.pow(upgrade.effectMultiplier, level - 1) : 1;
            const effectLevel = upgrade.effectMultiplier ? mult : level;
            if (upgrade.effect.strength) this.strength += Math.floor(upgrade.effect.strength * effectLevel);
            if (upgrade.effect.spirit) this.spirit += Math.floor(upgrade.effect.spirit * effectLevel);
            if (upgrade.effect.luck) this.luck += Math.floor(upgrade.effect.luck * effectLevel);
            if (upgrade.effect.stones) this.stones += Math.floor(upgrade.effect.stones * effectLevel);
            if (upgrade.effect.pills) this.pills += Math.floor(upgrade.effect.pills * effectLevel);
            if (upgrade.effect.essence) this.daoEssence += Math.floor(upgrade.effect.essence * effectLevel);
            if (upgrade.effect.dust) this.artifactDust += Math.floor(upgrade.effect.dust * effectLevel);
        }

        const start = this.getStartingRealmForBody(this.prestige.lastBody);
        if (start > this.realmIndex) {
            this.realmIndex = start;
            this.subLevel = 1;
        }
        const gains = this.getKarmaMemoryGains(this.flags.karmaChoices?.focus);
        for (const [stat, amount] of Object.entries(gains)) this[stat] += amount;
    },

    // Обмен ресурсов (Торговец)
    exchangeResources(from, to, amount) {
        if (!Number.isSafeInteger(amount) || amount <= 0 || this.gameOver || this.pendingRebirth) return false;
        const perks = this.getActiveBodyPerks();
        if (!perks.canExchange) return false;
        const rates = {
            "stones_dust": 10,      // 10 камней = 1 пыль
            "stones_essence": 15,   // 15 камней = 1 эссенция
            "stones_pills": 20,    // 20 камней = 1 пилюля
            "dust_essence": 2,     // 2 пыли = 1 эссенция
            "essence_dust": 1,     // 1 эссенция = 1 пыль
        };
        const key = from + "_" + to;
        const rate = rates[key];
        if (!rate) return false;
        const cost = rate * amount;
        const sources = { stones: "stones", dust: "artifactDust", essence: "daoEssence", pills: "pills" };
        const targets = { stones: "stones", dust: "artifactDust", essence: "daoEssence", pills: "pills" };
        if (this[sources[from]] < cost) return false;
        this[sources[from]] -= cost;
        this[targets[to]] += amount;
        updateUI();
        return true;
    },

    beginRebirth(naturalDeath) {
        if (this.flags.abyssDemonChoice === "pending") return null;
        this.stop();
        // Карма начисляется однажды при входе в модалку, а покупки меняют
        // уже зафиксированный баланс. Повторное открытие лишь продолжает её.
        if (this.pendingRebirth) {
            if (this.willTaintSoul()) this.prestige.soulTainted = true;
            this._creditClosingLife();
            saveGame();
            return this.pendingRebirth;
        }
        const karmaEarned = this.calculateKarma(naturalDeath);
        this.rememberMoonLeadership(this.getSectRankIndex());
        this.pendingRebirth = {
            karmaEarned, naturalDeath: !!naturalDeath, bodyId: "peasant",
            peakRealm: this.getLifePeakRealm(), qualifiedLife: this.isCurrentLifeQualified(),
            startingRealm: this._startingRealmThisLife || 0, breakthroughs: this.totalBreakthroughs || 0,
            closingBodyId: this.prestige.lastBody || "peasant", progressionCredited: false
        };
        this.prestige.karma += karmaEarned;
        // Закрытие жизни необратимо. Повторный вход в выбор тела не снимает скверну.
        if (this.willTaintSoul()) this.prestige.soulTainted = true;
        this._creditClosingLife();
        this.prestige.lastLifeResources = {
            stones: this.stones || 0,
            pills: this.pills || 0,
            essence: this.daoEssence || 0,
            dust: this.artifactDust || 0,
            realmIndex: this._maxRealmThisLife || this.realmIndex,
            strength: this.strength,
            spirit: this.spirit,
            luck: this.luck
        };
        for (const milestone of this.milestones) {
            if (!this.prestige.permanentMilestones.includes(milestone)) {
                this.prestige.permanentMilestones.push(milestone);
            }
        }
        saveGame();
        return this.pendingRebirth;
    },

    rebirth(bodyId, naturalDeath) {
        if (this.flags.abyssDemonChoice === "pending") return false;
        // Отказ атомарен: неизвестное/закрытое происхождение не начисляет
        // карму, не завершает жизнь и не увеличивает счётчик перерождений.
        if (!this.isBodyUnlocked(bodyId)) return false;
        // Прямой вызов (без модалки) также поддерживается. При продолжении
        // сохранённой модалки сумма уже начислена и не пересчитывается.
        this.beginRebirth(naturalDeath);
        const inheritedPage = this.prepareBookPage(bodyId);
        const choices = this.getPendingKarmaChoices(bodyId);
        if (!this.pendingRebirth.naturalDeath) this.recordPersonalEvent("death", "Рассеивание культивации.");
        this.prestige.totalRebirths++;
        // Сохранить достижения
        for (const m of this.milestones) {
            if (!this.prestige.permanentMilestones.includes(m)) {
                this.prestige.permanentMilestones.push(m);
            }
        }

        const transfer = this.getRebirthInheritance(bodyId);
        // В тайниках остаются только ресурсы, которые герой не забрал с собой.
        this.prestige.lastLifeResources = {
            stones: this.stones - transfer.stones,
            pills: this.pills - transfer.pills,
            essence: this.daoEssence - transfer.essence,
            dust: this.artifactDust - transfer.dust,
            realmIndex: this._maxRealmThisLife || this.realmIndex,
            strength: this.strength,
            spirit: this.spirit,
            luck: this.luck
        };

        this.prestige.previousLife = { year: this.years, trace: lifeTrace(this.flags) };
        this.prestige.lastBody = bodyId;
        // Мир продолжает жить
        const reincarnationGap = 20 + Math.floor(Math.random() * 80);
        this.prestige.worldAge = this.years + reincarnationGap;
        const springCarry = this.prepareSpringRebirth();

        // Сброс
        this.reset(true, transfer.equipment.worn);
        if (bodyId === "peasant" && this.getSpringLevel(true)) this.flags.springBody = true;
        this.flags.karmaChoices = choices;
        this.recordPersonalEvent("trace", LIFE_TRACES[this.prestige.previousLife.trace]);
        if (springCarry) this.flags.springAbyssCarry = springCarry;
        this.bodyLegacy = transfer.legacy;

        // Применить бонусы тела
        const body = REBIRTH_BODIES.find(b => b.id === bodyId);
        const newPerks = this.getActiveBodyPerks();
        if (body) {
            this.strength += body.bonuses.strength || 0;
            this.spirit += body.bonuses.spirit || 0;
            this.luck += body.bonuses.luck || 0;
            this.stones += body.bonuses.stones || 0;
            this.pills += body.bonuses.pills || 0;

            // Вознесение может переопределить startRealm и minRootTier
            const startRealm = newPerks.startRealm || body.startRealm || 0;
            if (startRealm) this.realmIndex = startRealm;

            const minRoot = newPerks.minRoot || body.minRootTier || null;
            this._minRootTier = minRoot;

            // Бонусные статы от вознесения
            if (newPerks.bonusStats) {
                this.strength += newPerks.bonusStats;
                this.spirit += newPerks.bonusStats;
                this.luck += newPerks.bonusStats;
            }
            if (newPerks.bonusLuck) {
                this.luck += newPerks.bonusLuck;
            }

            // Стартовые техники
            for (const techId of (body.startTechniques || [])) {
                if (this.learnTechnique(techId)) {
                    this.techLevels[techId] = Math.max(this.techLevels[techId], body.startTechLevels?.[techId] || 1);
                }
            }
        }

        // Применить кармические улучшения
        this.applyKarmaUpgrades();
        this._startingRealmThisLife = this.realmIndex;
        this._maxRealmThisLife = this.realmIndex;
        this.applyBookPage(inheritedPage);

        // Отшельник получает обычный свиток даже ниже его ступени.
        // Выбранную по Книге технику герой изучит отдельно при выборе корня.
        if (newPerks.startTechTier) {
            const candidates = TECHNIQUES.filter(t =>
                t.source === "event" && t.tier === newPerks.startTechTier &&
                t.id !== this.startingTechniqueId && !this.hasTechnique(t.id)
            );
            if (candidates.length) {
                const tech = candidates[Math.floor(Math.random() * candidates.length)];
                this.learnTechnique(tech.id);
                addLog(`Наследие прошлой жизни: техника "${tech.name}"!`, "reward", { important: true });
            }
        }

        this.stones += transfer.stones;
        this.pills += transfer.pills;
        this.luck += transfer.luck;
        this.daoScrolls += transfer.scrolls;
        this.artifactDust += transfer.dust;
        this.daoEssence += transfer.essence;
        this.enhanceFailstacks = transfer.will;
        this.artifacts.push(...transfer.equipment.ring);
        this.receiveMoonBatches(transfer.moon);
        this.checkMilestonesById("reborn", "reborn_3", "reborn_5", "reborn_10");

        saveGame();
        return true;
    },

    // === ВОЗНЕСЕНИЕ ТЕЛ ===

    getBodyAscendCost(bodyId) {
        const ascensions = BODY_ASCENSIONS[bodyId];
        if (!ascensions) return Infinity;
        const level = this.getBodyAscensionLevel(bodyId);
        if (level >= ascensions.length) return Infinity;
        let cost = ascensions[level].cost;
        // Скидка Золотого Архата
        const perks = this.getActiveBodyPerks();
        if (perks.bodyAscendDiscount) {
            cost = Math.ceil(cost * (1 - perks.bodyAscendDiscount));
        }
        return cost;
    },

    canAscendBody(bodyId) {
        if (!this.isBodyAscensionAvailable(bodyId)) return false;
        const ascensions = BODY_ASCENSIONS[bodyId];
        const level = this.getBodyAscensionLevel(bodyId);
        if (level >= ascensions.length) return false;
        if (level + 1 > this.getBodyLives(bodyId)) return false;
        return this.prestige.karma >= this.getBodyAscendCost(bodyId);
    },

    ascendBody(bodyId) {
        if (!this.canAscendBody(bodyId)) return false;
        const cost = this.getBodyAscendCost(bodyId);
        this.prestige.karmaSpent = this._getTotalKarmaSpent() + cost;
        this.prestige.karma -= cost;
        if (!this.prestige.bodyAscensions) this.prestige.bodyAscensions = {};
        this.prestige.bodyAscensions[bodyId] = (this.prestige.bodyAscensions[bodyId] || 0) + 1;
        return true;
    },

    // === КАРМИЧЕСКИЕ УЛУЧШЕНИЯ ===

    // Бесплатные уровни Архата относятся к выбранному воплощению.
    getKarmaPracticeLevel(id, bodyId = this.prestige.lastBody) {
        const bought = this.prestige.karmaUpgrades[id] || 0;
        const free = this.getActiveBodyPerks(bodyId).freeUpgradeLevel || 0;
        const limit = id === "enlightenment" ? KARMA_QI_UPGRADE.maxLevel : 4;
        return Math.min(limit, bought + free);
    },

    getKarmaMemoryGains(focus, bodyId = this.prestige.lastBody) {
        const level = this.getKarmaPracticeLevel("memory", bodyId);
        const stats = ["strength", "spirit", "luck"];
        const split = level >= 2 && stats.includes(focus);
        return Object.fromEntries(stats.map(id => [id, level * (!split ? 2 : id === focus ? 4 : 1)]));
    },

    getQiUpgradeMultiplier() {
        const level = this.getKarmaPracticeLevel("enlightenment");
        const rate = KARMA_QI_UPGRADE.rates[level];
        if (!rate || this.realmIndex < 3 || this.flags.karmaChoices?.flow !== "dao") return 1 + rate;
        return this.daoLevel >= this.getRequiredDaoLevel() ? 1 + 2 * rate : 1;
    },

    getPendingKarmaChoices(bodyId = this.pendingRebirth?.bodyId) {
        const choices = this.pendingRebirth?.karmaChoices || {};
        const focus = this.getKarmaPracticeLevel("memory", bodyId) >= 2
            && ["strength", "spirit", "luck"].includes(choices.focus) ? choices.focus : "even";
        const flow = this.getKarmaPracticeLevel("enlightenment", bodyId) && choices.flow === "dao" ? "dao" : "even";
        let school = "";
        if (this.prestige.karmaUpgrades.daoCall) {
            const known = SECTS.filter(s => this.prestige.daoLevels?.[s.id] > 0);
            const preferred = choices.school ?? this.sect?.id;
            school = preferred === "" ? "" : (known.find(s => s.id === preferred) || known[0])?.id || "";
        }
        return {focus, flow, school};
    },

    setKarmaChoice(key, value, bodyId = this.pendingRebirth?.bodyId) {
        if (!this.pendingRebirth) return false;
        if (key === "focus") {
            if (this.getKarmaPracticeLevel("memory", bodyId) < 2 ||
                !["even", "strength", "spirit", "luck"].includes(value)) return false;
        } else if (key === "flow") {
            if (!this.getKarmaPracticeLevel("enlightenment", bodyId) || !["even", "dao"].includes(value)) return false;
        } else if (key === "school") {
            if (!this.prestige.karmaUpgrades.daoCall || (value !== "" &&
                !(SECTS.some(s => s.id === value) && this.prestige.daoLevels?.[value] > 0))) return false;
        } else return false;
        this.pendingRebirth.karmaChoices = {...this.pendingRebirth.karmaChoices, [key]: value};
        saveGame();
        return true;
    },

    getUpgradeCost(upgradeId) {
        const upgrade = KARMA_UPGRADES.find(u => u.id === upgradeId);
        if (!upgrade) return Infinity;
        const level = this.prestige.karmaUpgrades[upgradeId] || 0;
        if (level >= upgrade.maxLevel) return Infinity;
        // Фиксированные цены по уровням (если заданы)
        let cost;
        if (upgrade.costs && upgrade.costs[level] !== undefined) {
            cost = upgrade.costs[level];
        } else {
            cost = Math.ceil(upgrade.cost * (1 + level * 0.5));
        }
        // Скидка эпохи: Новый Порядок -20%
        const eraDiscount = this.getEraKarmaDiscount();
        if (eraDiscount > 0) cost = Math.ceil(cost * (1 - eraDiscount));
        return cost;
    },

    buyKarmaUpgrade(upgradeId) {
        const upgrade = KARMA_UPGRADES.find(u => u.id === upgradeId);
        if (!upgrade) return false;
        if (upgrade.requirement && !upgrade.requirement(this)) return false;
        const level = this.prestige.karmaUpgrades[upgradeId] || 0;
        if (level >= upgrade.maxLevel) return false;
        const cost = this.getUpgradeCost(upgradeId);
        if (this.prestige.karma < cost) return false;
        this.prestige.karmaSpent = this._getTotalKarmaSpent() + cost;
        this.prestige.karma -= cost;
        this.prestige.karmaUpgrades[upgradeId] = level + 1;
        return true;
    },
});
