// ============================================================
// GAME/SECTS.JS — Логика сект: вступление, ранги, задания, бонусы
// Зависит от: game/state.js, data/sects/*
// ============================================================

Object.assign(game, {
    // === ПРОВЕРКА ТРЕБОВАНИЙ ===

    isBetrayedSect(sectId) {
        return !!this.flags.betrayedSect && this.flags.betrayedSectId === sectId;
    },

    canLeaveSect() {
        return !!this.sect && !this.gameOver && !this.pendingRebirth
            && this.flags.abyssDemonChoice !== "pending" && !this.flags.betrayedSect
            && this.hasSectAlternative();
    },

    hasSectAlternative() {
        return SECTS.some(s => s.id !== this.sect?.id && this.meetsSectRequirements(s.id));
    },

    canJoinSect(sectId) {
        if (this.gameOver || this.pendingRebirth || this.sect) return false;
        return this.meetsSectRequirements(sectId);
    },

    // Условия школы можно проверить и во время членства в другой секте.
    meetsSectRequirements(sectId) {
        const sect = SECTS.find(s => s.id === sectId);
        if (!sect || this.isBetrayedSect(sectId)) return false;

        const req = sect.requirement;
        // Гений Секты: доступ к сектам с реалма 0
        const perks = this.getActiveBodyPerks();
        const bypassRealm = perks.sectFromRealm0 || false;
        if (req.realm && !bypassRealm && this.realmIndex < req.realm) return false;
        if (req.milestone && !this.milestones.includes(req.milestone)) return false;
        if (req.rebirths && this.prestige.totalRebirths < req.rebirths) return false;
        return true;
    },

    knowsSect(sectId) {
        const history = this.prestige.permanentMilestones;
        return this.sect?.id === sectId || this.meetsSectRequirements(sectId)
            || history.includes("visited_sect_" + sectId) || history.includes("mastered_sect_" + sectId)
            || (this.prestige.daoLevels?.[sectId] || 0) > 0;
    },

    // === ВСТУПЛЕНИЕ ===

    joinSect(sectId) {
        if (!this.canJoinSect(sectId)) return false;
        const sect = SECTS.find(s => s.id === sectId);
        if (!sect) return false;

        // Гений Секты (вознесение): стартовый ранг
        const bodyPerks = this.getActiveBodyPerks();
        const ranks = getSectRanks(sectId);
        const recommended = this.bodyLegacy?.recommendation === true;
        const startRank = Math.min(Math.max(bodyPerks.startRank || 0, recommended ? 1 : 0), ranks.length - 1);

        this.sect = {
            id: sectId,
            rank: startRank,
            contribution: 0
        };
        if (recommended) {
            this.sect.recommended = true;
            delete this.bodyLegacy.recommendation;
        }
        // Выучить технику секты (начальная)
        const techData = SECT_TECHNIQUES[sect.technique];
        if (techData && !this.hasTechnique(techData.id)) {
            // Добавляем технику в глобальный массив если её нет
            if (!TECHNIQUES.find(t => t.id === techData.id)) {
                TECHNIQUES.push(techData);
            }
            this.learnTechnique(techData.id);
            addLog(`Изучена техника секты: ${techData.name}!`, "reward", { important: true });
        }
        // Стартовый ранг тела действует и при раннем вступлении с реалма 0.
        this._syncSectRank(false);

        this.flags.joinedSect = true;
        this.syncEarnedDepths();
        this.resumeSectCrisis();
        // Перманентный трекинг посещённых сект (для достижений)
        const visitedKey = "visited_sect_" + sectId;
        if (!this.prestige.permanentMilestones.includes(visitedKey)) {
            this.prestige.permanentMilestones.push(visitedKey);
        }
        if (this.getCurrentEra().id === "desolation") {
            addLog(sect.desolation, "event", { important: true });
        }
        this.logPersonal("sect", `Вас приняли в школу «${sect.name}».`, "breakthrough");
        // Кулдаун заданий: 5 лет если недавно покидали секту
        const leftYear = this.flags.leftSectYear;
        const rejoinCooldown = 5;
        const yearsSinceLeft = this.years - leftYear;
        if (Number.isFinite(leftYear) && yearsSinceLeft < rejoinCooldown) {
            const wait = rejoinCooldown - yearsSinceLeft;
            this.sectMissions = [];
            this.sectMissionTimer = wait;
            addLog(`В новой школе у вас испытательный срок. Первые поручения доверят через ${wait} ${_plural(wait, "год", "года", "лет")}.`, "system", { important: true });
        } else {
            this.generateSectMissions();
            this.sectMissionTimer = this.getSectMissionCooldown();
        }
        this.checkMilestones();
        if (typeof this._getDiscipleState === "function") this._getDiscipleState().sectId = this.sect.id;
        if (typeof this.getDiscipleCandidates === "function") this.getDiscipleCandidates();
        this.syncExpeditionPractice();
        if (this.flags.betrayedSect) saveGame();
        updateUI();
        return true;
    },

    getSectTechniques() {
        const sect = SECTS.find(s => s.id === this.sect?.id);
        return sect ? [SECT_TECHNIQUES[sect.technique], SECT_TECHNIQUES[sect.advancedTechnique]].filter(Boolean) : [];
    },

    getMaxAgeAfterLeavingSect() {
        const excludeIds = this.getSectTechniques().map(t => t.id);
        const lifespan = this.getTechBonus("lifespan", { excludeIds });
        const after = Object.create(this);
        after.sect = null;
        return after.maxAge(lifespan + this.getArtifactBonus("lifespan") * 0.01);
    },

    leaveSect() {
        if (!this.canLeaveSect()) return false;
        this.rememberMoonLeadership(this.getSectRankIndex());
        this.syncEarnedDepths();
        this.endSectCrisisOnBetrayal();
        if (typeof this._clearDiscipleRoster === "function") this._clearDiscipleRoster();
        const sect = SECTS.find(s => s.id === this.sect.id);
        // Сохранить уровень Дао перед уходом
        if (sect && this.daoLevel > 0) {
            if (!this.prestige.daoLevels) this.prestige.daoLevels = {};
            this.prestige.daoLevels[sect.id] = Math.max(this.prestige.daoLevels[sect.id] || 0, this.daoLevel);
        }
        const daoLabel = sect ? (sect.daoDisplayName || "Дао") : "Дао";
        this.logPersonal("sect", `Вы предали школу «${sect.name}». Следующая школа станет последней в этой жизни. ${daoLabel} · ур. ${this.daoLevel} → 0. Рекорд сохранён.`, "system");
        // Секта и общий каталог ссылаются на один объект. Убираем улучшения
        // этой жизни, чтобы они не попали в следующий старт.
        for (const tech of this.getSectTechniques()) {
            const id = tech.id;
            if (this.unequipTechnique(id)) addLog(`При уходе из школы утрачена техника «${tech.name}».`, "system", { important: true });
            if (this.hasTechnique(id)) this.finishTechniqueMemory(id);
            this.techniques = this.techniques.filter(t => t !== id);
            delete this.techLevels[id];
            delete this.techXP[id];
            if (this.flags.ascendedTechniques) delete this.flags.ascendedTechniques[id];
            if (this._pendingInsightXP) delete this._pendingInsightXP[id];
            tech.tier = TECHNIQUES_ORIGINAL_TIERS[id];
            tech.name = TECHNIQUES_ORIGINAL_NAMES[id];
            tech.description = TECHNIQUES_ORIGINAL_DESCRIPTIONS[id];
            const index = TECHNIQUES.findIndex(t => t.id === id);
            if (index >= 0) TECHNIQUES.splice(index, 1);
        }
        delete this.flags.hiddenRecovery;
        this.flags.betrayedSect = true;
        this.flags.betrayedSectId = this.sect.id;
        this.sect = null;
        delete this.flags.moonReserve;
        delete this.flags.moonSealed;
        delete this.flags.moonSalvaged;
        delete this.flags.moonRuins;
        delete this.flags.moonAbyss;
        delete this.flags.moonAscended;
        delete this.flags.moonTempered;
        delete this.flags.moonSoul;
        this.sectMissions = [];
        this.sectMissionTimer = 0;
        this.daoProgress = 0;
        this.daoLevel = 0;
        this.jadeMeditationTicks = 0;
        delete this.flags.jadeSeal;
        delete this.flags.mirrorJadeTicks;
        delete this.flags.flameHunts;
        delete this.flags.flameVictory;
        this.flags.leftSectYear = this.years;
        this.syncExpeditionPractice();
        saveGame();
        updateUI();
        return true;
    },

    // === ПОЖЕРТВОВАНИЕ ПИЛЮЛЬ ===

    getSectPillDonationRemaining(index) {
        const mission = this.sectMissions?.[index];
        if (!this.sect || mission?.templateId !== "donate_pills_sect"
            || !mission.reward || mission.cooldown > 0 || !mission.check?.pillsDonated) return null;
        const donated = (this.flags.pillsDonated || 0) - (mission.pillsDonatedAtStart || 0);
        return Math.max(0, mission.check.pillsDonated - donated);
    },

    donatePillsForMission(index) {
        const remaining = this.getSectPillDonationRemaining(index);
        if (remaining === null || this.gameOver || this.pendingRebirth
            || (typeof this.isDiscipleSlotBlocked === "function" && this.isDiscipleSlotBlocked(index))) return false;
        // Старый сейв мог сохранить уже готовое поручение до его автозачёта.
        if (remaining === 0) {
            if (!this.completeSectMission(index)) return false;
            updateUI();
            if (typeof renderSects === "function") renderSects();
            return true;
        }
        // При нехватке не списываем часть: один клик всегда закрывает поручение.
        if (this.pills < remaining) return false;
        return this.donatePills(remaining);
    },

    // Суммы в меню и сами списания используют одну ставку текущего ранга.
    getSectDonationTerms(resource) {
        if (!this.sect) return null;
        const rank = this.getSectRankIndex();
        const rates = {
            pills:   { field: "pills",        initial: 1,   rate: [5, 8, 12, 16, 20][rank] },
            stones:  { field: "stones",       initial: 100, rate: [1, 2, 3, 4, 5][rank] },
            essence: { field: "daoEssence",   initial: 10,  rate: [2, 3, 5, 7, 10][rank], chance: 0.25 },
            dust:    { field: "artifactDust", initial: 10,  rate: [1, 2, 3, 5, 7][rank], chance: 0.10 }
        };
        if (!Object.hasOwn(rates, resource)) return null;
        const terms = rates[resource];
        const maxed = this.sect.contribution >= getSectRanks(this.sect.id).at(-1).contribution;
        if (maxed && resource === "stones") return null;
        const unit = resource === "stones" ? 10 : 1;
        return { ...terms, unit, rank, maxed, available: this[terms.field], mult: this.getActiveBodyPerks().contributionMult || 1 };
    },

    getSectDonationPreview(resource, amount) {
        const terms = this.getSectDonationTerms(resource);
        if (!terms || !Number.isSafeInteger(amount) || amount <= 0) return null;
        const { field, unit, rate, rank, chance, available, mult, maxed } = terms;
        const contribution = Math.floor(amount * rate * mult / unit);
        if (!Number.isSafeInteger(contribution) || contribution <= 0) return null;
        const pills = resource === "pills";
        const stones = pills ? amount * [0, 0, 2, 4, 5][rank] : 0;
        const essence = pills && rank === 4 ? amount : 0;
        const rolls = chance ? Math.floor(amount / 10) : 0;
        const result = {
            field, available, contribution, stones, essence, rolls, chance, maxed,
            canGive: !this.gameOver && !this.pendingRebirth && available >= amount,
            mission: null
        };
        // При полном вкладе остатки меньше десятка не дают даже шанса на свиток.
        if (maxed && chance && amount % 10 !== 0) result.canGive = false;
        if (pills && this.sectMissions.some(m => m?.templateId === "donate_pills_sect")) {
            // Сдача может повысить ранг до выдачи награды. Учитываем её в копии
            // без проведения поручения, расхода ресурсов и случайных бросков.
            const after = Object.create(this);
            after.sect = { ...this.sect, contribution: this.sect.contribution + contribution };
            after.flags = { ...this.flags, pillsDonated: (this.flags.pillsDonated || 0) + amount };
            for (const [i, mission] of this.sectMissions.entries()) {
                if (mission?.templateId !== "donate_pills_sect" || !after.canCompleteSectMission(i)) continue;
                const reward = after.getSectMissionReward(mission);
                result.mission = { ...reward, contribution: after.getSectMissionContribution(reward.contribution || 0) };
                break; // Шаблоны активных заданий не повторяются.
            }
        }
        if (maxed && pills && !stones && !result.mission) result.canGive = false;
        return result;
    },

    getSectDonationToRank(resource) {
        const terms = this.getSectDonationTerms(resource);
        const next = this.getNextSectRank();
        if (!terms || !next || this.realmIndex < next.realmReq || this.sect.contribution >= next.contribution) return 0;
        const missing = next.contribution - this.sect.contribution;
        // Верхняя граница — сдача без поручения. С наградой за пилюли может
        // хватить меньшего количества. Ищем первую достаточную целую партию.
        let low = 1, high = Math.ceil(missing / (terms.rate * terms.mult)) * terms.unit;
        while (low < high) {
            const middle = Math.floor((low + high) / 2);
            const quote = this.getSectDonationPreview(resource, middle);
            if (quote && quote.contribution + (quote.mission?.contribution || 0) >= missing) high = middle;
            else low = middle + 1;
        }
        return low;
    },

    donatePills(amount) { return this._donateToSect("pills", amount); },
    donateStones(amount) { return this._donateToSect("stones", amount); },
    donateEssence(amount) { return this._donateToSect("essence", amount); },
    donateDust(amount) { return this._donateToSect("dust", amount); },

    _donateToSect(resource, amount) {
        const quote = this.getSectDonationPreview(resource, amount);
        if (!quote?.canGive) return false;
        const oldRank = this.getSectRankIndex();
        this[quote.field] -= amount;
        this.sect.contribution += quote.contribution;
        if (resource === "pills") this.flags.pillsDonated = (this.flags.pillsDonated || 0) + amount;
        this.stones += quote.stones;
        this.daoEssence += quote.essence;

        const parts = [`Вклад +${quote.contribution}`];
        if (quote.stones) parts.push(`+${quote.stones} ${_plural(quote.stones, "камень", "камня", "камней")}`);
        if (quote.essence) parts.push(`+${quote.essence} эссенции`);
        let gained = 0;
        for (let i = 0; i < quote.rolls; i++) {
            if (Math.random() < quote.chance) gained++;
        }
        if (gained) parts.push(`Свитки Воли Дао ×${this.addDaoScroll(gained)}`);
        const names = { pills: _plural(amount, "пилюля", "пилюли", "пилюль"), stones: _plural(amount, "камень", "камня", "камней"), essence: "эссенции", dust: "пыли" };
        addLog(`Пожертвовано ${amount} ${names[resource]} секте. ${parts.join(", ")}.`, "reward", { important: gained > 0 });

        this._syncSectRank();
        const completed = resource === "pills" && this._completePillDonationMissions();
        this.checkMilestones();
        updateUI();
        if (completed || this.getSectRankIndex() > oldRank) {
            if (typeof renderSects === "function") renderSects();
        } else if (typeof updateSectRankBar === "function") updateSectRankBar();
        return true;
    },

    // === РАНГИ (динамические пороги по difficulty) ===

    _ensureSectAdvancedTechnique(rankIdx) {
        const ranks = getSectRanks(this.sect.id);
        if (!ranks.slice(0, rankIdx + 1).some(rank => rank.unlockTechnique)) return false;
        const sect = SECTS.find(s => s.id === this.sect.id);
        const tech = sect && SECT_TECHNIQUES[sect.advancedTechnique];
        if (!tech || this.hasTechnique(tech.id)) return false;
        if (!TECHNIQUES.find(t => t.id === tech.id)) TECHNIQUES.push(tech);
        this.learnTechnique(tech.id);
        this.recordMirrorLesson(sect.id);
        addLog(`Изучена продвинутая техника секты: ${tech.name}!`, "reward", { important: true });
        return true;
    },

    rememberMoonLeadership(rank) {
        if (this.sect?.id === "moon_lake" && getSectRanks(this.sect.id)[rank]?.id === "hall") {
            this.prestige.moonArmorPriority = true;
        }
    },

    getSectFormationRank() {
        return this.prestige.karmaUpgrades.formationRank >= 1 ? 2 : 3;
    },

    _ensureSectFormations(rankIdx) {
        const sect = SECTS.find(s => s.id === this.sect.id);
        const unlocked = this.prestige.unlockedFormations ??= [];
        let changed = false;
        for (const [index, id] of sect.formations.entries()) {
            if (index > 0 && rankIdx < this.getSectFormationRank()) break;
            if (unlocked.includes(id)) continue;
            unlocked.push(id);
            const formation = CULT_FORMATIONS.find(f => f.id === id);
            addLog(`Получен чертёж формации «${formation.name}».`, "reward", { important: true });
            changed = true;
        }
        return changed;
    },

    _syncSectRank(announce = true) {
        if (!this.sect) return false;
        const ranks = getSectRanks(this.sect.id);
        const rankIdx = this.getSectRankIndex();
        const oldRankIdx = this.sect.rank || 0;
        let changed = rankIdx !== oldRankIdx;
        this.sect.rank = rankIdx;
        this.rememberMoonLeadership(rankIdx);
        if (announce && rankIdx > oldRankIdx) {
            addLog(`Повышение! Новый ранг: ${ranks[rankIdx].name}`, "breakthrough");
        }
        // Ранг может открыться после прорыва реалма или перескочить Ядрового ученика.
        if (this._ensureSectAdvancedTechnique(rankIdx)) changed = true;
        if (this._ensureSectFormations(rankIdx)) changed = true;
        return changed;
    },

    getCurrentSectRank() {
        if (!this.sect) return null;
        const ranks = getSectRanks(this.sect.id);
        const startRank = Math.min(Math.max(this.getActiveBodyPerks().startRank || 0, this.sect.recommended ? 1 : 0), ranks.length - 1);
        let rank = ranks[startRank];
        // Только подаренный ранг обходит требования; дальнейшие повышения — по обычным порогам.
        for (const r of ranks.slice(startRank + 1)) {
            if (this.sect.contribution >= r.contribution && this.realmIndex >= r.realmReq) rank = r;
        }
        return rank;
    },

    getSectRankIndex() {
        if (!this.sect) return 0;
        const ranks = getSectRanks(this.sect.id);
        const rank = this.getCurrentSectRank();
        if (!rank) return 0;
        return ranks.findIndex(r => r.id === rank.id);
    },

    getNextSectRank() {
        if (!this.sect) return null;
        const idx = this.getSectRankIndex();
        const ranks = getSectRanks(this.sect.id);
        if (idx >= ranks.length - 1) return null;
        return ranks[idx + 1];
    },

    // Ранг улучшает вклад, но не увеличивает частоту кликов по заданиям.
    getSectMissionCooldown() {
        let cd = 20;
        // Гений Секты (вознесение): снижение кулдауна миссий
        const perks = this.getActiveBodyPerks();
        if (perks.missionCdReduction) {
            cd = Math.max(1, Math.floor(cd * (1 - perks.missionCdReduction)));
        }
        return Math.max(12, cd);
    },

    // === БОНУСЫ СЕКТЫ (через Дао) ===

    // Интерполяция бонуса Дао между уровнем 0 и 5
    getDaoBonus(sectId, effectKey) {
        const sect = SECTS.find(s => s.id === sectId);
        if (!sect || !sect.dao || !sect.dao[effectKey]) return 0;
        const { min, max } = sect.dao[effectKey];
        const daoLevel = Math.min(5, this.daoLevel || 0);
        return min + (max - min) * (daoLevel / 5);
    },

    // Опыт от указанного уровня Дао до следующего, в том числе для прогноза наград.
    daoNeeded(atLevel = this.daoLevel) {
        const base = 80 + atLevel * 20;
        const cost = atLevel <= 8 ? base : Math.round(base * (1 + (atLevel - 8) * 0.25) / 50) * 50;
        // Уровень до повышения. С 4 → 5 по 27 → 28 множитель применяется после округления.
        return atLevel >= 4 && atLevel <= 27 ? Math.round(cost * 3.5) : cost;
    },

    getDaoLevelCap() {
        return this.getRequiredDaoLevel() + 4;
    },

    // Доступный прогресс до потолка, включая неполную полоску последнего уровня.
    getDaoProgressRoom() {
        if (!this.sect || this.realmIndex < 3) return 0;
        const cap = Math.max(this.daoLevel, this.getDaoLevelCap());
        let room = this.daoNeeded(cap) - 1 - this.daoProgress;
        for (let level = this.daoLevel; level < cap; level++) room += this.daoNeeded(level);
        return Math.max(0, room);
    },

    // Возвращаем именно зачисленное за действие, включая переходы через уровень.
    addDaoProgress(amount) {
        if (!Number.isFinite(amount) || amount <= 0 || this.gameOver || this.pendingRebirth) return 0;
        const gained = Math.min(amount, this.getDaoProgressRoom());
        if (gained > 0) {
            this.daoProgress += gained;
            this._checkDaoLevelUp();
        }
        return gained;
    },

    formatDaoGain(gained) {
        if (!(gained > 0)) return "Дао: достигнут предел текущей ступени";
        const amount = gained >= 1 ? Math.floor(gained)
            : gained < 0.01 ? "<0,01" : gained.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
        return `+${amount} постижение Дао`;
    },

    // Автоповышение Дао при заполнении бара
    _checkDaoLevelUp({preview = false} = {}) {
        if (!this.sect || this.realmIndex < 3) return;
        // Кэп: не более +4 выше требования текущей ступени
        const daoCap = this.getDaoLevelCap();
        if (this.daoLevel >= daoCap) {
            this.daoProgress = Math.min(this.daoProgress, this.daoNeeded() - 1);
            return;
        }
        while (this.daoProgress >= this.daoNeeded() && this.daoLevel < daoCap) {
            this.daoProgress -= this.daoNeeded();
            this.daoLevel++;
            // Прогноз на копии состояния меняет только уровень и остаток.
            if (preview) continue;
            if (!this.prestige.daoLevels) this.prestige.daoLevels = {};
            const sectId = this.sect.id;
            this.prestige.daoLevels[sectId] = Math.max(this.prestige.daoLevels[sectId] || 0, this.daoLevel);
            if (this.daoLevel === 3) this.checkMilestonesById("dao_3");
            if (this.daoLevel === 5) this.checkMilestonesById("dao_level_5");
            const sect = SECTS.find(s => s.id === sectId);
            const daoPath = sect ? sect.daoPath : null;
            const rankNames = daoPath && DAO_RANK_NAMES[daoPath] ? DAO_RANK_NAMES[daoPath] : null;
            const rankName = rankNames?.[this.daoLevel - 1];
            const levelDescs = daoPath && typeof DAO_LEVEL_DESCRIPTIONS !== "undefined" && DAO_LEVEL_DESCRIPTIONS[daoPath] ? DAO_LEVEL_DESCRIPTIONS[daoPath] : null;
            const levelDesc = levelDescs?.[this.daoLevel - 1];
            const pathName = sect ? sect.daoDisplayName : "Дао";
            addLog(`${pathName} · уровень ${this.daoLevel}${rankName ? " · " + rankName : ""}`, "breakthrough");
            if (levelDesc) addLog(levelDesc, "cultivation");
            // Предупреждение о давлении Дао
            if ([9, 17, 25].includes(this.daoLevel)) {
                const threshold = Math.round(this.getDemonThreshold() * 100);
                addLog(`Давление Дао растёт. При провале возможна встреча с внутренним демоном, если шанс прорыва без пилюли, подготовки Нефрита и бонуса за победу над демоном ниже ${threshold}%.`, "danger");
            }
            // События Давления Дао (лорные)
            if (typeof DAO_PRESSURE_EVENTS !== "undefined" && daoPath && DAO_PRESSURE_EVENTS[daoPath]) {
                const pressureText = getDaoPressureText(this, daoPath, this.daoLevel);
                if (pressureText) addLog(pressureText, "event", { important: true });
            }
        }
    },

    getMasteredSectTechniques() {
        // Зеркало занимает одно место независимо от выбранного отражения.
        return this.getSectTechniques().filter(t => this.isTechEquipped(t.id) && this.isMasteredTechnique(t));
    },

    getGeniusMasteryBonus() {
        if (!this.sect || this.prestige.lastBody !== "sect_genius") return 0;
        const perTechnique = this.getActiveBodyPerks().masteryBonus;
        if (!perTechnique) return 0;
        return perTechnique * Math.min(2, this.getMasteredSectTechniques().length);
    },

    getSectBonus(effectKey) {
        const path = this.getSectPathBonus(effectKey);
        return effectKey === "breakthroughBonus" ? path + this.getGeniusMasteryBonus() : path;
    },

    getSectPathBonus(effectKey) {
        if (!this.sect) return 0;
        const daoValue = this.getDaoBonus(this.sect.id, effectKey);
        return this.sect.id === "hidden_hermit" ? daoValue + this.getHiddenSectBonus(effectKey) : daoValue;
    },

    // === ЗАДАНИЯ ===

    // Получить доступные шаблоны (с учётом ранга)
    _getAvailableMissionTemplates() {
        if (!this.sect) return [];
        const sect = SECTS.find(s => s.id === this.sect.id);
        if (!sect) return [];
        const rankIdx = this.getSectRankIndex();
        const pool = sect.missions || ["gather_stones", "slay_beast", "meditate_count"];
        return pool.filter(tid => {
            const tpl = SECT_MISSION_TEMPLATES[tid];
            if (!tpl) return false;
            if (tpl.minRank && rankIdx < tpl.minRank) return false;
            return true;
        });
    },

    // Показывает и выдаёт одну и ту же награду, включая задания из старого ранга.
    getSectMissionReward(mission) {
        const reward = mission?.reward;
        if (!reward || !this.sect || !(reward.contribution > 0) || this.getNextSectRank() !== null) return reward || null;
        const contribution = reward.contribution;
        const converted = {
            ...reward,
            stones: (reward.stones || 0) + Math.floor(contribution * 0.5 * (1 + this.realmIndex * 0.1))
        };
        delete converted.contribution;
        if (contribution >= 25) {
            const pillBonus = Math.floor(this.realmIndex * 0.25);
            if (pillBonus > 0) converted.pills = (reward.pills || 0) + pillBonus;
        }
        return converted;
    },

    // Сгенерировать одно задание, избегая шаблонов уже активных слотов
    _generateOneMission(excludeTemplates) {
        const sect = SECTS.find(s => s.id === this.sect.id);
        if (!sect) return null;
        const diff = SECT_DIFFICULTY[sect.difficulty] || SECT_DIFFICULTY.medium;
        const available = this._getAvailableMissionTemplates().filter(tid => !excludeTemplates.includes(tid));
        if (available.length === 0) return null;

        const templateId = available[Math.floor(Math.random() * available.length)];
        const template = SECT_MISSION_TEMPLATES[templateId];
        if (!template) return null;

        const mission = template.generate(this, diff);

        return {
            templateId: template.id,
            text: SECT_COUNCIL_STORIES[sect.id]?.[templateId]?.text || mission.text || template.text,
            type: template.type,
            description: mission.description,
            cost: mission.cost || null,
            check: mission.check || null,
            reward: this.getSectMissionReward(mission),
            cooldown: 0,
            meditationYearsAtStart: this.meditationYears,
            breakthroughsAtStart: this.totalBreakthroughs,
            ...(mission.check?.combatExpeditions ? { combatExpeditionsAtStart: this.flags.combatExpeditionsCompleted || 0 } : {}),
            pillsDonatedAtStart: this.flags.pillsDonated || 0
        };
    },

    generateSectMissions() {
        if (!this.sect) return;
        const available = this._getAvailableMissionTemplates();
        const count = Math.min(3, available.length);
        this.sectMissions = [];
        const used = [];

        for (let i = 0; i < count; i++) {
            const m = this._generateOneMission(used);
            if (m) {
                used.push(m.templateId);
                this.sectMissions.push(m);
            }
        }
        addLog(`Новые задания секты (${this.sectMissions.length})`, "event");
    },

    canCompleteSectMission(index) {
        if (this.gameOver || this.pendingRebirth) return false;
        const m = this.sectMissions[index];
        if (!m || !m.reward || m.cooldown > 0) return false;
        if (typeof this.isDiscipleSlotBlocked === "function" && this.isDiscipleSlotBlocked(index)) return false;

        if (m.cost) {
            if (m.cost.stones && this.stones < m.cost.stones) return false;
            if (m.cost.pills && this.pills < m.cost.pills) return false;
            if (m.cost.dust && this.artifactDust < m.cost.dust) return false;
            if (m.cost.essence && this.daoEssence < m.cost.essence) return false;
        }
        if (m.check) {
            if (m.check.combatPower && this.getCombatPower() < m.check.combatPower) return false;
            if (m.check.meditationYears) {
                const done = this.meditationYears - (m.meditationYearsAtStart || 0);
                if (done < m.check.meditationYears) return false;
            }
            if (m.check.strength && this.strength + this.getArtifactBonus("strength") < m.check.strength) return false;
            if (m.check.spirit && this.spirit + this.getArtifactBonus("spirit") < m.check.spirit) return false;
            if (m.check.breakthroughs) {
                const done = this.totalBreakthroughs - (m.breakthroughsAtStart || 0);
                if (done < m.check.breakthroughs) return false;
            }
            if (m.check.combatExpeditions) {
                const done = (this.flags.combatExpeditionsCompleted || 0) - (m.combatExpeditionsAtStart || 0);
                if (done < m.check.combatExpeditions) return false;
            }
            if (m.check.luck && this.luck + this.getArtifactBonus("luck") + this.getFormationBonus("luck") < m.check.luck) return false;
            if (m.check.pillsDonated) {
                const donated = (this.flags.pillsDonated || 0) - (m.pillsDonatedAtStart || 0);
                if (donated < m.check.pillsDonated) return false;
            }
        }
        return true;
    },

    // Только это поручение подтверждает уже совершённое пожертвование.
    // Обычные готовые задания остаются на ручном выполнении.
    _completePillDonationMissions() {
        if (!this.sect || this.gameOver || this.pendingRebirth) return 0;
        let completed = 0;
        for (let i = 0; i < this.sectMissions.length; i++) {
            const mission = this.sectMissions[i];
            if (mission?.templateId === "donate_pills_sect" && mission.check?.pillsDonated > 0
                && this.completeSectMission(i)) completed++;
        }
        return completed;
    },

    getSectMissionContribution(baseContribution) {
        const rank = this.getCurrentSectRank();
        const rankMult = rank ? rank.bonusMult : 1;
        const bodyMult = this.getActiveBodyPerks().contributionMult || 1;
        return Math.floor(baseContribution * rankMult * bodyMult);
    },

    getSectMissionArtifactReward(mission) {
        if (!mission || !mission.reward || !mission.reward.artifact) return null;
        // Флаг сохраняется при загрузке/смене секты и сбрасывается при перерождении.
        const flag = "sectMissionArtifact_" + (mission.templateId || "legacy");
        const firstReward = !this.flags[flag];
        let tier = mission.reward.artifact;
        if (!firstReward) {
            const tiers = ["common", "uncommon", "rare", "epic", "legendary", "divine"];
            const maxIdx = tiers.indexOf(SECT_MISSION_REPEAT_ARTIFACT_MAX_TIER);
            if (tiers.indexOf(tier) > maxIdx) tier = tiers[maxIdx];
        }
        return { tier, chance: firstReward ? 1 : SECT_MISSION_REPEAT_ARTIFACT_CHANCE, firstReward, flag };
    },

    completeSectMission(index, source = "manual") {
        if (source === "disciple" && !this.canAutoCompleteDiscipleMission(index)) return false;
        if (!this.canCompleteSectMission(index)) return false;
        const m = this.sectMissions[index];
        const reward = this.getSectMissionReward(m);
        if (typeof this._markDiscipleSlotPaid === "function") this._markDiscipleSlotPaid(index);

        // Оплата
        if (m.cost) {
            if (m.cost.stones) this.stones -= m.cost.stones;
            if (m.cost.pills) this.pills -= m.cost.pills;
            if (m.cost.dust) this.artifactDust -= m.cost.dust;
            if (m.cost.essence) this.daoEssence -= m.cost.essence;
        }

        // Вклад масштабируется с рангом и телом; предметные награды не умножаются.
        const rewardParts = [];
        if (reward.contribution) {
            const contrib = this.getSectMissionContribution(reward.contribution);
            this.sect.contribution += contrib;
            rewardParts.push(`+${contrib} вклада`);
        }
        if (reward.stones) {
            this.stones += reward.stones;
            rewardParts.push(formatCountedReward(reward.stones, "stones"));
        }
        if (reward.pills) {
            this.pills += reward.pills;
            rewardParts.push(formatCountedReward(reward.pills, "pills"));
        }
        let important = false;
        if (reward.daoScroll) {
            const added = this.addDaoScroll(reward.daoScroll);
            important = added > 0;
            if (added > 0) rewardParts.push(formatCountedReward(added, "scrolls") + " Воли Дао");
        }
        const artifactReward = this.getSectMissionArtifactReward(m);
        if (artifactReward && (artifactReward.firstReward || Math.random() < artifactReward.chance)) {
            const art = this.generateArtifact(artifactReward.tier);
            if (art && this.addArtifact(art)) {
                this.flags[artifactReward.flag] = true;
                important ||= artifactReward.firstReward;
                rewardParts.push(`артефакт: ${art.name}`);
            }
        }
        // Старые сохранения содержат в m.text просьбу. Исход определяем по заданию и его реальной проверке.
        const outcome = m.check?.combatExpeditions
            ? "Вы вернулись с победой и вырезали вторую зарубку. Старший дозора нанизал дощечку на шнур рядом с остальными."
            : SECT_COUNCIL_STORIES[this.sect?.id]?.[m.templateId]?.outcome
                || SECT_MISSION_TEMPLATES[m.templateId]?.outcome || "Поручение выполнено.";
        addLog(rewardParts.length ? `${outcome} ${rewardParts.join(", ")}.` : outcome, "reward", { important });
        if (reward.contribution && this.getSectRankIndex() > this.sect.rank) this._syncSectRank();

        // Дао прогресс от задания секты (+3-8%)
        if (this.realmIndex >= 3) {
            const daoSpeedBonus = this.getDaoSpeedMultiplier();
            const daoGain = this.daoNeeded() * (0.02 + Math.random() * 0.03) * daoSpeedBonus;
            this.addDaoProgress(daoGain);
        }

        // Счётчик для достижений
        this.flags.sectMissionsCompleted = (this.flags.sectMissionsCompleted || 0) + 1;
        // Поставить слот на кулдаун (не удалять — раздельный КД)
        this.sectMissions[index] = { cooldown: this.getSectMissionCooldown() };
        this.checkMilestones();
        // UI обновляет вызывающее действие: ручное выполнение или пожертвование.
        return true;
    },

    // Вызывается из passYear() — раздельный кулдаун для каждого слота
    tickSectMission() {
        if (!this.sect) return;
        if (this._syncSectRank()) updateUI();

        // Кулдаун после вступления — тикаем таймер и генерируем миссии когда он истечёт
        if ((!this.sectMissions || this.sectMissions.length === 0) && this.sectMissionTimer > 0) {
            this.sectMissionTimer--;
            if (this.sectMissionTimer <= 0) {
                this.generateSectMissions();
                this.sectMissionTimer = this.getSectMissionCooldown();
                addLog("Испытательный срок окончен. Задания секты доступны!", "event", { important: true });
                updateUI();
            }
            return;
        }
        if (!this.sectMissions || this.sectMissions.length === 0) return;

        let newMissions = [];
        for (let i = 0; i < this.sectMissions.length; i++) {
            const m = this.sectMissions[i] || { cooldown: 0 };
            if (m.cooldown > 0 || !m.reward) {
                m.cooldown = Math.max(0, (m.cooldown || 0) - 1);
                this.sectMissions[i] = m;
                if (m.cooldown <= 0) {
                    const exclude = this.sectMissions
                        .filter((s, j) => j !== i && s?.templateId)
                        .map(s => s.templateId);
                    const newMission = this._generateOneMission(exclude);
                    if (newMission) {
                        this.sectMissions[i] = newMission;
                        newMissions.push(newMission);
                    } else {
                        // Пока все доступные шаблоны заняты, слот ждёт, а не становится пустым заданием.
                        this.sectMissions[i] = { cooldown: 1 };
                    }
                }
            }
        }
        // Старое сохранение могло оставить оплаченный квест на ручном получении.
        // Проверяем после кулдаунов: новый квест отсчитывает только новые сдачи,
        // а только что завершённый получает полный кулдаун без лишнего вычета.
        const completedDonationMissions = this._completePillDonationMissions();
        if (newMissions.length > 0) {
            addLog(`Новые задания секты (${newMissions.length})`, "event");
        }
        if (newMissions.length > 0 || completedDonationMissions > 0) {
            updateUI();
        }
    },
});
