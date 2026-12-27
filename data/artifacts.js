// ============================================================
// ARTIFACTS.JS — Артефакты: имена, эффекты, тиры, генерация
// ============================================================

// === ТИРЫ АРТЕФАКТОВ ===
const ARTIFACT_TIERS = {
    common:    { name: "Смертный",      mult: 1,    maxLevel: 3,  color: "#888",    dropWeight: 50 },
    uncommon:  { name: "Духовный",      mult: 1.5,  maxLevel: 5,  color: "#4acc6a", dropWeight: 25 },
    rare:      { name: "Мистический",   mult: 2,    maxLevel: 8,  color: "#4488ff", dropWeight: 15 },
    epic:      { name: "Небесный",      mult: 3,    maxLevel: 10, color: "#aa44cc", dropWeight: 7 },
    legendary: { name: "Священный",     mult: 4,    maxLevel: 12, color: "#ff8844", dropWeight: 2.5 },
    divine:    { name: "Божественный",  mult: 6,    maxLevel: 15, color: "#ffe080", dropWeight: 0.5 },
};

// Верхние границы броска в порядке качества. Нужны и генератору, и подсказке в царстве.
const ARTIFACT_TIER_ORDER = Object.keys(ARTIFACT_TIERS);
const ARTIFACT_TIER_CDF = (() => {
    const weights = ARTIFACT_TIER_ORDER.map(id => ARTIFACT_TIERS[id].dropWeight);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let accumulated = 0;
    return weights.map(weight => (accumulated += weight) / total);
})();

// === СЛОТЫ ===
const ARTIFACT_SLOTS = ["weapon", "armor", "accessory", "treasure"];

const ARTIFACT_SLOT_NAMES = {
    weapon: "Оружие",
    armor: "Броня",
    accessory: "Аксессуар",
    treasure: "Сокровище"
};

// === ИМЕНА (префикс [м, ж, ср] + суффикс {name, g: 0=м 1=ж 2=ср}) ===
const ARTIFACT_PREFIXES = {
    common: [
        ["Ученический", "Ученическая", "Ученическое"],
        ["Грубый",      "Грубая",      "Грубое"],
        ["Тусклый",     "Тусклая",     "Тусклое"],
        ["Простой",     "Простая",     "Простое"],
        ["Потёртый",    "Потёртая",    "Потёртое"],
    ],
    uncommon: [
        ["Нефритовый",  "Нефритовая",  "Нефритовое"],
        ["Закалённый",  "Закалённая",  "Закалённое"],
        ["Облачный",    "Облачная",    "Облачное"],
        ["Лунный",      "Лунная",      "Лунное"],
        ["Яшмовый",     "Яшмовая",    "Яшмовое"],
    ],
    rare: [
        ["Пламенный",   "Пламенная",   "Пламенное"],
        ["Грозовой",    "Грозовая",    "Грозовое"],
        ["Древний",     "Древняя",     "Древнее"],
        ["Кристальный", "Кристальная", "Кристальное"],
        ["Рунический",  "Руническая",  "Руническое"],
    ],
    epic: [
        ["Запечатанный","Запечатанная","Запечатанное"],
        ["Проклятый",   "Проклятая",   "Проклятое"],
        ["Багровый",    "Багровая",    "Багровое"],
        ["Звёздный",    "Звёздная",    "Звёздное"],
        ["Астральный",  "Астральная",  "Астральное"],
    ],
    legendary: [
        ["Запретный",   "Запретная",   "Запретное"],
        ["Изначальный", "Изначальная", "Изначальное"],
        ["Первородный", "Первородная", "Первородное"],
        ["Бессмертный", "Бессмертная", "Бессмертное"],
        ["Кармический", "Кармическая", "Кармическое"],
    ],
    divine: [
        ["Хаотический",        "Хаотическая",        "Хаотическое"],
        ["Вечный",              "Вечная",              "Вечное"],
        ["Трансцендентный",     "Трансцендентная",     "Трансцендентное"],
        ["Священный",           "Священная",           "Священное"],
        ["Небесно-Запретный",   "Небесно-Запретная",   "Небесно-Запретное"],
    ],
};

const ARTIFACT_SUFFIXES = {
    weapon: [
        { name: "Меч",    g: 0 }, { name: "Клинок", g: 0 }, { name: "Посох",  g: 0 },
        { name: "Глефа",  g: 1 }, { name: "Копьё",  g: 2 }, { name: "Сабля",  g: 1 },
        { name: "Цзянь",  g: 0 }, { name: "Секира", g: 1 },
    ],
    armor: [
        { name: "Роба",      g: 1 }, { name: "Доспех",    g: 0 }, { name: "Нагрудник", g: 0 },
        { name: "Мантия",    g: 1 }, { name: "Панцирь",   g: 0 }, { name: "Кираса",    g: 1 },
        { name: "Одеяние",   g: 2 },
    ],
    accessory: [
        { name: "Кольцо",   g: 2 }, { name: "Амулет",   g: 0 }, { name: "Подвеска", g: 1 },
        { name: "Браслет",  g: 0 }, { name: "Диадема",  g: 1 }, { name: "Талисман", g: 0 },
        { name: "Тотем",    g: 0 },
    ],
    treasure: [
        { name: "Зеркало",    g: 2 }, { name: "Жемчужина",  g: 1 }, { name: "Сфера",      g: 1 },
        { name: "Триграмма",  g: 1 }, { name: "Пагода",     g: 1 }, { name: "Курильница", g: 1 },
        { name: "Печать",     g: 1 },
    ],
};

// === ЭФФЕКТЫ ПО СЛОТАМ ===
// Каждый слот имеет пул возможных эффектов с мин/макс значениями (базовые, умножаются на tier mult)
const ARTIFACT_EFFECT_POOLS = {
    weapon: [
        { key: "strength",    min: 3, max: 8,  name: "Сила" },
        { key: "combatPower", min: 2, max: 6,  name: "Боевая мощь" },
        { key: "qi",          min: 2, max: 5,  name: "Ци (%)" },
        { key: "dangerReward", min: 2, max: 6, name: "Награда за опасность (%)" },
    ],
    armor: [
        { key: "qi",          min: 2, max: 5,  name: "Ци (%)" },
        { key: "lifespan",    min: 2, max: 5,  name: "Долголетие (%)" },
        { key: "spirit",      min: 2, max: 6,  name: "Дух" },
        { key: "pillEffect",  min: 2, max: 6,  name: "Эффект пилюль (%)" },
        { key: "qiRetention", min: 0.14, max: 0.27, name: "Удержание ци (%)" },
    ],
    accessory: [
        { key: "spirit",          min: 3, max: 8,  name: "Дух" },
        { key: "luck",            min: 2, max: 6,  name: "Удача" },
        { key: "qi",              min: 2, max: 5,  name: "Ци (%)" },
        { key: "breakthroughBonus", min: 0.3, max: 0.8, name: "Шанс прорыва (%)" },
        { key: "karmaBonus",      min: 1, max: 4,  name: "Карма (%)" },
    ],
    treasure: [
        { key: "qi",             min: 3, max: 8,  name: "Ци (%)" },
        { key: "techXpSpeed",    min: 3, max: 8,  name: "Мастерство техник (%)" },
        { key: "stoneIncome",    min: 3, max: 8,  name: "Доход камней (%)" },
    ],
};

// === РЕДКИЕ БОНУСНЫЕ ЭФФЕКТЫ ===
// Могут появиться только как второй стат на epic+ артефактах с малым шансом
const ARTIFACT_RARE_EFFECTS = {
    treasure: [
        { key: "expeditionSpeed", min: 0.05, max: 0.15, name: "Скорость экспедиций (%)", chance: 0.15 },
        { key: "daoSpeed", min: 1, max: 3, name: "Скорость Дао (%)", chance: 0.15 },
    ],
    armor:    { key: "demonReduction",  min: 2, max: 5, name: "Снижение демонов (%)",    chance: 0.15 },
    accessory:{ key: "timeSpeed",       min: 0.08, max: 0.17, name: "Скорость времени (%)",    chance: 0.10 },
};

// === НЕЙМИНГ ПО СТАТАМ (PoE-стиль: [Аффикс] Базовое_Имя [Суффикс]) ===
// Аффикс (прилагательное перед именем) — привязан к стату И тиру, [м, ж, ср]
const ARTIFACT_STAT_AFFIXES = {
    strength: {
        epic:      ["Разящий",          "Разящая",          "Разящее"],
        legendary: ["Сокрушительный",   "Сокрушительная",   "Сокрушительное"],
        divine:    ["Титанический",     "Титаническая",     "Титаническое"],
    },
    spirit: {
        epic:      ["Просветлённый",    "Просветлённая",    "Просветлённое"],
        legendary: ["Пробуждённый",     "Пробуждённая",     "Пробуждённое"],
        divine:    ["Вознесённый",      "Вознесённая",      "Вознесённое"],
    },
    luck: {
        epic:      ["Благословлённый",  "Благословлённая",  "Благословлённое"],
        legendary: ["Судьбоносный",     "Судьбоносная",     "Судьбоносное"],
        divine:    ["Провидческий",     "Провидческая",     "Провидческое"],
    },
    qi: {
        epic:      ["Пульсирующий",     "Пульсирующая",     "Пульсирующее"],
        legendary: ["Бурлящий",         "Бурлящая",         "Бурлящее"],
        divine:    ["Безграничный",     "Безграничная",     "Безграничное"],
    },
    combatPower: {
        epic:      ["Воинственный",     "Воинственная",     "Воинственное"],
        legendary: ["Неукротимый",      "Неукротимая",      "Неукротимое"],
        divine:    ["Всесокрушающий",   "Всесокрушающая",   "Всесокрушающее"],
    },
    breakthroughBonus: {
        epic:      ["Прорывной",        "Прорывная",        "Прорывное"],
        legendary: ["Преодолевающий",   "Преодолевающая",   "Преодолевающее"],
        divine:    ["Небесноразящий",   "Небесноразящая",   "Небесноразящее"],
    },
    qiRetention: {
        epic:      ["Непоколебимый",    "Непоколебимая",    "Непоколебимое"],
        legendary: ["Нерушимый",        "Нерушимая",        "Нерушимое"],
        divine:    ["Несокрушимый",     "Несокрушимая",     "Несокрушимое"],
    },
    lifespan: {
        epic:      ["Долговечный",      "Долговечная",      "Долговечное"],
        legendary: ["Бессмертный",      "Бессмертная",      "Бессмертное"],
        divine:    ["Вечный",           "Вечная",           "Вечное"],
    },
    techXpSpeed: {
        epic:      ["Постигающий",      "Постигающая",      "Постигающее"],
        legendary: ["Мудрейший",        "Мудрейшая",        "Мудрейшее"],
        divine:    ["Всезнающий",       "Всезнающая",       "Всезнающее"],
    },
    stoneIncome: {
        epic:      ["Изобильный",       "Изобильная",       "Изобильное"],
        legendary: ["Златоносный",      "Златоносная",      "Златоносное"],
        divine:    ["Несметный",        "Несметная",        "Несметное"],
    },
    expeditionSpeed: {
        epic:      ["Стремительный",    "Стремительная",    "Стремительное"],
        legendary: ["Молниеносный",     "Молниеносная",     "Молниеносное"],
        divine:    ["Пространственный", "Пространственная", "Пространственное"],
    },
    pillEffect: {
        epic:      ["Алхимический",     "Алхимическая",     "Алхимическое"],
        legendary: ["Эликсирный",       "Эликсирная",       "Эликсирное"],
        divine:    ["Панацейный",       "Панацейная",       "Панацейное"],
    },
    demonReduction: {
        epic:      ["Очищающий",        "Очищающая",        "Очищающее"],
        legendary: ["Экзорцистский",    "Экзорцистская",    "Экзорцистское"],
        divine:    ["Святейший",        "Святейшая",        "Святейшее"],
    },
    dangerReward: {
        epic:      ["Охотничий",        "Охотничья",        "Охотничье"],
        legendary: ["Трофейный",        "Трофейная",        "Трофейное"],
        divine:    ["Завоевательный",   "Завоевательная",   "Завоевательное"],
    },
    karmaBonus: {
        epic:      ["Кармический",      "Кармическая",      "Кармическое"],
        legendary: ["Судьбовершащий",   "Судьбовершащая",   "Судьбовершащее"],
        divine:    ["Дхармический",     "Дхармическая",     "Дхармическое"],
    },
    timeSpeed: {
        epic:      ["Хрональный",       "Хрональная",       "Хрональное"],
        legendary: ["Темпоральный",     "Темпоральная",     "Темпоральное"],
        divine:    ["Вневременной",     "Вневременная",     "Вневременное"],
    },
    daoSpeed: {
        epic:      ["Даосский",         "Даосская",         "Даосское"],
        legendary: ["Дао-Пронзающий",   "Дао-Пронзающая",   "Дао-Пронзающее"],
        divine:    ["Небесно-Мудрый",   "Небесно-Мудрая",   "Небесно-Мудрое"],
    },
};

// Суффикс (после имени) — родительный падеж
const ARTIFACT_EFFECT_SUFFIXES = {
    strength:          "Силы",
    spirit:            "Духа",
    luck:              "Удачи",
    qi:                "Ци",
    combatPower:       "Мощи",
    breakthroughBonus: "Прорыва",
    qiRetention:       "Стойкости",
    lifespan:          "Долголетия",
    techXpSpeed:       "Мудрости",
    stoneIncome:       "Богатства",
    expeditionSpeed:   "Странствий",
    pillEffect:        "Алхимии",
    demonReduction:    "Покоя",
    dangerReward:      "Охоты",
    karmaBonus:        "Кармы",
    timeSpeed:         "Времени",
    daoSpeed:          "Просветления",
};

// === СЛИЯНИЕ (Transcend / BDO-style PRI-PEN) ===
// Два +10 любых слотов → PRI. Следующая пара должна иметь одинаковую ступень.
// Заточка основы сохраняется. На каждую пару нужен один экстракт.
const TRANSCEND_NAMES = ["", "PRI", "DUO", "TRI", "TET", "PEN"];
const TRANSCEND_MAX = 5;
const TRANSCEND_MULTS = [1, 2, 3, 4, 6, 8];
const TRANSCEND_COLORS = ["", "#4acc6a", "#4488ff", "#aa44cc", "#ff8844", "#ffe080"];
const TRANSCEND_COST = [
    { essence: 50,   dust: 25 },     // → PRI
    { essence: 150,  dust: 75 },     // → DUO
    { essence: 400,  dust: 200 },    // → TRI
    { essence: 1000, dust: 500 },    // → TET
    { essence: 2500, dust: 1200 },   // → PEN
];

// === ЗАТОЧКА (Enhancement) ===
const ENHANCE_MAX = 10;

const ENHANCE_TIER_PENALTY = { common: 0, uncommon: 0.03, rare: 0.06, epic: 0.10, legendary: 0.15, divine: 0.20 };
const ENHANCE_TABLE = [
    // level: 0→1, 1→2, ...
    { essence: 10,  dust: 10,  chance: 0.90, croneStones: 15 },    // → +1
    { essence: 15,  dust: 15,  chance: 0.85, croneStones: 25 },    // → +2
    { essence: 25,  dust: 25,  chance: 0.75, croneStones: 40 },    // → +3
    { essence: 40,  dust: 40,  chance: 0.60, croneStones: 70 },    // → +4
    { essence: 60,  dust: 60,  chance: 0.45, croneStones: 120 },   // → +5
    { essence: 90,  dust: 90,  chance: 0.35, croneStones: 220 },   // → +6
    { essence: 130, dust: 130, chance: 0.25, croneStones: 400 },   // → +7
    { essence: 180, dust: 180, chance: 0.18, croneStones: 800 },   // → +8
    { essence: 250, dust: 250, chance: 0.12, croneStones: 1500 },  // → +9
    { essence: 350, dust: 350, chance: 0.08, croneStones: 2500 },  // → +10
];

// Провал: +1..+3 без даунгрейда, +4+ гарантированный даунгрейд
function getEnhanceDowngradeChance(currentLevel) {
    if (currentLevel <= 3) return 0;
    return 1.0;
}

// Пыль при разборе артефакта
const DISASSEMBLE_DUST = {
    common: 2, uncommon: 5, rare: 12, epic: 30, legendary: 70, divine: 200
};

// Базовая эссенция при разборе (даже без заточки)
const DISASSEMBLE_ESSENCE = {
    common: 1, uncommon: 3, rare: 8, epic: 20, legendary: 50, divine: 150
};

// В Лунном Озере опыт пути зависит только от исходного качества артефакта.
const DISASSEMBLE_DAO = {
    common: 3, uncommon: 6, rare: 12, epic: 18, legendary: 24, divine: 30
};

// Божественные артефакты можно разбирать только по одному.
const BULK_DISASSEMBLE_TIERS = Object.keys(ARTIFACT_TIERS).filter(tier => tier !== "divine");

// === МАКС. ИНВЕНТАРЬ ===
// Увеличен для системы слияния (PEN требует 32 артефакта +10).
const ARTIFACT_MAX_INVENTORY = 40;

// === ASCEND ТЕХНИК ===
const TECH_ASCEND_TABLE = [
    // from tier → to tier
    { from: "common",   to: "uncommon",  essence: 50,   realmReq: 3 },
    { from: "uncommon", to: "rare",      essence: 150,  realmReq: 5 },
    { from: "rare",     to: "epic",      essence: 400,  realmReq: 7 },
    { from: "epic",     to: "legendary", essence: 700,  realmReq: 9 },
    { from: "legendary", to: "divine",   essence: 1500, realmReq: 12, eraReq: "awakening" },
];

// Партии Озера готовятся при жизни и передаются ровно на одно перерождение.
// Цены указаны за всю партию, очистка из обычных пилюль оплачивается отдельно.
const MOON_CAPACITY = [0, 0, 2, 4, 6];
const MOON_BATCHES = {
    ascend:  { name: "Пилюля Вознесения", slots: 1, count: 1, limit: 2, refined: 4, dust: 0, essence: 65 },
    guard:   { name: "Эликсир защиты заточки", slots: 2, count: 5, limit: 1, refined: 8, dust: 100, essence: 0 },
    dao:     { name: "Эликсир Постижения", slots: 2, count: 3, limit: 1, refined: 7, dust: 80, essence: 60 },
    extract: { name: "Экстракт Слияния", slots: 2, count: 5, limit: 1, refined: 8, dust: 120, essence: 120 },
    breath:  { name: "Второе Дыхание", slots: 3, count: 1, limit: 1, refined: 30, dust: 650, essence: 650 }
};
const MOON_ASCEND_DISCOUNT = 120;
