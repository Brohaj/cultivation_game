// ============================================================
// GAME/STATE.JS — Начальное состояние игры
// Загружается первым из game/*.js
// ============================================================

const game = {
    // Основное
    name: "Культиватор",
    qi: 0,
    realmIndex: 0,
    _startingRealmThisLife: 0, // старт после бонусов тела и Памяти Пути
    subLevel: 1,
    years: 16,        // мировое время (продолжается между жизнями)
    birthYear: 0,     // год рождения текущего персонажа (возраст = years - birthYear)
    strength: 1,
    spirit: 1,
    luck: 1,
    stones: 0,
    pills: 0,
    daoEssence: 0,
    artifactDust: 0,
    daoProgress: 0,           // Прогресс постижения Дао (абсолютное значение)
    daoLevel: 0,              // Уровень Дао (сколько раз заполнил бар)
    daoMemoryRecords: {},     // Рекорды, с которыми началась эта жизнь
    jadeMeditationTicks: 0,
    bodyLegacy: null,         // Дар только непосредственного предшественника
    refinedPills: 0,         // Тир 2: Очищенная Пилюля
    spiritualPills: 0,       // Тир 3: Духовная Пилюля
    heavenlyPills: 0,        // Тир 4: Небесная Пилюля
    enhanceFailstacks: 0,    // Воля Дао (failstacks)
    daoScrolls: 0,              // Свитки Воли Дао (каждый = +2 failstacks)
    scrollFailstacksApplied: 0, // сколько фейлстаков от свитков уже применено (макс 10, сброс при заточке)
    // autoActive removed — game is always idle
    gameOver: false,

    // Система активностей
    currentActivity: "meditation", // meditation | body | dao | fate
    activityXP: { strength: 0, spirit: 0, luck: 0 },

    // Системы
    flags: {},
    techniques: [],       // id изученных техник
    equippedTechniques: [], // id экипированных техник (ограничено слотами)
    techLevels: {},       // { techId: level }
    techXP: {},           // { techId: currentXP } — XP техник (jobs)
    _pendingInsightXP: null, // совместимость: остаток оплаченного XP из старого сейва
    _insightTicksLeft: 0,    // legacy; новые покупки выдаются немедленно
    _autoAscendEnabled: true,
    _autoExpeditionEnabled: true,
    _autoRefineEnabled: true,
    spiritualRoot: null,
    milestones: [],
    totalMeditations: 0,
    meditationYears: 0,   // лет проведённых в медитации (для заданий секты)
    totalBreakthroughs: 0,

    // Мировые события
    worldEvent: null,
    lastWorldEventYear: 0,

    // Секта
    sect: null,                 // { id, rank, contribution } или null
    sectMissions: [],            // текущие задания секты (до 3)
    sectMissionTimer: 0,        // лет до нового задания
    disciplesState: typeof createDiscipleState === "function" ? createDiscipleState() : null,
    startingTechniqueId: "basic_breathing",
    practicePlan: null,        // выбранный план занятий текущей жизни

    // Экспедиции
    expedition: null,           // снимок маршрута, срока и наград на момент отправления
    _lastExpeditionId: null,
    _lastExpeditionMode: "regular",
    ascendedLocations: {},      // { locationId: 1|2 } — ступени вознесения, сброс при перерождении
    expeditionCompletions: {},  // { locationId: count } — счётчик завершений по локации

    // Приключения
    adventureRumors: [],        // [{id, appearedYear}]
    activeAdventures: [],       // [{id, currentStep, stepStartYear, stepDuration, flags, awaitingChoice, completedSteps}]
    completedAdventures: [],    // [id, id, ...] — одноразовые, сбрасываются при перерождении
    adventureDiscovery: { poolKey: "", waitYears: 0, lastCompleteYear: null },

    // Артефакты
    artifacts: [],              // инвентарь артефактов (массив объектов)
    equippedArtifacts: { weapon: null, armor: null, accessory: null, treasure: null },

    // Формации (сбрасываются при перерождении)
    formations: {},             // { formationId: level }
    selectedFormations: [],     // до MAX_FORMATION_SLOTS выбранных id

    // Перерождение (сохраняется между жизнями)
    prestige: {
        karma: 0,
        karmaSpent: 0,           // сумма фактически оплаченной кармы
        totalRebirths: 0,
        qualifiedRebirths: 0,
        lifetimeBreakthroughs: 0,
        expeditionsCompleted: 0, // успешные возвращения из всех царств за все жизни
        lore: emptyLore(),       // открытые записи Летописи, даты и счётчики походов
        loreUnread: [],
        personalHistory: [],
        bodyLives: {},          // квалифицированные жизни по происхождению
        hiddenTechMemory: {},
        moonArmorPriority: false,
        soulTainted: false,
        permanentMilestones: [],
        karmaUpgrades: {},
        lastBody: "peasant",
        previousLife: null,      // мировой год и одно воспоминание о предшественнике
        firstAscension: null,    // финал демоверсии, доступен во всех следующих жизнях
        lastNineSunsYear: null,
        bodyAscensions: {},      // { bodyId: level } — вознесения тел
        worldAge: 0,             // мировое время при перерождении
        daoLevels: {},           // { sectId: maxLevel } — макс уровень Дао по секте (перманентный)
        unlockedFormations: [],  // [formationId, ...] — разблокированные формации (перманентно)
        heavenlyStats: {}
    },
    _minRootTier: null, // временное: мин. тир корня от тела
    pendingRebirth: null, // { karmaEarned, naturalDeath, bodyId } — незавершённое перерождение

    // Таймеры
    tickTimer: null,
    eventTimer: null,
    yearTimer: null,
    debugSpeed: 1,
    _paused: false,
    _pauseTimerProgress: null,
};
