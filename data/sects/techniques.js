// ============================================================
// SECTS/TECHNIQUES.JS — Техники сект (начальные + продвинутые)
// ============================================================

// Доля эффекта выбранной техники для Зеркала Сердца Дао.
const MIRROR_EFFECT = .90;

// Техники сект (добавляются в TECHNIQUES динамически при вступлении)
const SECT_TECHNIQUES = {
    // === Начальные техники ===
    jade_meditation: {
        id: "jade_meditation", name: "Нефритовая Медитация",
        description: "Первый Патриарх учился у истока реки, питающей Лес Духовных Трав. На вдохе дайте ци отстояться, на выдохе пустите чистый поток по меридианам.",
        tier: "rare", type: "cultivation", element: "water", maxLevel: 12,
        effects: { qi: 0.04 },
        requirement: { realm: 2 }, source: "sect",
        ascendNames: { epic: "Нефритовое Перерождение Ци", legendary: "Вечный Нефритовый Поток" }
    },
    blazing_fist: {
        id: "blazing_fist", name: "Пылающий Кулак",
        description: "Основатель Ордена отработал удар в Пещере Древнего Зверя. По краям вмятины камень оплавился. «Собери весь жар в костяшках. Тебе ещё держать меч».",
        tier: "rare", type: "combat", element: "fire", maxLevel: 12,
        effects: { combatPower: 0.05 },
        requirement: { realm: 3 }, source: "sect",
        ascendNames: { epic: "Кулак Алого Феникса", legendary: "Карающее Пламя Небес" }
    },
    moon_cleansing: {
        id: "moon_cleansing", name: "Лунное Очищение",
        description: "В Руинах Забытой Секты мастер Юэ Лань вычитала, как вернуть пар в открытый котёл. Первую каплю она поймала на ноготь. «Вот сколько лекарства мы теряли с каждым вдохом».",
        tier: "rare", type: "defense", element: "wood", maxLevel: 12,
        effects: { qiRetention: 0.008 },
        requirement: { realm: 3 }, source: "sect",
        ascendNames: { epic: "Сияние Полной Луны", legendary: "Лунный Щит Бессмертия" }
    },
    void_absorption: {
        id: "void_absorption", name: "Поглощение Тьмы",
        description: "Первый адепт, испытавший приём в Бездне Демонов, не вернулся. Второй вернулся с чужой ци в меридианах. На вопрос об учителе он ответил двумя голосами.",
        tier: "epic", type: "cultivation", element: null, maxLevel: 10,
        effects: { qi: 0.06 },
        requirement: { realm: 5 }, source: "sect",
        ascendNames: { legendary: "Бездонная Пасть Бездны" }
    },
    solitude_breath: {
        id: "solitude_breath", name: "Дыхание Уединения",
        description: "На Вершине Ветров отшельники слушают, как дышит скала. В паузе между порывами ветра легко различить биение собственного сердца.",
        tier: "epic", type: "cultivation", element: "wind", maxLevel: 10,
        effects: { spirit: 0.04 },
        requirement: { realm: 7 }, source: "sect",
        ascendNames: { legendary: "Безмолвие Великого Дао" }
    },

    // === Продвинутые техники (Ядровой Ученик) ===
    jade_barrier: {
        id: "jade_barrier", name: "Нефритовый Барьер Духа",
        description: "На стене подземного храма в Лесу Духовных Трав высечены десять русел. По каждому ци возвращается к истоку. Заполните все десять, и на камне проступит печать.",
        tier: "epic", type: "defense", element: "water", maxLevel: 5,
        effects: { qiRetention: 0.02 },
        requirement: { realm: 3 }, source: "sect"
    },
    flame_tempering: {
        id: "flame_tempering", name: "Закалка Алым Пламенем",
        description: "У горнов Арены Тысячи Клинков закаляют и сталь, и тело. Новичкам велят бить в такт молоту и следить, не замахнётся ли тень раньше них.",
        tier: "epic", type: "combat", element: "fire", maxLevel: 10,
        effects: { strength: 0.03 },
        requirement: { realm: 4 }, source: "sect"
    },
    moon_elixir_body: {
        id: "moon_elixir_body", name: "Тело Лунного Эликсира",
        description: "В ночь Столетнего Прилива на берегу Лунного Озера распустился увядший лотос. По движению ци в его стебле алхимики восстановили приём, продлевающий жизнь.",
        tier: "epic", type: "cultivation", element: "wood", maxLevel: 10,
        effects: { lifespan: 0.04 },
        requirement: { realm: 4 }, source: "sect"
    },
    soul_devour: {
        id: "soul_devour", name: "Пожирание Душ",
        description: "На стенах разлома Бездны Демонов кровью записано, как обратить душу врага в силу удара. Между строк чужая рука вписала имена.",
        tier: "epic", type: "combat", element: null, maxLevel: 10,
        effects: { combatPower: 0.06 },
        requirement: { realm: 6 }, source: "sect"
    },
    dao_heart_mirror: {
        id: "dao_heart_mirror", name: "Зеркало Сердца Дао",
        description: "После тысячи лет молчания основатель Скрытой Секты дал один совет. «Сядь перед зеркалом. Руки на колени. Пусть первым вспомнит прошлую жизнь тот, кто напротив».",
        tier: "epic", type: "cultivation", element: "wind", maxLevel: 10,
        effects: { techXpSpeed: 0.03 },
        requirement: { realm: 8 }, source: "sect"
    },
};

// Снимки нужны до регистрации в TECHNIQUES и первого вознесения.
for (const tech of Object.values(SECT_TECHNIQUES)) rememberTechniqueOriginal(tech);
