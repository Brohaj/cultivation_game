// ============================================================
// GAME/FORMULAS.JS — Расчёты и формулы
// Зависит от: game/state.js
// ============================================================

// Универсальный софт-кап: линейный рост до threshold, затем pow-scaling
function softcap(x, threshold, power = 0.5) {
    if (x <= threshold) return x;
    return threshold + Math.pow(x - threshold, power);
}

// Бонус ци от событий: % от qiNeeded с софт-капом для поздних реалмов
// На realm 0-5: без ограничений. На realm 6+: потолок = max(10 минут медитации, 10% исходной награды).
function eventQiBonus(game, pct) {
    const raw = Math.floor(game.qiNeeded() * pct);
    // На вершине пути qiNeeded=Infinity означает отсутствие следующей ступени,
    // но награда должна оставаться сериализуемым конечным числом.
    const qps = typeof game.getMeditationQiPerSec === "function" ? game.getMeditationQiPerSec(false) : game.qiPerSec();
    if (!Number.isFinite(raw)) return Math.max(0, qps * 600);
    if (game.realmIndex <= 5) return raw;
    // Ориентир потолка: 10 минут медитации (600 секунд × расчётный qiPerSec).
    if (qps <= 0) return raw;
    const cap = qps * 600;
    return Math.min(raw, Math.max(cap, raw * 0.1)); // минимум 10% от raw чтобы не обнулить
}

// Награды могут выдаваться как обычными событиями, так и редкими встречами.
function grantEventQi(game, pct) {
    return game.addQi(eventQiBonus(game, pct));
}

function formatQiGain(gain, source = "") {
    if (gain <= 0) return "Запас ци полон";
    if (gain < 0.01) return `Меньше 0,01 ци${source}`;
    const amount = gain.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
    return `+${amount} ци${source}`;
}

// Если шкала полна, в списке остаются только полученные награды.
function withQiGain(reward, gain, source = "") {
    return gain > 0 ? `${reward}, ${formatQiGain(gain, source)}` : reward;
}

// Подготовку считаем по времени именно в медитации.
const JADE_PREPARATION = { yearsPerPoint: 5, maxPoints: 10 };

// Один камень сверх резерва меняет долю выплаты на 1/50 000.
// В тех же единицах храним остаток, чтобы не терять дробную прибавку.
const STONE_INCOME_UNITS = 50_000;

Object.assign(game, {
    getStoneIncomeMult(source, realm, stones) {
        if (source !== "year" || realm < 7 || stones <= 20_000) return 1;
        return Math.max(.2, (70_000 - stones) / STONE_INCOME_UNITS);
    },

    // В течение жизни учитывается только рекорд, зафиксированный при её начале.
    getBaseDaoMemoryLimit(sectId = this.sect?.id, records = this.daoMemoryRecords) {
        return Math.min(8, Math.floor((records?.[sectId] || 0) / 2));
    },

    getDaoMemoryLimit(sectId = this.sect?.id, school = this.flags.karmaChoices?.school, records = this.daoMemoryRecords) {
        const base = this.getBaseDaoMemoryLimit(sectId, records);
        if (!sectId || school !== sectId) return base;
        const extra = 4 * (this.prestige.karmaUpgrades.daoCall || 0);
        return Math.min(records?.[sectId] || 0, base + extra);
    },

    // Та же формула используется в подсказке и при тренировке. Остальные
    // источники опыта по-прежнему используют общий getDaoSpeedMultiplier().
    getDaoTrainingPerYear(includeMemory = true, level = this.daoLevel) {
        if (!this.sect || this.realmIndex < 3) return 0;
        const training = 1 + this.getTechBonus("techXpSpeed") + this.getArtifactBonus("techXpSpeed") * 0.01
            + this.getFormationBonus("techXpSpeed");
        const base = 3 * training * this.getDaoSpeedMultiplier();
        const memory = includeMemory ? this.getDaoPracticeMemory(level) : 1;
        return base * memory * (this.isStoneMeditationActive(level) ? 1.5 : 1);
    },

    getDaoTrainingGain(years) {
        // Память и Будда могут закончиться на разных уровнях внутри одного
        // тика. Каждый остаток времени расходуем по новой скорости.
        let level = this.daoLevel;
        let earned = 0;
        let rate = this.getDaoTrainingPerYear();
        const limit = Math.max(this.getDaoMemoryLimit(), this.getHiddenDaoLimit(),
            this.isStoneMeditationActive() ? this.getRequiredDaoLevel() : 0);
        while (level < limit && rate > 0) {
            const remaining = this.daoNeeded(level) - (level === this.daoLevel ? this.daoProgress : 0);
            if (rate * years <= remaining) break;
            years -= remaining / rate;
            earned += remaining;
            rate = this.getDaoTrainingPerYear(true, ++level);
        }
        return earned + rate * years;
    },

    getJadePreparation() {
        const available = this.sect?.id === "jade_purity" && this.realmIndex >= 3 && this.realmIndex < REALMS.length - 1;
        const ticksPerYear = GAME_SECONDS_PER_YEAR * TICK_RATE;
        const ticksPerPoint = JADE_PREPARATION.yearsPerPoint * ticksPerYear;
        const maxTicks = ticksPerPoint * JADE_PREPARATION.maxPoints;
        const ticks = available ? Math.min(maxTicks, this.jadeMeditationTicks || 0) : 0;
        const points = Math.floor(ticks / ticksPerPoint);
        const yearsLeft = ticks >= maxTicks ? 0 : Math.ceil((ticksPerPoint - ticks % ticksPerPoint) / ticksPerYear);
        return { available, points, ticks, ticksPerPoint, maxTicks, yearsLeft };
    },

    // Полный множитель скорости Дао (техники + достижения)
    getDaoSpeedMultiplier() {
        const techBonus = this.getTechBonus("daoSpeed");
        // Нефритовые +2%, секретные +5%
        let milestoneBonus = 0;
        for (const mid of this.milestones) {
            const m = MILESTONES.find(x => x.id === mid);
            if (!m) continue;
            if (m.tier === "jade") milestoneBonus += 0.02;
            else if (m.tier === "secret") milestoneBonus += 0.05;
        }
        const artifactBonus = this.getArtifactBonus("daoSpeed") * 0.01;
        const pact = this.flags.abyssDemonChoice === "accepted" ? 0.85 : 1;
        const spring = this.getSpringLevel() >= 3 ? 0.30 : 0;
        return (1 + techBonus + milestoneBonus + artifactBonus + spring) * pact;
    },

    qiNeeded() {
        const realm = REALMS[this.realmIndex];
        return Math.floor(realm.baseQi * (1 + (this.subLevel - 1) * 0.6));
    },

    // Начиная с Золотого Ядра каждый подуровень требует ещё один уровень Дао.
    getRequiredDaoLevel() {
        return this.realmIndex < 3 ? 0 : (this.realmIndex - 3) * SUB_LEVELS + this.subLevel;
    },

    // Единый множитель ци (корень * эпоха * мировое событие * карма)
    getQiMultiplier(includePractice = true) {
        let mult = 1.0;
        if (this.spiritualRoot) mult *= this.spiritualRoot.qiMultiplier;
        const era = this.getCurrentEra();
        if (era) mult *= era.qiMultiplier;
        if (this.worldEvent && this.worldEvent.modifiers.qiMultiplier) {
            mult *= this.worldEvent.modifiers.qiMultiplier;
        }
        return mult * (includePractice ? this.getQiUpgradeMultiplier() : 1) * (1 + this.getDevourBonus()) * (this.isSoulTainted() ? .70 : 1);
    },

    // Множитель от техник (отдельно для разбивки)
    getTechQiMultiplier() {
        return 1 + this.getTechBonus("qi");
    },

    // Элементальный резонанс: бонус за совпадение элементов корня с экипированными техниками
    getElementalResonance() {
        if (!this.spiritualRoot || !this.spiritualRoot.elements || this.spiritualRoot.elements.length === 0) return 0;
        let matches = 0;
        for (const techId of this.equippedTechniques) {
            const tech = TECHNIQUES.find(t => t.id === techId);
            if (tech && tech.element && this.spiritualRoot.elements.includes(tech.element)) {
                matches++;
            }
        }
        return matches;
    },

    getElementalMultiplier() {
        const resonance = this.getElementalResonance();
        return 1 + resonance * 0.12;
    },

    // Вклад духа в накопление ци
    getSpiritMultiplier() {
        const total = this.spirit + this.getArtifactBonus("spirit");
        // Софт-кап на spirit: линейно до порога (100/150/200 по эпохе), sqrt после
        const statCap = this.getEraStatSoftcap();
        const spiritBonus = softcap(total, statCap, 0.5) * 0.06;
        return 1 + spiritBonus + this.getTechBonus("spirit");
    },

    // Множитель силы (пассивный бонус ци)
    getStrengthMultiplier() {
        const totalStr = this.strength + this.getArtifactBonus("strength");
        const statCap = this.getEraStatSoftcap();
        return 1 + softcap(totalStr, statCap, 0.5) * 0.03 + this.getTechBonus("strength");
    },

    // Суммарная удача (база + артефакт + формация)
    getTotalLuck() {
        return this.luck + this.getFormationBonus("luck") + this.getArtifactBonus("luck");
    },

    // Удача улучшает добычу, но не превращает награду в новый множитель разгона.
    // При малой удаче рост близок к прежнему sqrt; предел — +50%.
    getRewardLuckBonus() {
        const luck = Math.max(0, this.getTotalLuck());
        return 0.5 * (1 - Math.exp(-Math.sqrt(luck) * 0.16));
    },

    getDangerRewardBonus() {
        const bonus = this.getSectBonus("dangerReward")
            + this.getArtifactBonus("dangerReward") * 0.01
            + this.getFormationBonus("dangerReward")
            + (this.getActiveBodyPerks().dangerReward || 0);
        return Math.max(0, Math.min(3, bonus));
    },

    // Множитель кармы (мудрость прошлых жизней ускоряет культивацию)
    getKarmaQiMultiplier() {
        const totalKarma = this.prestige.karma + this._getTotalKarmaSpent();
        if (totalKarma <= 0) return 1;
        return 1 + Math.log10(Math.max(1, totalKarma)) * 0.15;
    },

    qiPerSec() {
        if (this.currentActivity !== "meditation" || this.expedition || this.qi >= this.qiNeeded()
            || this._paused || this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return 0;
        return this.getMeditationQiPerSec() * this.getAdventureMeditationMultiplier();
    },

    // Записи Юнь усиливают только практику, без повторного умножения наград и пилюль.
    getAdventureMeditationMultiplier() {
        if (this.expedition) return 1;
        return this.activeAdventures.some(a => a.id === "crane_peak" && a.flags?.studied
            && !a.awaitingChoice && a._finalStep && a.stepStartYear <= this.years
            && this.years < a.stepStartYear + a.stepDuration) ? 2 : 1;
    },

    // У наград за события и походы свой расчёт от обычной медитации.
    getMeditationQiPerSec(includePractice = true) {
        const base = 5 + this.realmIndex * 3;
        const formationMult = 1 + this.getFormationBonus("qi");
        const artifactMult = 1 + this.getArtifactBonus("qi") * 0.01;
        const sectMult = 1 + this.getSectBonus("qi");
        const karmaMult = this.getKarmaQiMultiplier();
        const elemMult = this.getElementalMultiplier();
        const rate = Math.max(1, Math.floor(base * this.getSpiritMultiplier() * this.getStrengthMultiplier() * this.getQiMultiplier(includePractice) * this.getTechQiMultiplier() * formationMult * artifactMult * sectMult * karmaMult * elemMult));
        return includePractice && this.isBreathingBoostActive() ? rate * 1.25 : rate;
    },

    // === СТАТЫ ===

    statXpNeeded(stat) {
        const level = this[stat] || 1;
        const baseCost = stat === "luck" ? 8 : 5;
        return Math.floor(baseCost * level * Math.pow(1.05, level));
    },

    statXpPerTick(stat) {
        const level = this[stat] || 1;
        const base = 1.0;
        const levelMult = Math.pow(level, 0.7);
        const realmMult = 1 + this.realmIndex * 0.15;
        return base * levelMult * realmMult;
    },

    // === ТЕХНИКИ ===

    techXpNeeded(techId, atLevel = null) {
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return Infinity;
        const level = atLevel ?? this.techLevels[techId] ?? 1;
        const base = TIER_XP_BASE[tech.tier] || 60;
        return Math.floor(base * level * Math.pow(1.2, level));
    },

    techXpPerTick(techId) {
        const tech = TECHNIQUES.find(t => t.id === techId);
        if (!tech) return 0;
        let speed = 1.0 * (1 + this.spirit * 0.02);
        speed *= (1 + this.getFormationBonus("techXpSpeed"));
        speed *= (1 + this.getArtifactBonus("techXpSpeed") * 0.01);
        speed *= (1 + this.getSectBonus("techXpSpeed"));
        speed *= (1 + this.getTechBonus("techXpSpeed"));
        if (tech.element && this.spiritualRoot && this.spiritualRoot.elements) {
            if (this.spiritualRoot.elements.includes(tech.element)) {
                speed *= 1.50;
            }
        }
        // Врождённый Талант + бонус Архата
        const techPerks = this.getActiveBodyPerks();
        const freeLevel = techPerks.freeUpgradeLevel || 0;
        const talent = (this.prestige.karmaUpgrades.talent || 0) + freeLevel;
        if (talent > 0) speed *= (1 + talent * 0.10);
        return speed * this.getTechniqueMemoryMultiplier(techId);
    },

    // Свиток Озарения: % от XP нужного для уровня
    getInsightXpGain(techId, atLevel = null) {
        const xpNeeded = this.techXpNeeded(techId, atLevel);
        return Math.floor(xpNeeded * 0.10);
    },

    // Стоимость в эссенции Дао, растёт с каждым использованием за жизнь
    getInsightCost(uses = this._insightUses || 0) {
        return 10 + this.realmIndex * 3 + uses * 5;
    },

    getInsightBulkCost(count) {
        const baseUses = this._insightUses || 0;
        let cost = 0;
        for (let i = 0; i < count; i++) {
            cost += this.getInsightCost(baseUses + i);
        }
        return cost;
    },

    // === ВОЗРАСТ И БОЙ ===

    // Возраст персонажа (мировое время минус год рождения)
    characterAge() {
        return this.years - (this.birthYear || 0);
    },

    // Максимальный возраст персонажа (не мировой год!)
    // Подуровень определяет долю возраста: sub1=25%, sub2=50%, sub3=75%, sub4=100%
    naturalMaxAge(lifespanBonus = this.getTechBonus("lifespan") + this.getArtifactBonus("lifespan") * 0.01) {
        const cur = REALMS[this.realmIndex].maxAge;
        if (cur === Infinity) return Infinity;
        const prev = this.realmIndex > 0 ? REALMS[this.realmIndex - 1].maxAge : cur;
        const spring = this.getSpringLevel();
        if (spring >= 1) lifespanBonus += .30;
        // Сохраняется достигнутая основа срока жизни. Снятые вещи и техники не остаются в расчёте.
        const highest = spring === 4 ? this.flags.springMemory?.[this.realmIndex]?.highest || 0 : 0;
        const subFraction = Math.max(this.subLevel, highest) / SUB_LEVELS;
        const base = prev + (cur - prev) * subFraction;
        const natural = Math.floor(base * (1 + lifespanBonus) * (this.getDevourBonus() ? 0.75 : 1));
        return this.isSoulTainted() ? Math.floor(natural * .80) : natural;
    },

    maxAgeWithoutBreath(lifespan = this.naturalMaxAge()) {
        return Math.max(lifespan, this.getMoonSoulProtection()?.maxAge || 0, this.getHiddenAgeFloor());
    },

    maxAge(lifespanBonus) {
        const lifespan = this.naturalMaxAge(lifespanBonus);
        const base = this.maxAgeWithoutBreath(lifespan);
        const breath = this.getSecondBreath(lifespan);
        return breath ? Math.max(base, breath.until - (this.birthYear || 0)) : base;
    },

    getCombatPower() {
        let power = this.strength + this.getArtifactBonus("strength");
        power += this.getArtifactBonus("combatPower");
        power *= (1 + this.getTechBonus("combatPower"));
        power *= (1 + this.getSectBonus("combatPower"));
        power *= (1 + this.getFormationBonus("combatPower"));
        // Странствующий Воин: множитель боевой мощи
        const perks = this.getActiveBodyPerks();
        if (perks.combatMult) {
            power *= perks.combatMult;
        }
        return Math.floor(power) + (this.bodyLegacy?.combatPower || 0);
    },

    getCombatPowerBreakdown() {
        const baseStat = this.strength;
        const artStr = this.getArtifactBonus("strength");
        const sectCp = this.getSectBonus("combatPower");
        const artCp = this.getArtifactBonus("combatPower");
        const perks = this.getActiveBodyPerks();
        const combatMult = perks.combatMult || 0;

        const parts = [];
        parts.push(`Сила: ${baseStat}`);
        if (artStr > 0) parts.push(`Артефакт (сила): +${artStr.toFixed(1)}`);
        const techCp = this.getTechBonus("combatPower");
        if (techCp > 0) parts.push(`Экипированные техники (с учётом ослабления): ×${(1 + techCp).toFixed(2)}`);
        if (artCp > 0) parts.push(`Артефакт (бой): +${artCp.toFixed(1)}`);
        if (sectCp > 0) parts.push(`Секта: +${(sectCp * 100).toFixed(0)}%`);
        const formCp = this.getFormationBonus("combatPower");
        if (formCp > 0) parts.push(`Формация: +${(formCp * 100).toFixed(0)}%`);
        if (combatMult > 0) parts.push(`Тело: ×${combatMult.toFixed(1)}`);
        if (this.bodyLegacy?.combatPower) parts.push(`Наследие Сосуда: +${this.bodyLegacy.combatPower}`);
        return parts;
    },

    // Суммарное удержание ци при провале (qiRetention от техник + артефактов + секты)
    getQiRetention() {
        // Отпрыск Клана: бонус удержания ци
        const perks = this.getActiveBodyPerks();
        const bodyRetention = perks.retention || 0;
        return Math.min(0.95,
            this.getTechBonus("qiRetention")
            + this.getArtifactBonus("qiRetention") * 0.01
            + this.getSectBonus("qiRetention")
            + bodyRetention);
    },

    // === ПРОРЫВ ===

    getBreakthroughChance(includeTemporary = true) {
        if (this.realmIndex < 3) return 1.0;

        // Штраф: -2.5% за подуровень внутри реалма, -10% за полный смертный реалм (3-9), -15% за бессмертный (10+)
        let realmPenalty = 0;
        const mortalSteps = Math.min(this.realmIndex - 3, 7); // реалмы 3-9
        if (mortalSteps > 0) realmPenalty += mortalSteps * 0.10;
        const immortalSteps = Math.max(0, this.realmIndex - 10); // реалмы 10+
        if (immortalSteps > 0) realmPenalty += immortalSteps * 0.15;
        // Подуровень: -2.5% за каждый (sub 1 = 0%, sub 2 = -2.5%, sub 3 = -5%, sub 4 = -7.5%)
        realmPenalty += (this.subLevel - 1) * 0.025;
        const baseChance = 0.70 - realmPenalty;

        const totalLuck = this.getTotalLuck();

        const luckBonus = Math.sqrt(totalLuck) * 0.006;

        const techBonus = this.getTechBonus("breakthroughBonus");
        const artifactBonus = this.getArtifactBonus("breakthroughBonus") * 0.01;
        const sectBonus = this.getSectBonus("breakthroughBonus");
        const techLuckBonus = this.getTechBonus("luck") * 0.01;
        const formationBonus = this.getFormationBonus("breakthroughBonus");

        // Бонус от тела (Дитя Фортуны и вознесения)
        const bodyPerks = this.getActiveBodyPerks();
        const bodyBonus = bodyPerks.breakthroughBonus || 0;

        // Бонус от пророческого сна (одноразовый)
        const dreamBonus = this.flags.prophetic_dream ? 0.05 : 0;

        // Бонус от духовной пилюли (расходуется при попытке)
        const pillBonus = includeTemporary ? (this.flags._pillBreakthroughBonus || 0) : 0;
        const jadeBonus = includeTemporary && this.jadeMeditationTicks ? this.getJadePreparation().points * 0.01 : 0;

        const chance = baseChance + luckBonus
            + techBonus + artifactBonus + sectBonus + techLuckBonus + formationBonus + bodyBonus + dreamBonus + pillBonus;

        // У Нефрита каждые пять лет дают целый процентный пункт даже при
        // исходном шансе 1%. Общий предел эпохи по-прежнему действует.
        const victory = includeTemporary && this.flags.flameVictory ? 0.05 : 0;
        return Math.min(this.getEraBreakthroughCap(), Math.max(0.01, chance) + jadeBonus + victory);
    },

    // === ВНУТРЕННИЙ ДЕМОН ===

    getDemonThreshold() {
        if (this.daoLevel >= 25) return 0.80;
        if (this.daoLevel >= 17) return 0.75;
        if (this.daoLevel >= 9) return 0.70;
        return 0.65;
    },

    // После неудачной попытки пилюля и подготовка Нефрита уже потрачены.
    getDemonChance() {
        const btChance = this.getBreakthroughChance(false);
        const threshold = this.getDemonThreshold();
        if (btChance >= threshold) return 0;
        const legacyRisk = this.bodyLegacy?.combatPower ? 0.05 : 0;
        return Math.min(0.80, (threshold - btChance) / threshold + legacyRisk);
    },

    getDemonProtection() {
        const bodyPerks = this.getActiveBodyPerks();
        return (bodyPerks.demonReduction || 0) + this.getFormationBonus("demonReduction")
            + this.getArtifactBonus("demonReduction") * 0.01 + this.getSectBonus("demonReduction");
    },

    getEffectiveDemonChance(protection = this.getDemonProtection(), pact = this.flags.abyssDemonChoice === "accepted") {
        const remaining = Math.max(0, this.getDemonChance() - protection);
        return pact ? remaining * .60 : remaining;
    },

    // Сколько реалмов теряется при встрече с демоном
    getDemonRealmLoss() {
        if (this.realmIndex >= 10) return 4;
        if (this.realmIndex >= 8) return 3;
        if (this.realmIndex >= 6) return 2;
        return 1;
    },

    // === REALM WALL (Небесный Барьер) ===

    getRealmPrestigeRequirement(realmIndex) {
        if (realmIndex <= 9) return null;
        const requirements = {
            10: { rebirths: 1,  karma: 50 },
            11: { rebirths: 2,  karma: 150 },
            12: { rebirths: 4,  karma: 400 },
            13: { rebirths: 7,  karma: 1000 },
            14: { rebirths: 10, karma: 2500 },
        };
        return requirements[realmIndex] || null;
    },

    meetsRealmRequirement(realmIndex) {
        const req = this.getRealmPrestigeRequirement(realmIndex);
        if (!req) return true;
        if (this.getQualifiedRebirths() < req.rebirths) return false;
        const totalKarmaEver = this.prestige.karma + this._getTotalKarmaSpent();
        if (req.karma > 0 && totalKarmaEver < req.karma) return false;
        return true;
    },

    _getTotalKarmaSpent() {
        // Номинальная цена купленных уровней не подтверждает заработок:
        // эпоха и тело могли дать скидку. Учитываются только реальные платежи.
        const spent = this.prestige.karmaSpent;
        return Number.isFinite(spent) && spent >= 0 ? spent : 0;
    },
});
