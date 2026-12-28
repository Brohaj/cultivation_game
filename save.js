// ============================================================
// SAVE.JS — Сохранение и загрузка игры
// ============================================================

const SAVE_KEY = "cultivation_game_prototype_save";
const SAVE_MIGRATION_KEY = "cultivation_game_migrated_to_v07";
const AUTO_SAVE_INTERVAL = 30000; // 30 секунд
let _importInProgress = false;
let _deferredSave = false;
let _lastStoredSave = null;
let _saveReadBlocked = false;
let _saveWarning = "";

function getSaveableState() {
    return {
        name: game.name,
        qi: game.qi,
        daoProgress: game.daoProgress,
        daoLevel: game.daoLevel,
        daoMemoryRecords: game.daoMemoryRecords,
        jadeMeditationTicks: game.jadeMeditationTicks,
        bodyLegacy: game.bodyLegacy,
        realmIndex: game.realmIndex,
        _maxRealmThisLife: Math.max(game.realmIndex, game._maxRealmThisLife || 0),
        _startingRealmThisLife: game._startingRealmThisLife || 0,
        subLevel: game.subLevel,
        years: game.years,
        birthYear: game.birthYear,
        strength: game.strength,
        spirit: game.spirit,
        luck: game.luck,
        stones: game.stones,
        pills: game.pills,
        daoEssence: game.daoEssence,
        artifactDust: game.artifactDust,
        refinedPills: game.refinedPills || 0,
        spiritualPills: game.spiritualPills || 0,
        heavenlyPills: game.heavenlyPills || 0,
        enhanceFailstacks: game.enhanceFailstacks,
        daoScrolls: game.daoScrolls,
        scrollFailstacksApplied: game.scrollFailstacksApplied,
        flags: game.flags,
        techniques: game.techniques,
        equippedTechniques: game.equippedTechniques,
        techLevels: game.techLevels,
        techAscendedTiers: game._getAscendedTiers(),
        spiritualRoot: game.spiritualRoot,
        milestones: game.milestones,
        totalMeditations: game.totalMeditations,
        meditationYears: game.meditationYears,
        totalBreakthroughs: game.totalBreakthroughs,
        worldEvent: game.worldEvent,
        lastWorldEventYear: game.lastWorldEventYear,
        currentActivity: game.currentActivity,
        activityXP: game.activityXP,
        techXP: game.techXP,
        _pendingInsightXP: game._pendingInsightXP,
        _insightTicksLeft: game._insightTicksLeft || 0,
        sect: game.sect,
        sectMissions: game.sectMissions,
        sectMissionTimer: game.sectMissionTimer,
        disciplesState: game.disciplesState,
        startingTechniqueId: game.startingTechniqueId,
        practicePlan: game.practicePlan,
        _autoAscendEnabled: game._autoAscendEnabled !== false,
        _autoExpeditionEnabled: game._autoExpeditionEnabled !== false,
        _autoRefineEnabled: game._autoRefineEnabled !== false,
        expedition: game.expedition,
        _insightUses: game._insightUses || 0,
        ascendedLocations: game.ascendedLocations || {},
        expeditionCompletions: game.expeditionCompletions || {},
        lastExpeditionReward: game.lastExpeditionReward || null,
        _lastExpeditionId: game._lastExpeditionId || null,
        _lastExpeditionMode: game._lastExpeditionMode,
        adventureRumors: game.adventureRumors || [],
        activeAdventures: game.activeAdventures || [],
        completedAdventures: game.completedAdventures || [],
        adventureDiscovery: game.adventureDiscovery,
        lastAdventureReward: game.lastAdventureReward || null,
        artifacts: game.artifacts,
        equippedArtifacts: game.equippedArtifacts,
        formations: game.formations,
        selectedFormations: game.selectedFormations,
        gameOver: game.gameOver,
        prestige: game.prestige, // Включает Летопись без текстов и рисунков.
        pendingRebirth: game.pendingRebirth,
        paused: !!game._paused,
        pausedTimerProgress: game._paused ? game._pauseTimerProgress : null,
        _minRootTier: game._minRootTier || null,
        logEntries: _getLogEntries(),
        version: 18
    };
}

function _warnSaveOnce(message) {
    if (_saveWarning !== message) addLog(message, "danger");
    _saveWarning = message;
    return false;
}

function _writeProfile(replace = false) {
    // Открытие окна перерождения и обновление списка учеников сами вызывают
    // saveGame. При импорте записываем профиль один раз, после всех этих действий.
    if (_importInProgress) {
        _deferredSave = true;
        return false;
    }
    try {
        const current = localStorage.getItem(SAVE_KEY);
        if (!replace) {
            if (_saveReadBlocked) return false;
            if (current !== _lastStoredSave) {
                return _warnSaveOnce("Сохранение изменилось в другой вкладке. Запись остановлена. Скопируйте текущий прогресс перед перезагрузкой.");
            }
        }
        const raw = JSON.stringify(getSaveableState());
        localStorage.setItem(SAVE_KEY, raw);
        _lastStoredSave = raw;
        _saveReadBlocked = false;
        _saveWarning = "";
        return true;
    } catch (e) {
        return _warnSaveOnce("Не удалось сохранить игру в браузере. Скопируйте сохранение в настройках.");
    }
}

function saveGame() {
    return _writeProfile();
}

function saveGameIfCurrent() {
    return !game.gameOver && saveGame();
}

function _blockDamagedSave(error) {
    console.error("Ошибка загрузки:", error);
    _saveReadBlocked = true;
    _warnSaveOnce("Не удалось прочитать сохранение. Запись остановлена. Проверьте доступ к хранилищу и перезагрузите страницу или импортируйте копию.");
}

function loadGame() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        // Заполненное хранилище не должно мешать чтению уже записанной игры.
        if (raw !== null) {
            const data = JSON.parse(raw);
            if (!Number.isInteger(data?.realmIndex) || !REALMS[data.realmIndex]) throw new Error("Повреждён профиль.");
            _lastStoredSave = raw;
            _saveReadBlocked = false;
            return data;
        }
        _lastStoredSave = null;
        if (localStorage.getItem(SAVE_MIGRATION_KEY) !== "1") {
            // Новый единый интерфейс принимает прежний профиль один раз, не изменяя исходную копию.
            for (const key of ["cultivation_game_save_v2", "cultivation_game_save"]) {
                const previous = localStorage.getItem(key);
                if (!previous) continue;
                let data;
                try {
                    data = JSON.parse(previous);
                    _validateImportedSave(data);
                }
                catch { continue; }
                try {
                    localStorage.setItem(SAVE_KEY, previous);
                    _lastStoredSave = previous;
                    localStorage.setItem(SAVE_MIGRATION_KEY, "1");
                } catch {
                    _saveWarning = "Удалось прочитать прежнюю игру, но не сохранить её в браузере. Скопируйте сохранение в настройках.";
                }
                return data;
            }
        }
        _saveReadBlocked = false;
        return null;
    } catch (e) {
        _blockDamagedSave(e);
        return null;
    }
}

function hasSave() {
    return loadGame() !== null;
}

function deleteSave() {
    try {
        localStorage.setItem(SAVE_MIGRATION_KEY, "1");
        localStorage.removeItem(SAVE_KEY);
        _lastStoredSave = null;
        _saveReadBlocked = false;
        _saveWarning = "";
        return true;
    } catch {
        addLog("Не удалось удалить сохранение из хранилища браузера.", "danger");
        return false;
    }
}

// Из прошлых версий достоверно известны только Семя, посадка и встреча с ивой.
// Старые победы в походах не доказывают, что герой видел кого-то из жителей.
function _restoreLore() {
    const { prestige } = game;
    const blank = emptyLore();
    const lore = prestige.lore ??= blank;
    for (const id of Object.keys(blank)) lore[id] ??= blank[id];
    const { additions } = lore.forest;
    const { seed, home } = prestige.spring?.marks || {};
    if (seed) {
        additions.entrusted ??= { year: seed.year, life: seed.life, knewLan: false };
    } else {
        delete additions.entrusted;
        if (game.flags.ancient_tree_seed === true) {
            additions.seed_held ??= { year: game.years, life: prestige.totalRebirths + 1 };
        }
    }
    const interval = prestige.spring?.interval;
    // У повторно подтверждённой Земли год в marks.home может быть позднее даты записи.
    if (seed && home && Number.isSafeInteger(interval?.end) && Number.isSafeInteger(interval.birth)
        && interval.end >= seed.year && interval.birth > interval.end && home.year >= interval.birth) {
        additions.home ??= { year: home.year, life: home.life };
    } else {
        delete additions.home;
    }
    prestige.loreUnread = (prestige.loreUnread || []).filter(type => {
        const match = loreLogKey(type);
        const state = match && lore[match.region];
        return state && (state.found[match.key] || state.additions[match.key]);
    });
    // У старого героя есть точная дата первого вознесения, но нет дат прежних писем.
    if (!prestige.personalHistory) {
        const first = prestige.firstAscension;
        prestige.personalHistory = first?.keepsake ? [{
            kind:"ascension", year:first.year, life:first.life, text:first.keepsake
        }] : [];
    }
}

function applyLoadedState(data) {
    if (!data) return false;

    // Импорт заменяет текущую жизнь: не переносить мутации глобальных техник
    // из предыдущего сейва. Техники загруженной секты зарегистрируем ниже.
    for (const tech of new Set([...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)])) {
        if (TECHNIQUES_ORIGINAL_TIERS[tech.id]) tech.tier = TECHNIQUES_ORIGINAL_TIERS[tech.id];
        if (TECHNIQUES_ORIGINAL_NAMES[tech.id]) tech.name = TECHNIQUES_ORIGINAL_NAMES[tech.id];
        if (TECHNIQUES_ORIGINAL_DESCRIPTIONS[tech.id]) tech.description = TECHNIQUES_ORIGINAL_DESCRIPTIONS[tech.id];
    }
    for (let i = TECHNIQUES.length - 1; i >= 0; i--) {
        if (TECHNIQUES[i].source === "sect") TECHNIQUES.splice(i, 1);
    }

    game.name = data.name || "Культиватор";
    game.qi = data.qi || 0;
    game.daoProgress = data.daoProgress || 0;
    game.daoLevel = data.daoLevel || 0;
    game.daoMemoryRecords = { ...data.daoMemoryRecords };
    game.bodyLegacy = data.bodyLegacy ? { ...data.bodyLegacy } : null;
    game.realmIndex = data.realmIndex || 0;
    game._maxRealmThisLife = Math.max(game.realmIndex, Number.isFinite(data._maxRealmThisLife) ? data._maxRealmThisLife : 0);
    game._startingRealmThisLife = Number.isInteger(data._startingRealmThisLife) && data._startingRealmThisLife >= 0
        && data._startingRealmThisLife < REALMS.length ? data._startingRealmThisLife : 0;
    game.subLevel = data.subLevel || 1;
    // В ранних сохранениях редкие встречи могли переполнить шкалу.
    game.checkQiCap();
    game.years = data.years ?? 16;
    game.birthYear = data.birthYear || 0;
    game.strength = data.strength || 1;
    game.spirit = data.spirit || 1;
    game.luck = data.luck || 1;
    game.stones = data.stones || 0;
    game.pills = data.pills || 0;
    game.daoEssence = data.daoEssence || 0;
    game.artifactDust = data.artifactDust || 0;
    game.refinedPills = data.refinedPills || 0;
    game.spiritualPills = data.spiritualPills || 0;
    game.heavenlyPills = data.heavenlyPills || 0;
    // Миграция: конвертировать старые пилюли (pillsUsedThisLife больше не нужен)
    game.enhanceFailstacks = data.enhanceFailstacks || 0;
    game.daoScrolls = data.daoScrolls || 0;
    game.scrollFailstacksApplied = data.scrollFailstacksApplied || 0;
    game.gameOver = data.gameOver || false;
    game.flags = { ...data.flags };
    // Письма старой версии больше не требуют решения или оплаты.
    delete game.flags.discipleTrainingOffer;
    delete game.flags.discipleTrainingDecision;
    game.techniques = data.techniques || [];
    game.techLevels = data.techLevels || {};
    // Пустой массив означает осознанно снятые техники; только отсутствующее
    // поле требует миграции. Лимит старого сейва рассчитаем после prestige.
    if (Array.isArray(data.equippedTechniques)) {
        game.equippedTechniques = data.equippedTechniques.filter(tid => game.techniques.includes(tid));
    } else {
        game.equippedTechniques = [];
    }
    game.spiritualRoot = data.spiritualRoot || null;
    if (game.spiritualRoot) {
        const root = SPIRITUAL_ROOTS.find(r => r.id === game.spiritualRoot.id);
        if (root) {
            game.spiritualRoot.name = root.name;
            game.spiritualRoot.description = root.description;
        }
    }
    game.milestones = data.milestones || [];
    // Миграция переименованных milestone ID
    const _milestoneRenames = {
        "ten_meditations": "five_breakthroughs",
        "hundred_med": "ten_breakthroughs"
    };
    for (const [oldId, newId] of Object.entries(_milestoneRenames)) {
        const replaceIn = (arr) => {
            const idx = arr.indexOf(oldId);
            if (idx !== -1) {
                if (!arr.includes(newId)) arr[idx] = newId;
                else arr.splice(idx, 1);
            }
        };
        replaceIn(game.milestones);
    }
    game.totalMeditations = data.totalMeditations || 0;
    game.meditationYears = data.meditationYears || 0;
    game.totalBreakthroughs = data.totalBreakthroughs || 0;
    game.worldEvent = data.worldEvent || null;
    if (game.worldEvent && game.worldEvent.id === "secret_realm") {
        const eventDefinition = WORLD_EVENTS.find(event => event.id === "secret_realm");
        game.worldEvent.name = eventDefinition.name;
        game.worldEvent.modifiers = { ...eventDefinition.modifiers };
    }
    if (game.worldEvent && game.years >= game.worldEvent.startYear + game.worldEvent.duration) {
        game.worldEvent = null;
    }
    game.lastWorldEventYear = data.lastWorldEventYear || 0;
    game.currentActivity = data.currentActivity || "meditation";
    game.activityXP = data.activityXP || { strength: 0, spirit: 0, luck: 0 };
    game.techXP = data.techXP || {};
    game._pendingInsightXP = data._pendingInsightXP || null;
    game._insightTicksLeft = data._insightTicksLeft || 0;
    game.sect = data.sect || null;
    game.jadeMeditationTicks = game.sect?.id === "jade_purity" && Number.isSafeInteger(data.jadeMeditationTicks)
        ? Math.max(0, Math.min(data.jadeMeditationTicks, game.getJadePreparation().maxTicks)) : 0;
    // Миграция: старый sectMission (одиночный) → sectMissions (массив)
    if (data.sectMission && !data.sectMissions) {
        game.sectMissions = [data.sectMission];
    } else {
        game.sectMissions = Array.isArray(data.sectMissions) ? data.sectMissions : [];
    }
    game.sectMissions = game.sectMissions.map(mission => mission || { cooldown: 1 });
    // Дополнить до 3 слотов если их меньше (миграция или старое сохранение)
    if (game.sect && game.sectMissions.length > 0 && game.sectMissions.length < 3) {
        while (game.sectMissions.length < 3) {
            game.sectMissions.push({ cooldown: 1 });
        }
    }
    game.sectMissionTimer = data.sectMissionTimer || 0;
    game.disciplesState = data.disciplesState || null;
    game.startingTechniqueId = data.startingTechniqueId || "basic_breathing";
    game.practicePlan = data.practicePlan || null;
    game._autoAscendEnabled = data._autoAscendEnabled !== false;
    game._autoExpeditionEnabled = data._autoExpeditionEnabled !== false;
    game._autoRefineEnabled = data._autoRefineEnabled !== false;
    game.expedition = data.expedition || null;
    game._insightUses = data._insightUses || 0;
    game.ascendedLocations = data.ascendedLocations || {};
    game.expeditionCompletions = data.expeditionCompletions || {};
    game.lastExpeditionReward = data.lastExpeditionReward || null;
    if (game.expedition) game.expedition.mode ??= "regular";
    game._lastExpeditionId = game.expedition?.locationId ?? data._lastExpeditionId ?? null;
    game._lastExpeditionMode = game.expedition?.mode ?? data._lastExpeditionMode ?? "regular";
    game.adventureRumors = data.adventureRumors || [];
    game.activeAdventures = data.activeAdventures || [];
    // В прежней сборке обе поездки могли быть уже оплачены. Сначала закончить
    // поход, сохранив остаток времени приключения даже при повторной загрузке.
    if (game.expedition && game.activeAdventures.length) {
        game.expedition.adventurePausedAt ??= game.years;
    }
    game.completedAdventures = data.completedAdventures || [];
    game.adventureDiscovery = data.adventureDiscovery || {
        poolKey: "", waitYears: 0,
        lastCompleteYear: data.lastAdventureReward ? data.lastAdventureReward.year : null
    };
    game._yearsSinceAdventure = 0;
    game._lastAdventureCompleteYear = game.adventureDiscovery.lastCompleteYear || 0;
    game.lastAdventureReward = data.lastAdventureReward || null;
    // В старой развязке поклона сохранялся лишь текст. Другие исходы храма
    // и одна лишь запись о его завершении права на приглашение не дают.
    const temple = game.lastAdventureReward;
    if (temple?.id === "abandoned_temple" && Number.isInteger(temple.year)
        && temple.ending === "В ответ на ваш поклон над храмом распустился призрачный лотос. Снизу, из долины, ему ответили огоньки. Там ещё помнили, в какую ночь зажигать фонари.") {
        game.flags.lotus_invitation_year ??= temple.year + 9;
    }
    game.artifacts = data.artifacts || [];
    game.equippedArtifacts = data.equippedArtifacts || { weapon: null, armor: null, accessory: null, treasure: null };
    game.formations = data.formations || {};
    game.selectedFormations = data.selectedFormations || [];
    game.prestige = data.prestige || { karma: 0, karmaSpent: 0, totalRebirths: 0, permanentMilestones: [], karmaUpgrades: {}, lastBody: "peasant", bodyAscensions: {}, worldAge: 0, daoLevels: {}, unlockedFormations: [] };
    game.prestige.lifetimeBreakthroughs = Math.max(game.totalBreakthroughs,
        Number.isSafeInteger(game.prestige.lifetimeBreakthroughs) ? game.prestige.lifetimeBreakthroughs : 0);
    // В прежнем профиле известны только успешные походы текущей жизни.
    // Они уже входят в новый общий счётчик, поэтому второй раз их не прибавляем.
    game.prestige.expeditionsCompleted ??= LOCATIONS.reduce((sum, loc) =>
        sum + (game.expeditionCompletions[loc.id] || 0), 0);
    game.prestige.karma ??= 0;
    game.prestige.totalRebirths ??= 0;
    // До 0.81a Весна уже действовала в жизни открытия. Сохраняем её дары
    // и срок жизни. В новых сохранениях момент открытия явно отмечен false.
    if (game.flags.springBody === undefined && game.prestige.lastBody === "peasant" && game.getSpringLevel(true)) {
        game.flags.springBody = true;
    }
    _restoreLore();
    game.prestige.karmaUpgrades ||= {};
    // Учитываем купленные уровни однократно, сохраняя реальные списания с учётом скидок.
    const upgrades = game.prestige.karmaUpgrades;
    if (Object.hasOwn(upgrades, "statSpeed")) {
        upgrades.enlightenment = Math.min(KARMA_QI_UPGRADE.maxLevel, (upgrades.enlightenment || 0) + upgrades.statSpeed);
        delete upgrades.statSpeed;
    }
    game.prestige.permanentMilestones ||= [];
    game.pendingRebirth = data.pendingRebirth || null;
    game.prestige.qualifiedRebirths ??= 0;
    game.prestige.previousLife ??= null;
    game.prestige.firstAscension ??= null;
    game.prestige.lastNineSunsYear ??= null;
    game.prestige.bodyLives ||= {};
    game.prestige.hiddenTechMemory ||= {};
    game.prestige.moonArmorPriority ??= false;
    game.prestige.soulTainted = game.prestige.soulTainted === true ||
        (!!game.pendingRebirth && game.willTaintSoul());
    // Миграция переименованных milestone ID в permanentMilestones
    if (game.prestige.permanentMilestones) {
        for (const [oldId, newId] of Object.entries(_milestoneRenames)) {
            const idx = game.prestige.permanentMilestones.indexOf(oldId);
            if (idx !== -1) {
                if (!game.prestige.permanentMilestones.includes(newId)) {
                    game.prestige.permanentMilestones[idx] = newId;
                } else {
                    game.prestige.permanentMilestones.splice(idx, 1);
                }
            }
        }
    }
    // Миграция v9→v10: формации из prestige в game (перманентные → за жизнь)
    if (data.version < 10 && game.prestige.formations) {
        // Старые перманентные формации убираются — камни уже потрачены
        delete game.prestige.formations;
    }
    // Миграция worldAge: старые сейвы без worldAge
    if (game.prestige.worldAge === undefined) game.prestige.worldAge = 0;
    // Миграция bodyAscensions: старые сейвы
    if (!game.prestige.bodyAscensions) game.prestige.bodyAscensions = {};
    // Не реконструируем расходы по ценам: это завышало заработанную карму.
    if (!Number.isFinite(game.prestige.karmaSpent) || game.prestige.karmaSpent < 0) {
        game.prestige.karmaSpent = 0;
    }
    // Миграция v11→v12: дао уровни и формации
    if (!game.prestige.daoLevels) game.prestige.daoLevels = {};
    if (!game.prestige.unlockedFormations) game.prestige.unlockedFormations = [];
    if (!game.prestige.heavenlyStats) game.prestige.heavenlyStats = {};
    game._minRootTier = data._minRootTier || null;
    // Мигрируем только инвентарь. Экипировку ниже привязываем к тем же предметам.
    for (const art of game.artifacts) {
        art.enhance ??= 0;
        art.investedEssence ??= 0;
        art.investedDust ??= 0;
        art.transcend ??= 0;
        // На старом сокровище могли выпасть оба процента. Складываем до заточки и слияния.
        if (art.effects?.statXpSpeed !== undefined) {
            art.effects.qi = Math.round(((art.effects.qi ?? 0) + art.effects.statXpSpeed) * 10) / 10;
            delete art.effects.statXpSpeed;
            art.name = art.name.replace(/ Медитации$/, " Ци");
        }
    }
    for (const slot of ARTIFACT_SLOTS) {
        const eq = game.equippedArtifacts[slot];
        if (eq) game.equippedArtifacts[slot] = game.artifacts.find(a => a.id === eq.id) ?? null;
    }
    // Миграция: убрать техники сект, в которых игрок не состоит (старые сейвы до правки leaveSect)
    const currentSectId = game.sect ? game.sect.id : null;
    for (const sect of SECTS) {
        if (sect.id === currentSectId) continue; // текущая секта — не трогать
        const sectTechIds = [];
        if (sect.technique && SECT_TECHNIQUES[sect.technique]) sectTechIds.push(SECT_TECHNIQUES[sect.technique].id);
        if (sect.advancedTechnique && SECT_TECHNIQUES[sect.advancedTechnique]) sectTechIds.push(SECT_TECHNIQUES[sect.advancedTechnique].id);
        for (const tid of sectTechIds) {
            const idx = game.techniques.indexOf(tid);
            if (idx !== -1) game.techniques.splice(idx, 1);
            const eqIdx = game.equippedTechniques.indexOf(tid);
            if (eqIdx !== -1) game.equippedTechniques.splice(eqIdx, 1);
            if (game.flags.ascendedTechniques) delete game.flags.ascendedTechniques[tid];
        }
    }

    // Миграция v12→v13: синхронизация sect.rank с реальным рангом
    if (game.sect && typeof game.getSectRankIndex === "function") {
        const realRank = game.getSectRankIndex();
        game.rememberMoonLeadership?.(realRank);
        if (game.sect.rank !== realRank) {
            game.sect.rank = realRank;
        }
    }
    // Миграция v12→v13: восстановить ascendedLocations из completedAdventures
    if (game.completedAdventures) {
        const ascendMap = {
            ascend_spirit_forest: ["spirit_forest", 1],
            ascend_beast_cave: ["beast_cave", 1],
            ascend_forgotten_ruins: ["forgotten_ruins", 1],
            ascend_heavenly_auction: ["heavenly_auction", 1],
            ascend_demon_abyss: ["demon_abyss", 1],
            ascend_immortal_palace: ["immortal_palace", 1],
            ascend2_spirit_forest: ["spirit_forest", 2],
            ascend2_beast_cave: ["beast_cave", 2],
            ascend2_forgotten_ruins: ["forgotten_ruins", 2],
        };
        if (!game.ascendedLocations) game.ascendedLocations = {};
        for (const [advId, [locId, tier]] of Object.entries(ascendMap)) {
            if (game.completedAdventures.includes(advId)) {
                if ((game.ascendedLocations[locId] || 0) < tier) {
                    game.ascendedLocations[locId] = tier;
                }
            }
        }
    }

    // Миграция: добавить техники сект в глобальный массив TECHNIQUES
    if (game.sect) {
        const sect = SECTS.find(s => s.id === game.sect.id);
        if (sect) {
            // Базовая техника секты
            const baseTech = SECT_TECHNIQUES[sect.technique];
            if (baseTech && !TECHNIQUES.find(t => t.id === baseTech.id)) {
                TECHNIQUES.push(baseTech);
            }
            // Демон может уронить текущий ранг, но не забирает выученную технику.
            if (sect.advancedTechnique && (game.sect.rank >= 2 || game.hasTechnique(sect.advancedTechnique))) {
                const advTech = SECT_TECHNIQUES[sect.advancedTechnique];
                if (advTech) {
                    game.recordMirrorLesson(sect.id);
                    if (!TECHNIQUES.find(t => t.id === advTech.id)) {
                        TECHNIQUES.push(advTech);
                    }
                    if (!game.techniques.includes(advTech.id)) {
                        game.techniques.push(advTech.id);
                        // Сохранить существующий уровень если есть
                        if (!game.techLevels[advTech.id]) game.techLevels[advTech.id] = 1;
                    }
                }
            }
        }
    }

    // Техники секты добавляются динамически, поэтому их тиры восстанавливаем
    // только после регистрации. Отсутствующая карта означает исходные тиры.
    game._restoreAscendedTiers(data.techAscendedTiers || {});
    // Лимит известен после восстановления покупок за карму.
    const active = Array.isArray(data.equippedTechniques) ? game.equippedTechniques : game.techniques;
    game.equippedTechniques = [...new Set(active)].slice(0, game.getMaxTechSlots());
    _restoreLogEntries(data.logEntries || []);
    game._checkMilestone(SEASONED_TRAVELER);
    if (game.flags.diedNaturally) game.checkMilestonesById("natural_death");
    game.ensureExpeditionRewardSnapshot();
    if (game.expedition) {
        // Сохранения до автопрактики оставляли в походе медитацию на паузе.
        // Выбранную в старой версии тренировку не переопределяем.
        game.expedition.autoPractice ??= game.currentActivity === "meditation";
        game.syncExpeditionPractice();
    }

    // Старый оплаченный опыт выдаётся после восстановления всех техник и тиров.
    // Новые покупки начисляют XP сразу; сохранённая очередь остаётся миграцией.
    if (typeof game._flushPendingInsightXP === "function") game._flushPendingInsightXP();
    if (typeof game._restoreDiscipleState === "function") game._restoreDiscipleState(game.disciplesState);
    game.syncEarnedDepths();
    game.resumeSectCrisis();
    if (typeof game._restorePauseState === "function") game._restorePauseState(data);

    return true;
}

// === ХРОНИКИ: сохранение/загрузка ===

function _getLogEntries() {
    const log = document.getElementById("event-log");
    if (!log || !log.children) return [];
    const entries = [];
    const children = log.children;
    const start = Math.max(0, children.length - 50);
    for (let i = start; i < children.length; i++) {
        const el = children[i];
        entries.push({
            text: el.dataset.text || el.textContent,
            type: el.className.split(/\s+/).find(name => name.startsWith("log-") && name !== "log-entry")?.slice(4) || "system",
            worldYear: el.dataset.worldYear || "",
            charAge: el.dataset.charAge || "",
            ...(el.dataset.important != null && { important:el.dataset.important === "1" }),
            ...(el.dataset.trip && { trip:el.dataset.trip, tripName:el.dataset.tripName }),
            ...(el.dataset.breakTrip === "1" && { breakTrip:true })
        });
    }
    return entries;
}

function _restoreLogEntries(entries) {
    const log = document.getElementById("event-log");
    if (!log) return;
    log.innerHTML = "";
    for (const e of entries) {
        const el = document.createElement("div");
        const type = e.type || "system";
        el.className = `log-entry log-${type}`;
        el.dataset.worldYear = e.worldYear;
        el.dataset.charAge = e.charAge;
        el.dataset.text = e.text;
        _setLogMetadata(el, e);
        el.textContent = `[${_getLogTimeLabel(e)}] ${e.text}`;
        if (type.startsWith("lore-") && typeof decorateLoreLog === "function") decorateLoreLog(el, type);
        log.appendChild(el);
    }
    window.refreshLogPreview?.();
    if (typeof _scrollLogToBottom === "function") _scrollLogToBottom();
    else log.scrollTop = log.scrollHeight;
}

async function _copySaveText(json, message) {
    try {
        await navigator.clipboard.writeText(json);
        addLog(message, "system");
    } catch {
        // При запуске из файла браузер может не предоставить Clipboard API.
        prompt("Скопируйте текст ниже:", json);
    }
}

function exportSave() {
    return _copySaveText(JSON.stringify(getSaveableState()), "Сохранение скопировано в буфер обмена.");
}

function exportDetailedSave() {
    const save = getSaveableState();
    // Убрать logEntries — занимает много места и не нужен для анализа
    delete save.logEntries;

    // Добавить computed-данные
    const realm = REALMS[game.realmIndex];
    const root = game.spiritualRoot;
    const rank = game.getCurrentSectRank();
    const nextRank = game.getNextSectRank();
    const sect = game.sect ? SECTS.find(s => s.id === game.sect.id) : null;
    const era = game.getCurrentEra();
    const bodyPerks = game.getActiveBodyPerks();
    const body = game.getBodyProfile(game.prestige.lastBody || "peasant");
    // Прогноз в игровых секундах при непрерывной обычной медитации.
    // Ускорение меняет длительность секунды на часах игрока, но не число тиков за год.
    const qiNeeded = game.qiNeeded();
    const meditationQiPerSec = game.getMeditationQiPerSec();
    const qiLeft = Math.max(0, qiNeeded - game.qi);
    const secsToQiFull = qiLeft / meditationQiPerSec;
    const yearsToQiFull = secsToQiFull / GAME_SECONDS_PER_YEAR;
    const needsQi = Number.isFinite(qiNeeded) && qiLeft > 0;

    save._computed = {
        // --- Персонаж ---
        characterAge: game.characterAge(),
        maxAge: game.maxAge(),
        realmName: realm ? realm.name : "?",
        subLevelName: SUB_LEVEL_NAMES[game.subLevel - 1],
        rootName: root ? root.name : "нет",
        rootTier: root ? root.tier : "нет",
        rootElements: root && root.elements ? root.elements : [],
        rootQiMultiplier: root ? root.qiMultiplier : 1,
        bodyName: body ? body.name : "?",
        bodyId: game.prestige.lastBody || "peasant",

        // --- Ци ---
        qiPerSec: game.qiPerSec(),
        meditationQiPerSec,
        qiNeeded,
        qiPct: qiNeeded === Infinity ? 0 : Math.round(game.qi / qiNeeded * 10000) / 100,
        spiritMult: game.getSpiritMultiplier(),
        qiUpgradeMult: game.getQiUpgradeMultiplier(),
        karmaChoices: game.flags.karmaChoices || null,
        pendingKarmaChoices: game.pendingRebirth ? game.getPendingKarmaChoices() : null,
        strengthMult: game.getStrengthMultiplier(),
        qiMultiplier: game.getQiMultiplier(),
        techQiMult: game.getTechQiMultiplier(),
        karmaQiMult: game.getKarmaQiMultiplier(),
        elementalMult: game.getElementalMultiplier(),
        formationQiMult: 1 + game.getFormationBonus("qi"),
        artifactQiMult: 1 + game.getArtifactBonus("qi") * 0.01,
        sectQiMult: 1 + game.getSectBonus("qi"),

        // --- Бой ---
        combatPower: game.getCombatPower(),
        artifactStrength: game.getArtifactBonus("strength"),
        artifactCombatPower: game.getArtifactBonus("combatPower"),
        techCombatMult: 1 + game.getTechBonus("combatPower"),
        sectCombatMult: 1 + game.getSectBonus("combatPower"),

        // --- Дао ---
        daoProgress: game.daoProgress || 0,
        daoLevel: game.daoLevel || 0,
        daoNeeded: typeof game.daoNeeded === "function" ? game.daoNeeded() : 0,
        daoPct: typeof game.daoNeeded === "function" && game.daoNeeded() > 0 ? Math.round((game.daoProgress || 0) / game.daoNeeded() * 10000) / 100 : 0,
        daoPath: sect ? (sect.daoPath || "нет") : "нет",
        daoName: sect ? (sect.daoName || "нет") : "нет",
        daoActivity: sect ? (sect.daoActivity || "нет") : "нет",
        daoLevelsAll: game.prestige.daoLevels || {},
        daoMemoryLimit: game.getDaoMemoryLimit(),
        daoTrainingPerYear: game.getDaoTrainingPerYear(),
        jadePreparation: game.getJadePreparation(),
        bodyLegacy: game.bodyLegacy,
        hiddenTechMemory: game.prestige.hiddenTechMemory,
        unlockedFormations: game.prestige.unlockedFormations || [],

        // --- Прорыв ---
        breakthroughChance: Math.round(game.getBreakthroughChance() * 10000) / 100,
        demonChance: Math.round(game.getEffectiveDemonChance() * 10000) / 100,
        techBreakthroughBonus: game.getTechBonus("breakthroughBonus"),
        artifactBreakthroughBonus: game.getArtifactBonus("breakthroughBonus") * 0.01,
        sectBreakthroughBonus: game.getSectBonus("breakthroughBonus"),
        formationBreakthroughBonus: game.getFormationBonus("breakthroughBonus"),
        qiRetention: game.getQiRetentionOnFailure(),
        daoRetention: game.getQiRetention(),
        ironBodyCharge: game.getIronBodyCharge(),
        breathingBoost: game.isBreathingBoostActive(),
        stoneMeditation: game.isStoneMeditationActive(),

        // --- Статы ---
        statXpPerTick_strength: game.statXpPerTick("strength"),
        statXpPerTick_spirit: game.statXpPerTick("spirit"),
        statXpPerTick_luck: game.statXpPerTick("luck"),
        statXpNeeded_strength: game.statXpNeeded("strength"),
        statXpNeeded_spirit: game.statXpNeeded("spirit"),
        statXpNeeded_luck: game.statXpNeeded("luck"),
        totalLuck: game.luck + game.getFormationBonus("luck") + game.getArtifactBonus("luck"),

        // --- Техники (развёрнутые) ---
        techSlots: `${game.equippedTechniques.length}/${game.getMaxTechSlots()}`,
        techniquesDetail: game.techniques.map(tid => {
            const t = TECHNIQUES.find(x => x.id === tid);
            if (!t) return { id: tid, error: "not found" };
            return {
                id: tid,
                name: t.name,
                tier: t.tier,
                equipped: game.isTechEquipped(tid),
                level: game.techLevels[tid] || 1,
                maxLevel: t.maxLevel,
                xp: game.techXP[tid] || 0,
                xpNeeded: game.techXpNeeded(tid),
                xpPerTick: game.isTechEquipped(tid) ? game.techXpPerTick(tid) : 0,
                effects: game.getTechniqueEffects(t),
                element: t.element || null
            };
        }),

        // --- Артефакты (развёрнутые) ---
        equippedDetail: Object.entries(game.equippedArtifacts).map(([slot, art]) => {
            if (!art) return { slot, empty: true };
            return {
                slot,
                name: art.name,
                tier: art.tier,
                enhance: art.enhance || 0,
                transcend: art.transcend || 0,
                effects: art.effects,
                enhanceMult: Math.pow(1.2, art.enhance || 0) * (typeof TRANSCEND_MULTS !== "undefined" ? (TRANSCEND_MULTS[art.transcend || 0] || 1) : 1)
            };
        }),

        // --- Формации (активные) ---
        activeFormations: (game.selectedFormations || []).map(fid => {
            const f = CULT_FORMATIONS.find(x => x.id === fid);
            if (!f) return { id: fid, error: "not found" };
            const level = game.formations[fid] || 0;
            const daoCap = f.sect ? (game.daoLevel || 0) : f.maxLevel;
            return {
                id: fid,
                name: f.name,
                effectKey: f.effectKey,
                level: level,
                maxLevel: f.maxLevel,
                daoCap: daoCap,
                effectiveMax: Math.min(f.maxLevel, daoCap),
                sect: f.sect || null,
                activeLevel: game.getActiveFormationLevel(f),
                totalBonus: game.getFormationEffect(f, game.getActiveFormationLevel(f))
            };
        }),

        // --- Секта ---
        sectName: sect ? sect.name : "нет",
        sectRankName: rank ? rank.name : "нет",
        sectRankMult: rank ? rank.bonusMult : 0,
        sectContribution: game.sect ? game.sect.contribution : 0,
        sectNextRank: nextRank ? { name: nextRank.name, contribution: nextRank.contribution } : null,
        sectTechniqueElementMatch: !!(sect && sect.element && root?.elements?.includes(sect.element)),

        // --- Эпоха и мир ---
        eraName: era ? era.name : "?",
        eraQiMult: era ? era.qiMultiplier : 1,
        eraDangerWeight: era ? era.dangerWeight : 1,
        eraRewardWeight: era ? era.rewardWeight : 1,
        worldEventName: game.worldEvent ? game.worldEvent.name : "нет",

        // --- Перки тела ---
        bodyPerks: bodyPerks,

        // --- Скорость ---
        speedMultiplier: game.getSpeedMultiplier(),
        debugSpeed: game.debugSpeed,

        // --- Пейсинг (время до ключевых событий) ---
        pacing: (() => {
            const btChance = game.getBreakthroughChance();
            // Среднее число попыток = 1/chance, каждая попытка = накопить ци заново
            const avgAttempts = btChance > 0 ? Math.ceil(1 / btChance) : Infinity;
            const secsPerAttempt = Math.ceil(qiNeeded / meditationQiPerSec);

            const statPacing = {};
            for (const stat of ["strength", "spirit", "luck"]) {
                const xpLeft = game.statXpNeeded(stat) - (game.activityXP[stat] || 0);
                const xpTick = game.statXpPerTick(stat);
                statPacing[stat] = {
                    level: game[stat],
                    xpLeft: Math.max(0, Math.round(xpLeft * 100) / 100),
                    secsToNextLevel: xpTick > 0 ? Math.ceil(Math.max(0, xpLeft) / xpTick) : Infinity,
                    secsToNextLevel_passive: xpTick > 0 ? Math.ceil(Math.max(0, xpLeft) / (xpTick * 0.15)) : Infinity
                };
            }

            // Дао пейсинг
            const daoNeeded = typeof game.daoNeeded === "function" ? game.daoNeeded() : 0;
            const daoLeft = Math.max(0, daoNeeded - (game.daoProgress || 0));
            const daoPct = daoNeeded > 0 ? Math.round((game.daoProgress || 0) / daoNeeded * 100) : 0;

            return {
                secsToQiFull: Math.ceil(secsToQiFull),
                minsToQiFull: Math.round(secsToQiFull / 60 * 10) / 10,
                yearsToQiFull: Math.ceil(yearsToQiFull),
                breakthroughChancePct: Math.round(btChance * 100 * 100) / 100,
                avgAttemptsToBreakthrough: avgAttempts,
                avgSecsPerBreakthrough: secsPerAttempt * avgAttempts,
                avgMinsPerBreakthrough: Math.round(secsPerAttempt * avgAttempts / 60 * 10) / 10,
                yearsToMaxAge: game.maxAge() === Infinity ? Infinity : game.maxAge() - game.characterAge(),
                daoPct: daoPct,
                daoLeft: Math.floor(daoLeft),
                daoNeeded: daoNeeded,
                stats: statPacing
            };
        })(),

        // --- Прорыв: провалы по реалмам ---
        breakthroughFails: game.flags.breakthroughFails || {},
        pills: { basic: game.pills, refined: game.refinedPills || 0, spiritual: game.spiritualPills || 0, heavenly: game.heavenlyPills || 0 },
        pillBreakthroughBonus: game.flags._pillBreakthroughBonus || 0,
        heavenlyStats: game.prestige.heavenlyStats || {},

        // --- Доход ресурсов ---
        income: (() => {
            const stonePerYear = game._calcStoneIncome();
            const totalSpeed = game.getSpeedMultiplier() * (game.debugSpeed || 1);
            const { yearMs } = game._getTimerIntervals(totalSpeed);
            const yearsPerMinute = 60000 / yearMs;
            return {
                stonesPerYear: stonePerYear,
                stonesPerMinute: Math.round(stonePerYear * yearsPerMinute * 10) / 10,
                yearsPerMinuteRealtime: Math.round(yearsPerMinute * 10) / 10,
                expeditionActive: game.expedition ? {
                    location: game.expedition.locationId,
                    mode: game.expedition.mode,
                    reservedSlots: game.expedition.mode === "hunt" ? 1 : 0,
                    cultivationYears: game.expedition.cultivationReward?.duration,
                    timeLeft: Math.max(0, game.getAdjustedExpeditionDuration() - (game.years - game.expedition.startYear))
                } : null
            };
        })(),

        // --- Инвентарь артефактов (все, не только экипированные) ---
        allArtifacts: (game.artifacts || []).map(art => ({
            id: art.id,
            name: art.name,
            slot: art.slot,
            tier: art.tier,
            enhance: art.enhance || 0,
            transcend: art.transcend || 0,
            effects: art.effects,
            equipped: Object.values(game.equippedArtifacts).some(eq => eq && eq.id === art.id)
        })),

        // --- Вознесение царств ---
        expeditionPractice: {
            completedAllLives: SEASONED_TRAVELER.progress(game),
            required: SEASONED_TRAVELER.target,
            unlocked: game.hasExpeditionPractice()
        },
        expeditions: (() => {
            const result = {};
            for (const loc of LOCATIONS) {
                const completions = (game.expeditionCompletions || {})[loc.id] || 0;
                const ascTier = (game.ascendedLocations || {})[loc.id] || 0;
                if (completions > 0 || ascTier > 0) {
                    const nextId = (ascTier === 0 ? "ascend_" : "ascend2_") + loc.id;
                    const hasNext = ascTier < 2 && ADVENTURES.some(adv => adv.id === nextId);
                    const required = hasNext ? game.getLocationAscensionRequirement(loc.id, ascTier + 1) : null;
                    const earned = game.adventureRumors.some(adv => adv.id === nextId)
                        || game.activeAdventures.some(adv => adv.id === nextId);
                    result[loc.id] = {
                        name: game.getLocationName(loc.id),
                        completions: completions,
                        ascendTier: ascTier,
                        entryCostMult: Math.min(3, ascTier + 1),
                        rewardMult: game.getExpeditionRewardMultipliers(loc).ascend,
                        nextAscend: hasNext ? `${completions}/${required}` : ascTier ? "макс" : "нет",
                        trialUnlocked: hasNext && (earned || completions >= required)
                    };
                }
            }
            return result;
        })(),

        // --- Дао скорость ---
        daoSpeedMult: typeof game.getDaoSpeedMultiplier === "function" ? game.getDaoSpeedMultiplier() : 1,

        // --- Мастерство техник (techXpSpeed) ---
        techXpSpeedTotal: (() => {
            const form = game.getFormationBonus("techXpSpeed");
            const sect = game.getSectBonus("techXpSpeed");
            const art = game.getArtifactBonus("techXpSpeed") * 0.01;
            const tech = game.getTechBonus("techXpSpeed");
            return { formation: form, sect: sect, artifact: art, technique: tech, total: form + sect + art + tech };
        })(),

        // --- Приключения ---
        adventureStats: {
            totalAdventures: game.prestige.totalAdventures || 0,
            completedThisLife: (game.completedAdventures || []).length,
            activeRumors: game.adventureRumors.length,
            activeAdventures: game.activeAdventures.length
        },

        // --- Стоимости (что можно купить прямо сейчас) ---
        costs: (() => {
            const costs = {};
            // Формации
            costs.formations = (game.selectedFormations || []).map(fid => {
                const f = CULT_FORMATIONS.find(x => x.id === fid);
                if (!f) return null;
                const lvl = game.formations[fid] || 0;
                return lvl < f.maxLevel ? { name: f.name, nextLevelCost: game.getFormationUpgradeCost(fid), currentLevel: lvl } : null;
            }).filter(Boolean);
            // Заточка экипированных
            costs.enhance = Object.entries(game.equippedArtifacts).map(([slot, art]) => {
                if (!art) return null;
                const lvl = art.enhance || 0;
                const chance = typeof game.getEnhanceChance === "function" ? Math.round(game.getEnhanceChance(art) * 100) + "%" : "?";
                return { slot, name: art.name, enhance: lvl, nextChance: chance, failstacks: game.enhanceFailstacks };
            }).filter(Boolean);
            // Страховка прорыва
            costs.breakthroughInsurance = 50 + game.realmIndex * 20;
            // Свиток озарения
            costs.insightScroll = typeof game.getInsightCost === "function" ? game.getInsightCost() : "?";
            return costs;
        })(),

        // --- Долголетие ---
        lifespan: (() => {
            const techLifespan = game.getTechBonus("lifespan");
            const artLifespan = game.getArtifactBonus("lifespan") * 0.01;
            return {
                baseMaxAge: REALMS[game.realmIndex] ? REALMS[game.realmIndex].maxAge : "?",
                techBonus: techLifespan,
                artifactBonus: artLifespan,
                totalBonus: techLifespan + artLifespan,
                effectiveMaxAge: game.maxAge()
            };
        })(),

        // --- Удержание ци (разбивка) ---
        qiRetentionBreakdown: (() => {
            const tech = game.getTechBonus("qiRetention");
            const art = game.getArtifactBonus("qiRetention") * 0.01;
            const sect = game.getSectBonus("qiRetention");
            const body = (game.getActiveBodyPerks().retention || 0);
            const total = game.getQiRetentionOnFailure();
            return { technique: tech, artifact: art, sect, body, ironBody: total - game.getQiRetention(), total };
        })(),

        // --- Карма ---
        karma: {
            current: game.prestige.karma,
            totalSpent: typeof game._getTotalKarmaSpent === "function" ? game._getTotalKarmaSpent() : 0,
            totalEver: game.prestige.karma + (typeof game._getTotalKarmaSpent === "function" ? game._getTotalKarmaSpent() : 0),
            karmaPreview: typeof game.calculateKarma === "function" ? game.calculateKarma(false) : 0,
            karmaPreviewNatural: typeof game.calculateKarma === "function" ? game.calculateKarma(true) : 0,
            upgrades: game.prestige.karmaUpgrades || {},
            bodyAscensions: game.prestige.bodyAscensions || {}
        },

        // --- Экспедиция: опасность ---
        expeditionDanger: (() => {
            if (!game.expedition) return null;
            const loc = LOCATIONS.find(l => l.id === game.expedition.locationId);
            if (!loc) return null;
            const timeLeft = game.getExpeditionTimeLeft();
            const risk = game.getExpeditionRisk(loc, timeLeft);
            return {
                dangerLevel: game.getEffectiveDangerLevel(loc),
                combatPower: game.getCombatPower(),
                failChancePerYear: risk.annual,
                failChanceRemaining: risk.total,
                duration: game.getAdjustedExpeditionDuration(),
                timeLeft
            };
        })(),

        // --- Мировое событие ---
        worldEventDetail: game.worldEvent ? {
            name: game.worldEvent.name,
            yearsLeft: Math.max(0, (game.worldEvent.startYear + game.worldEvent.duration) - game.years),
            modifiers: game.worldEvent.modifiers
        } : null,

        // --- Элементальный резонанс ---
        elementalResonance: (() => {
            if (!game.spiritualRoot || !game.spiritualRoot.elements || game.spiritualRoot.elements.length === 0) return { count: 0, techs: [] };
            const matching = (game.equippedTechniques || []).filter(tid => {
                const t = TECHNIQUES.find(x => x.id === tid);
                return t && t.element && game.spiritualRoot.elements.includes(t.element);
            }).map(tid => {
                const t = TECHNIQUES.find(x => x.id === tid);
                return { id: tid, name: t.name, element: t.element };
            });
            return { count: matching.length, techs: matching };
        })(),

        // --- Bottleneck (что лимитирует прогресс) ---
        bottleneck: (() => {
            const btChance = game.getBreakthroughChance();
            const age = game.characterAge();
            const maxAge = game.maxAge();
            const yearsLeft = maxAge === Infinity ? Infinity : maxAge - age;

            const issues = [];
            if (needsQi && yearsToQiFull > yearsLeft * 0.8) {
                issues.push("LIFESPAN: накопление ци займёт больше 80% оставшегося срока жизни");
            }
            if (btChance < 0.10) {
                issues.push(`LOW_BREAKTHROUGH: шанс прорыва ${Math.round(btChance*100)}% — нужны бонусы`);
            }
            if (game.getEffectiveDemonChance() > 0.30) {
                issues.push(`HIGH_DEMON: шанс демона ${Math.round(game.getEffectiveDemonChance()*100)}%`);
            }
            if (needsQi && meditationQiPerSec < qiNeeded * 0.001) {
                issues.push("SLOW_QI: очень медленный набор ци относительно требования");
            }
            if (game.realmIndex >= 3 && !game.sect) {
                issues.push("NO_SECT: реалм 3+, но нет секты — нет Пути Дао, прорыв реалма заблокирован");
            }
            if (game.realmIndex >= 3 && game.sect && game.subLevel >= SUB_LEVELS) {
                const daoNeeded = typeof game.daoNeeded === "function" ? game.daoNeeded() : 0;
                const daoPct = daoNeeded > 0 ? (game.daoProgress || 0) / daoNeeded : 0;
                if (daoPct < 0.5) {
                    issues.push(`LOW_DAO: постижение Дао ${Math.round(daoPct*100)}% — нужны экспедиции, тренировки, задания`);
                }
            }
            if (game.realmIndex >= 9 && game.prestige.totalRebirths === 0) {
                issues.push("SHOULD_REBIRTH: реалм 9+, но ни одного перерождения");
            }
            if (issues.length === 0) issues.push("OK: прогресс сбалансирован");
            return issues;
        })(),

        // --- Достижения (развёрнутые) ---
        milestonesDetail: (() => {
            const tierCounts = {};
            const catCounts = {};
            const achieved = [];
            const locked = [];

            for (const m of MILESTONES) {
                const t = m.tier || "bronze";
                const c = m.category || "cultivation";
                if (!tierCounts[t]) tierCounts[t] = { done: 0, total: 0 };
                if (!catCounts[c]) catCounts[c] = { done: 0, total: 0 };
                tierCounts[t].total++;
                catCounts[c].total++;

                if (game.milestones.includes(m.id)) {
                    tierCounts[t].done++;
                    catCounts[c].done++;
                    achieved.push({ id: m.id, name: m.name, tier: t, category: c });
                } else {
                    const description = m.unlock ? `${m.description} · ${m.progress(game)}/${m.target}. ${m.unlock}` : m.description;
                    locked.push({ id: m.id, name: m.name, tier: t, category: c, description });
                }
            }

            return {
                total: MILESTONES.length,
                achieved: achieved.length,
                byTier: tierCounts,
                byCategory: catCounts,
                achievedList: achieved,
                lockedList: locked
            };
        })()
    };

    return _copySaveText(JSON.stringify(save, null, 2), "Подробный отчёт скопирован в буфер обмена.");
}

// Не требуем новых полей от старых версий, но проверяем форму переданных данных
// до миграций, регистрации техник секты и смены таймеров.
function _validateImportedSave(data) {
    const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
    const text = value => typeof value === "string";
    const id = value => text(value) && /^[a-zA-Z0-9_-]+$/.test(value);
    const count = value => Number.isSafeInteger(value) && value >= 0;
    const amount = value => Number.isFinite(value) && value >= 0;
    const list = (items, valid) => Array.isArray(items) && items.every(valid);
    const map = (obj, valid) => record(obj) && Object.values(obj).every(valid);
    const check = (valid, field) => {
        if (!valid) throw new Error(`Некорректное поле «${field}».`);
    };
    check(record(data) && count(data.realmIndex) && data.realmIndex < REALMS.length, "realmIndex");
    check(text(data.name) && data.name.trim().length > 0, "name");
    check(count(data.years), "years");
    check(count(data.birthYear) && data.birthYear <= data.years, "birthYear");
    check(amount(data.stones), "stones");
    check(count(data.subLevel) && data.subLevel >= 1 && data.subLevel <= SUB_LEVEL_NAMES.length, "subLevel");
    for (const key of ["totalBreakthroughs", "daoLevel", "totalMeditations", "meditationYears"]) {
        if (key in data) check(count(data[key]), key);
    }
    for (const key of ["qi", "daoProgress", "strength", "spirit", "luck", "pills", "daoEssence",
        "artifactDust", "refinedPills", "spiritualPills", "heavenlyPills", "daoScrolls", "enhanceFailstacks"]) {
        if (key in data) check(amount(data[key]), key);
    }
    for (const key of ["gameOver", "paused", "_autoAscendEnabled", "_autoExpeditionEnabled", "_autoRefineEnabled"]) {
        if (key in data) check(typeof data[key] === "boolean", key);
    }
    for (const key of ["techniques", "equippedTechniques", "milestones", "completedAdventures", "selectedFormations"]) {
        if (key in data) check(list(data[key], id), key);
    }
    for (const key of ["flags", "prestige", "equippedArtifacts", "spiritualRoot", "sect", "expedition", "worldEvent",
        "pendingRebirth", "disciplesState", "adventureDiscovery", "practicePlan", "pausedTimerProgress"]) {
        if (data[key] != null) check(record(data[key]), key);
    }
    if (data.expeditionCompletions != null) {
        check(map(data.expeditionCompletions, count)
            && count(Object.values(data.expeditionCompletions).reduce((sum, n) => sum + n, 0)), "expeditionCompletions");
    }
    for (const key of ["activityXP", "techLevels", "techXP", "formations", "_pendingInsightXP"]) {
        if (data[key] != null) check(map(data[key], amount), key);
    }
    if ("adventureRumors" in data) check(list(data.adventureRumors, item => record(item)
        && text(item.id) && count(item.appearedYear)), "adventureRumors");
    if ("activeAdventures" in data) check(list(data.activeAdventures, item => record(item)
        && count(item.currentStep) && ADVENTURES.some(adv => adv.id === item.id && adv.steps[item.currentStep])
        && record(item.flags) && Array.isArray(item.completedSteps)
        && count(item.stepStartYear) && amount(item.stepDuration) && typeof item.awaitingChoice === "boolean")
        && data.activeAdventures.length <= 1, "activeAdventures");
    if (data.sect) check(SECTS.some(sect => sect.id === data.sect.id) && amount(data.sect.contribution), "sect");
    if (data.spiritualRoot) check(amount(data.spiritualRoot.qiMultiplier) && list(data.spiritualRoot.elements, text), "spiritualRoot");
    if (data.worldEvent) check(count(data.worldEvent.startYear) && amount(data.worldEvent.duration)
        && map(data.worldEvent.modifiers, Number.isFinite), "worldEvent");
    if ("currentActivity" in data) check(["meditation", "body", "dao", "fate"].includes(data.currentActivity), "currentActivity");
    if (data.practicePlan) check(typeof data.practicePlan.enabled === "boolean"
        && ["strength", "spirit", "luck"].includes(data.practicePlan.stat)
        && count(data.practicePlan.target) && data.practicePlan.target >= 1 && data.practicePlan.target <= 10000, "practicePlan");
    const validMode = (mode, loc) => mode === "regular" || (mode === "hunt" && loc === CRIMSON_HUNT.locationId);
    if ("_lastExpeditionMode" in data) check(validMode(data._lastExpeditionMode, data._lastExpeditionId), "_lastExpeditionMode");
    if (data.expedition) {
        const trip = data.expedition;
        if ("adventurePausedAt" in trip) check(count(trip.adventurePausedAt)
            && trip.adventurePausedAt <= data.years, "expedition.adventurePausedAt");
        if ("entry" in trip) check(record(trip.entry) && count(trip.entry.cost)
            && count(trip.entry.credit) && trip.entry.credit <= 30, "expedition.entry");
        check(LOCATIONS.some(loc => loc.id === trip.locationId) && count(trip.startYear)
            && (!("mode" in trip) || validMode(trip.mode, trip.locationId))
            && (!("travelDuration" in trip) || (count(trip.travelDuration) && trip.travelDuration >= 10))
            && (!("autoPractice" in trip) || typeof trip.autoPractice === "boolean"), "expedition");
        // Орден нужен при отправлении. Позже герой вправе уйти в другую школу.
        if (trip.mode === "hunt") {
            check(trip.travelDuration > 10 && trip.travelDuration <= CRIMSON_HUNT.duration
                && count(trip.huntDepth) && trip.huntDepth <= 2
                && (data.artifacts?.length ?? 0) < ARTIFACT_MAX_INVENTORY, "expedition.hunt");
        }
    }
    if (data.sectMissions) check(list(data.sectMissions, item => item === null || record(item)), "sectMissions");
    if (data.artifacts) check(list(data.artifacts, art => record(art) && id(art.id) && text(art.name) && !art.name.includes("<")
        && ARTIFACT_SLOTS.includes(art.slot) && Object.hasOwn(ARTIFACT_TIERS, art.tier) && map(art.effects, Number.isFinite)
        && Object.keys(art.effects).every(id)
        && ["enhance", "transcend", "investedEssence", "investedDust"].every(key => !(key in art) || amount(art[key]))), "artifacts");
    if (data.artifacts) check(new Set(data.artifacts.map(art => art.id)).size === data.artifacts.length, "artifacts.id");
    const logType = type => type == null || (id(type) &&
        (!type.startsWith("lore-") || type === "lore-observation" || loreLogKey(type)));
    if (data.logEntries) check(list(data.logEntries, entry => record(entry) && text(entry.text)
        && logType(entry.type)
        && (!("important" in entry) || typeof entry.important === "boolean")
        && (!("breakTrip" in entry) || typeof entry.breakTrip === "boolean")
        && (!("trip" in entry) || (text(entry.trip) && entry.trip.length <= 120))
        && (!("tripName" in entry) || (text(entry.tripName) && entry.tripName.length <= 160))), "logEntries");
    if (data.ascendedLocations) check(map(data.ascendedLocations, tier => count(tier) && tier <= 2), "ascendedLocations");
    if (data.techAscendedTiers) check(map(data.techAscendedTiers, tier => text(tier) && Object.hasOwn(TIER_ORDER, tier)), "techAscendedTiers");
    const prestige = data.prestige || {};
    const flags = data.flags || {};
    const validChoices = (choices, records) => record(choices)
        && Object.keys(choices).every(key => ["flow", "focus", "school"].includes(key))
        && (!("flow" in choices) || ["even", "dao"].includes(choices.flow))
        && (!("focus" in choices) || ["even", "strength", "spirit", "luck"].includes(choices.focus))
        && (!("school" in choices) || choices.school === "" || (records?.[choices.school] > 0
            && SECTS.some(s => s.id === choices.school) && prestige.karmaUpgrades?.daoCall >= 1));
    if ("karmaChoices" in flags) check(validChoices(flags.karmaChoices, data.daoMemoryRecords), "flags.karmaChoices");
    if (data.pendingRebirth && "karmaChoices" in data.pendingRebirth)
        check(validChoices(data.pendingRebirth.karmaChoices, prestige.daoLevels), "pendingRebirth.karmaChoices");
    if ("bookPage" in flags) {
        const page = flags.bookPage;
        const tech = TECHNIQUES.find(t => t.id === page?.id);
        const body = REBIRTH_BODIES.find(b => b.id === prestige.lastBody);
        check(record(page) && typeof page.improved === "boolean" && prestige.karmaUpgrades?.pastLifeBook >= 1
            && tech && !["sect", "body", "adventure"].includes(tech.source) && !body?.startTechniques?.includes(page.id)
            && (!page.improved || (prestige.karmaUpgrades.pastLifeBook >= 2 &&
                TECH_ASCEND_TABLE.some(t => t.from === TECHNIQUES_ORIGINAL_TIERS[page.id]))), "flags.bookPage");
    }
    const selectedFormation = key => data.selectedFormations?.includes(key) && CULT_FORMATIONS.some(f => f.id === key);
    if ("formationSpent" in flags) check(map(flags.formationSpent, count)
        && Object.keys(flags.formationSpent).every(selectedFormation), "flags.formationSpent");
    if ("formationCredit" in flags) {
        const credit = flags.formationCredit;
        check(record(credit) && selectedFormation(credit.id) && count(credit.remaining) && credit.remaining > 0
            && flags.formationRespecUsed === true && prestige.karmaUpgrades?.formationRespec >= 2, "flags.formationCredit");
    }
    if ("betrayedSect" in flags || "betrayedSectId" in flags || "leftSectYear" in flags) {
        check(flags.betrayedSect === true && SECTS.some(s => s.id === flags.betrayedSectId)
            && data.sect?.id !== flags.betrayedSectId && count(flags.leftSectYear)
            && flags.leftSectYear >= data.birthYear && flags.leftSectYear <= data.years, "flags.betrayedSect");
    }
    if ("secondBreathGranted" in flags) check(flags.secondBreathGranted === true, "flags.secondBreathGranted");
    const breathItem = (data.artifacts || []).find(a => a.id === "second_breath");
    for (const art of data.artifacts || []) {
        if (art !== breathItem && !("secondBreath" in art)) continue;
        check(art === breathItem && flags.secondBreathGranted && art.secondBreath === true
            && art.slot === "treasure" && art.tier === "epic" && !Object.keys(art.effects).length
            && !art.enhance && !art.transcend && !art.investedEssence && !art.investedDust, "artifacts.secondBreath");
    }
    for (const [slot, art] of Object.entries(data.equippedArtifacts || {})) {
        if (art?.id === "second_breath" || art?.secondBreath)
            check(breathItem && slot === "treasure" && art.id === breathItem.id, "equippedArtifacts.secondBreath");
    }
    if ("secondBreath" in flags) {
        const b = flags.secondBreath;
        check(!breathItem && flags.secondBreathGranted && record(b) && text(b.variant)
            && Object.hasOwn(SECOND_BREATH_YEARS, b.variant)
            && count(b.started) && b.started >= data.birthYear && b.started <= data.years
            && count(b.origin) && b.origin % SUB_LEVELS === 0 && count(b.highest) && count(b.target)
            && b.origin < b.target && b.target < REALMS.length * SUB_LEVELS
            && b.origin <= b.highest && b.highest <= b.target
            && (b.variant === "adaptive" || b.highest === b.origin)
            && count(b.until) && b.until > data.years
            && b.until === b.started + SECOND_BREATH_YEARS[b.variant] + (b.highest - b.origin) * 50,
            "flags.secondBreath");
    }
    if ("coreTechniqueChoice" in flags) {
        check(CORE_TECHNIQUES.includes(flags.coreTechniqueChoice)
            && data.techniques?.includes(flags.coreTechniqueChoice), "flags.coreTechniqueChoice");
    }
    if ("attemptedBreakthrough" in flags) check(typeof flags.attemptedBreakthrough === "boolean", "flags.attemptedBreakthrough");
    if ("ironBodyShare" in flags) check(amount(flags.ironBodyShare) && flags.ironBodyShare <= 1, "flags.ironBodyShare");
    if ("spring" in prestige) {
        const spring = prestige.spring;
        const known = ["seed", ...SPRING_STAGES.flatMap(s => s.marks)];
        const life = (prestige.totalRebirths || 0) + 1;
        check(record(spring) && record(spring.marks) && Object.entries(spring.marks).every(([key, mark]) =>
            known.includes(key) && record(mark) && count(mark.year) && mark.year <= data.years
            && count(mark.life) && mark.life >= 1 && mark.life <= life), "prestige.spring.marks");
        const { seed, home } = spring.marks;
        const completed = completedSpringStages(spring.marks);
        if ("blockedStages" in spring) {
            const list = spring.blockedStages;
            check(Array.isArray(list) && list.length > 0 && list.every((n,i) =>
                count(n) && n > (i ? list[i-1] : 0) && n <= completed), "prestige.spring.blockedStages");
        }
        if (flags.betrayedSect) {
            // Поступок в самом году ухода мог предшествовать уходу.
            let afterBetrayal = false;
            for (let i=0; i<completed; i++) {
                afterBetrayal ||= SPRING_STAGES[i].marks.some(key => {
                    const mark = spring.marks[key];
                    return mark.life === life && mark.year > flags.leftSectYear;
                });
                if (afterBetrayal) check(spring.blockedStages?.includes(i + 1), "prestige.spring.blockedStages");
            }
        }
        const interval = spring.interval;
        if (seed?.life < life || "interval" in spring || home) {
            check(seed && seed.life < life && record(interval) && count(interval.end) && count(interval.birth)
                && interval.end >= seed.year && interval.birth > interval.end && interval.birth <= data.birthYear,
                "prestige.spring.interval");
        }
        if (home) check(home.life > seed.life && home.year >= interval.birth, "prestige.spring.home");
    }
    if ("lore" in prestige) {
        const lore = prestige.lore;
        const life = (prestige.totalRebirths ?? 0) + 1;
        const dated = item => record(item) && count(item.year) && item.year <= data.years
            && count(item.life) && item.life >= 1 && item.life <= life;
        check(record(lore) && Object.keys(lore).every(key => Object.hasOwn(LORE_BOOKS, key)), "prestige.lore");
        for (const [section, state] of Object.entries(lore)) {
            const book = LORE_BOOKS[section];
            const path = `prestige.lore.${section}`;
            check(record(state) && count(state.visits) && count(state.free) && state.free <= state.visits
                && Object.keys(state).every(k => ["visits", "free", "found", "additions", "seen"].includes(k)), path);
            const known = {
                found: key => Object.hasOwn(book.findings, key),
                additions: key => Object.hasOwn(book.additions, key),
                seen: key => book.observations.some(item => item.id === key)
            };
            for (const [group, accepts] of Object.entries(known)) {
                const items = state[group];
                check(record(items), `${path}.${group}`);
                for (const [key, item] of Object.entries(items)) {
                    const planted = group === "additions" && key === "entrusted";
                    check(accepts(key) && dated(item) && Object.keys(item).every(field =>
                        field === "year" || field === "life" || (planted && field === "knewLan"))
                        && (!planted || typeof item.knewLan === "boolean"), `${path}.${group}`);
                }
            }
            if (section !== "forest") {
                for (const [key, item] of Object.entries(state.additions)) {
                    const base = state.found[book.additions[key].target];
                    check(base && base.year <= item.year && base.life <= item.life, `${path}.additions`);
                }
            }
        }
        const { entrusted, home } = lore.forest?.additions || {};
        const marks = prestige.spring?.marks;
        if (entrusted) {
            const hat = lore.forest.found.hat;
            check(marks?.seed?.life === entrusted.life && marks.seed.year === entrusted.year
                && (!entrusted.knewLan || (hat?.life === entrusted.life && hat.year <= entrusted.year)),
                "prestige.lore.forest.entrusted");
        }
        if (home) check(marks?.home && home.life > marks.seed.life && home.life <= marks.home.life
            && home.year >= prestige.spring.interval.birth && home.year <= marks.home.year, "prestige.lore.forest.home");
    }
    if ("loreUnread" in prestige) {
        const unread = prestige.loreUnread;
        check(list(unread, type => {
            const pos = loreLogKey(type);
            const book = pos && prestige.lore?.[pos.region];
            return book && (Object.hasOwn(book.found, pos.key) || Object.hasOwn(book.additions, pos.key));
        }) && new Set(unread).size === unread.length, "prestige.loreUnread");
    }
    if ("personalHistory" in prestige) check(list(prestige.personalHistory, e => record(e)
        && count(e.year) && e.year <= data.years && count(e.life) && e.life >= 1
        && e.life <= (prestige.totalRebirths ?? 0) + 1 && id(e.kind) && text(e.text) && e.text.length <= 2000)
        && prestige.personalHistory.length <= 200, "prestige.personalHistory");
    if ("personalAges" in flags) check(record(flags.personalAges)
        && list(flags.personalAges.ages, count) && list(flags.personalAges.memories, id), "flags.personalAges");
    if ("springBody" in flags) check(typeof flags.springBody === "boolean" && (!flags.springBody ||
        (prestige.lastBody === "peasant" && completedSpringStages(prestige.spring?.marks) > 0
            && !prestige.spring.blockedStages?.includes(1))), "flags.springBody");
    if ("springAbyssCarry" in flags) check(count(flags.springAbyssCarry)
        && flags.springAbyssCarry <= 5, "flags.springAbyssCarry");
    if ("springMemory" in flags) check(record(flags.springMemory)
        && Object.entries(flags.springMemory).every(([key, item]) => /^\d+$/.test(key) && +key >= 3 && +key < REALMS.length
            && record(item) && count(item.highest) && item.highest >= 1 && item.highest <= SUB_LEVELS
            && count(item.falls) && item.falls >= 1 && item.falls < SUB_LEVELS), "flags.springMemory");
    for (const key of ["moonRuins", "moonAbyss", "moonSalvaged"]) {
        if (key in flags) check(data.sect?.id === "moon_lake" && count(flags[key]) && flags[key] <= 3, "flags." + key);
    }
    for (const key of ["moonTempered", "moonAscended"]) {
        if (key in flags) check(data.sect?.id === "moon_lake" && flags[key] === true, "flags." + key);
    }
    for (const key of ["moonSealed", "moonStock"]) {
        if (!(key in flags)) continue;
        const sealed = key === "moonSealed";
        const seen = new Map();
        let slots = 0;
        check((!sealed || data.sect?.id === "moon_lake") && list(flags[key], batch => {
            if (!record(batch) || !id(batch.id) || !Object.hasOwn(MOON_BATCHES, batch.id)
                || !count(batch.count) || !batch.count || (!sealed && batch.id === "breath")) return false;
            const recipe = MOON_BATCHES[batch.id];
            if (batch.count > recipe.count || (sealed && batch.count !== recipe.count)) return false;
            slots += recipe.slots;
            seen.set(batch.id, 1 + (seen.get(batch.id) || 0));
            if (seen.get(batch.id) > recipe.limit) return false;
            if (batch.id !== "ascend") return !("techId" in batch);
            return id(batch.techId) && (TECHNIQUES.some(t => t.id === batch.techId)
                || Object.values(SECT_TECHNIQUES).some(t => t.id === batch.techId));
        }) && (!sealed || slots <= MOON_CAPACITY.at(-1)), "flags." + key);
    }
    if ("moonReserve" in flags) {
        const native = data.sect?.id === "moon_lake";
        const mirrored = data.sect?.id === "hidden_hermit" && flags.mirrorChoice === "moon_lake";
        check((native || mirrored) && list(flags.moonReserve, type => type === "return" || (native && type === "soul"))
            && flags.moonReserve.length <= (native ? 2 : 1), "flags.moonReserve");
    }
    if ("moonReadyYear" in flags) check(count(flags.moonReadyYear)
        && flags.moonReadyYear <= data.years + 100, "flags.moonReadyYear");
    if ("fullMoonUses" in flags) check(count(flags.fullMoonUses) && flags.fullMoonUses <= 2, "flags.fullMoonUses");
    if ("stoneIncomeCarry" in flags) check(count(flags.stoneIncomeCarry)
        && flags.stoneIncomeCarry < STONE_INCOME_UNITS, "flags.stoneIncomeCarry");
    if ("moonSoul" in flags) {
        const s = flags.moonSoul;
        check(data.sect?.id === "moon_lake" && record(s) && count(s.maxAge) && s.maxAge > 0
            && count(s.daoLoss) && s.daoLoss <= 3 && count(s.realm) && s.realm >= 3 && s.realm < REALMS.length
            && count(s.sub) && s.sub >= 1 && s.sub <= SUB_LEVEL_NAMES.length
            && count(s.until) && s.until > data.years && s.until <= data.years + 500, "flags.moonSoul");
    }
    const canRemember = key => id(key) && TECHNIQUES.some(t => t.id === key && !["sect", "body"].includes(t.source));
    const legacy = data.bodyLegacy;
    if (legacy != null) {
        check(record(legacy), "bodyLegacy");
        const keys = Object.keys(legacy);
        // Остаток после использования одноразового дара — пустой объект.
        check(!keys.length || (keys.length === 1 && (
            (count(legacy.combatPower) && legacy.combatPower > 0 && legacy.combatPower <= 20)
            || canRemember(legacy.familiarId) || legacy.recommendation === true
            || legacy.firstFormation === true || legacy.travelCredit === 30
        )) || (keys.length === 2 && canRemember(legacy.trainingId) && count(legacy.trainingTarget)
            && legacy.trainingTarget >= 2 && legacy.trainingTarget <= HIDDEN_TRAINING_LIMIT), "bodyLegacy");
    }
    if (data.sect && "recommended" in data.sect) check(data.sect.recommended === true && !legacy?.recommendation, "sect.recommended");
    if (data.pendingRebirth) {
        const pending = data.pendingRebirth;
        if ("armorFirst" in pending) check(typeof pending.armorFirst === "boolean", "pendingRebirth.armorFirst");
        if ("legacyTechniqueId" in pending) check(canRemember(pending.legacyTechniqueId)
            && data.techniques?.includes(pending.legacyTechniqueId)
            && data.techLevels?.[pending.legacyTechniqueId] >= 2, "pendingRebirth.legacyTechniqueId");
    }
    if (flags.abyssDemonChoice != null) {
        check(["pending", "suppressed", "accepted", "devoured"].includes(flags.abyssDemonChoice), "flags.abyssDemonChoice");
        // В закрытой жизни принятая сделка и её последствие сосуществуют до выбора тела.
        if (prestige.soulTainted) check(flags.abyssDemonChoice === "accepted" && !!data.pendingRebirth,
            "prestige.soulTainted");
        if (flags.abyssDemonChoice === "pending") {
            const mirror = data.sect?.id === "hidden_hermit" && flags.mirrorChoice === "abyss_cult"
                && data.techniques?.includes(MIRROR_TECHNIQUE)
                && data.equippedTechniques?.slice(0, BASE_TECH_SLOTS + (prestige.karmaUpgrades?.techSlots || 0))
                    .includes(MIRROR_TECHNIQUE);
            check(data.paused === true && flags.demonFailsafeUsed === true && (data.sect?.id === "abyss_cult" || mirror)
                && data.realmIndex >= 3 && !data.gameOver && !data.pendingRebirth && data.spiritualRoot
                && typeof flags.abyssResume === "boolean", "flags.abyssDemonChoice.pending");
        }
    }
    if ("abyssResume" in flags) check(flags.abyssDemonChoice === "pending" && typeof flags.abyssResume === "boolean", "flags.abyssResume");
    if ("mirrorDevour" in flags) check(flags.mirrorDevour === true && flags.abyssDemonChoice === "devoured"
        && flags.mirrorChoice === "abyss_cult", "flags.mirrorDevour");
    if ("flameHunts" in flags) check(count(flags.flameHunts) && flags.flameHunts <= 3, "flags.flameHunts");
    if ("flameVictory" in flags) check(flags.flameVictory === true, "flags.flameVictory");
    if ("sealedRealms" in flags) check(Array.isArray(flags.sealedRealms)
        && flags.sealedRealms.every(r => count(r) && r >= 3 && r < REALMS.length - 1)
        && new Set(flags.sealedRealms).size === flags.sealedRealms.length, "flags.sealedRealms");
    if ("jadeSeal" in flags) check(flags.jadeSeal === data.realmIndex && flags.sealedRealms?.includes(data.realmIndex)
        && (data.sect?.id === "jade_purity" || (data.sect?.id === "hidden_hermit" && flags.mirrorChoice === "jade_purity")), "flags.jadeSeal");
    if ("mirrorJadeTicks" in flags) check(count(flags.mirrorJadeTicks) && data.sect?.id === "hidden_hermit"
        && flags.mirrorChoice === "jade_purity" && flags.mirrorJadeTicks <= game.getJadePreparation().ticksPerPoint * 15, "flags.mirrorJadeTicks");
    if ("daoMemoryRecords" in data) check(map(data.daoMemoryRecords, count)
        && Object.keys(data.daoMemoryRecords).every(key => SECTS.some(sect => sect.id === key)), "daoMemoryRecords");
    if ("jadeMeditationTicks" in data) check(count(data.jadeMeditationTicks)
        && data.jadeMeditationTicks <= game.getJadePreparation().maxTicks
        && (!data.jadeMeditationTicks || data.sect?.id === "jade_purity"), "jadeMeditationTicks");
    const techMap = (obj, valid) => map(obj, valid) && Object.keys(obj).every(key => Object.hasOwn(TECHNIQUES_ORIGINAL_NAMES, key));
    if ("ascendedTechniques" in flags) {
        check(techMap(flags.ascendedTechniques, v => v === true)
            && Object.keys(flags.ascendedTechniques).every(key => data.techniques?.includes(key)
                && TIER_ORDER[data.techAscendedTiers?.[key]] > TIER_ORDER[TECHNIQUES_ORIGINAL_TIERS[key]]),
        "flags.ascendedTechniques");
    }
    if ("hiddenTraining" in flags) check(techMap(flags.hiddenTraining, v => amount(v) && v <= HIDDEN_TRAINING_LIMIT - 1), "flags.hiddenTraining");
    if ("hiddenMemorySpent" in flags) check(techMap(flags.hiddenMemorySpent, v => v === true), "flags.hiddenMemorySpent");
    if ("hiddenTechMemory" in prestige) check(techMap(prestige.hiddenTechMemory, v => count(v) && v >= 2 && v <= HIDDEN_TRAINING_LIMIT), "prestige.hiddenTechMemory");
    const mirrorLessons = ids => list(ids, key => id(key) && Object.hasOwn(MIRROR_PATHS, key))
        && new Set(ids).size === ids.length;
    if ("mirrorLessons" in prestige) check(mirrorLessons(prestige.mirrorLessons), "prestige.mirrorLessons");
    if ("mirrorLessons" in flags) check(mirrorLessons(flags.mirrorLessons), "flags.mirrorLessons");
    if ("mirrorChoice" in flags) check(prestige.mirrorLessons?.includes(flags.mirrorChoice), "flags.mirrorChoice");
    if ("hiddenGuardUsed" in flags) check(flags.hiddenGuardUsed === true, "flags.hiddenGuardUsed");
    if ("hiddenRecovery" in flags) {
        const target = flags.hiddenRecovery;
        check(data.sect?.id === "hidden_hermit" && record(target)
            && count(target.realm) && target.realm >= 3 && target.realm < REALMS.length
            && count(target.sub) && target.sub >= 1 && target.sub <= SUB_LEVELS
            && (!("age" in target) || (flags.hiddenGuardUsed && count(target.age) && target.age > 0)), "flags.hiddenRecovery");
    }
    if ("moonArmorPriority" in prestige) check(typeof prestige.moonArmorPriority === "boolean", "prestige.moonArmorPriority");
    if ("soulTainted" in prestige) check(typeof prestige.soulTainted === "boolean", "prestige.soulTainted");
    if (prestige.previousLife != null) {
        const memory = prestige.previousLife;
        check(record(memory) && count(memory.year) && memory.year <= data.birthYear
            && id(memory.trace) && Object.hasOwn(LIFE_TRACES, memory.trace), "prestige.previousLife");
    }
    if (prestige.firstAscension != null) {
        const ending = prestige.firstAscension;
        check(record(ending) && count(ending.year) && ending.year <= data.years && count(ending.life)
            && ending.life > 0 && text(ending.keepsake) && ending.keepsake.length <= 512, "prestige.firstAscension");
    }
    if (prestige.lastNineSunsYear != null) check(count(prestige.lastNineSunsYear)
        && prestige.lastNineSunsYear <= data.years, "prestige.lastNineSunsYear");
    if (data.lastAdventureReward?.ending != null) check(text(data.lastAdventureReward.ending), "lastAdventureReward.ending");
    for (const key of ["karma", "karmaSpent", "totalRebirths", "qualifiedRebirths", "totalAdventures", "worldAge", "lifetimeBreakthroughs", "expeditionsCompleted"]) {
        if (key in prestige) check(count(prestige[key]), key);
    }
    for (const key of ["permanentMilestones", "unlockedFormations"]) {
        if (key in prestige) check(list(prestige[key], id), key);
    }
    for (const key of ["karmaUpgrades", "bodyAscensions", "bodyLives", "daoLevels", "heavenlyStats"]) {
        if (key in prestige) check(map(prestige[key], count), key);
    }
}

function _activateProfile(data, importing = false) {
    _validateImportedSave(data);
    const previous = {...game};
    const oldTimers = [game.tickTimer, game.yearTimer, game.eventTimer, autoSaveTimer];
    const techniques = [...TECHNIQUES];
    const definitions = [...new Set([...techniques, ...Object.values(SECT_TECHNIQUES)])]
        .map(tech => [tech, {name:tech.name, tier:tech.tier, description:tech.description}]);
    const log = document.getElementById("event-log");
    const entries = Array.from(log?.children || []);
    const modals = ["root-modal", "rebirth-modal"].map(id => document.getElementById(id))
        .filter(Boolean).map(el => [el, el.classList.contains("active")]);

    // Вся загрузка синхронная. До успешной записи старые таймеры остаются
    // зарегистрированными, но stop() и start() работают только с новыми.
    game.tickTimer = game.yearTimer = game.eventTimer = autoSaveTimer = null;
    _importInProgress = true;
    _deferredSave = false;
    try {
        applyLoadedState(data);
        resumeLoadedGame(previous._paused);
        _importInProgress = false;
        if (importing) {
            if (!_writeProfile(true)) throw new Error("Не удалось записать сохранение в хранилище браузера.");
        } else if (_deferredSave) {
            // При обычной загрузке можно продолжить даже в режиме только для чтения.
            saveGame();
        }
    } catch (error) {
        _importInProgress = true;
        game.stop();
        if (!previous._visHandler && game._visHandler) game._stopVisibilityHandler();
        for (const key of Object.keys(game)) if (!Object.hasOwn(previous, key)) delete game[key];
        Object.assign(game, previous);
        autoSaveTimer = oldTimers[3];
        TECHNIQUES.splice(0, TECHNIQUES.length, ...techniques);
        for (const [tech, props] of definitions) Object.assign(tech, props);
        log?.replaceChildren?.(...entries);
        for (const [el, active] of modals) el.classList.toggle("active", active);
        _syncPauseButton();
        updateUI();
        throw error;
    } finally {
        _importInProgress = false;
        _deferredSave = false;
    }
    for (const timer of oldTimers) {
        clearInterval(timer);
        clearTimeout(timer);
    }
}

function importSave(json) {
    if (!json) {
        json = prompt("Вставьте строку сейва:");
        if (!json) return false;
    }
    try {
        // Сначала разбираем исходный текст, чтобы не вырезать даты и имена из хроник.
        let data;
        try {
            data = JSON.parse(json);
        } catch {
            const cleaned = json.replace(/\[\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}\]\s*[^:]*:\s*/g, "");
            data = JSON.parse(cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1));
        }
        _activateProfile(data, true);
        addLog("Сейв успешно загружен!", "system");
        return true;
    } catch (e) {
        addLog("Ошибка импорта: " + e.message, "danger");
        return false;
    }
}

let autoSaveTimer = null;

function startAutoSave() {
    if (autoSaveTimer) clearInterval(autoSaveTimer);
    autoSaveTimer = setInterval(() => {
        if (!document.hidden) saveGameIfCurrent();
    }, AUTO_SAVE_INTERVAL);
}

function stopAutoSave() {
    if (autoSaveTimer) {
        clearInterval(autoSaveTimer);
        autoSaveTimer = null;
    }
}
