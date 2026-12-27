// ============================================================
// CORE.JS — Базовые константы: реалмы, элементы, корни, тиры
// ============================================================

// === УТИЛИТЫ ===
// Склонение существительных по числу: _plural(5, "год", "года", "лет") → "лет"
function _plural(n, one, few, many) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
}

const COUNTED_RESOURCES = {
    stones: ["камень", "камня", "камней"],
    pills: ["пилюля", "пилюли", "пилюль"],
    scrolls: ["свиток", "свитка", "свитков"],
    essence: ["эссенции", "эссенции", "эссенции"],
    dust: ["пыли", "пыли", "пыли"],
    years: ["год", "года", "лет"],
};

function countedResource(amount, key) {
    return `${amount} ${_plural(Math.abs(amount), ...COUNTED_RESOURCES[key])}`;
}

function formatCountedReward(amount, key) {
    return (amount < 0 ? "−" : "+") + countedResource(Math.abs(amount), key);
}

// === ПОДУРОВНИ ===
const SUB_LEVEL_NAMES = ["Начальный", "Средний", "Поздний", "Совершенный"];
const SUB_LEVELS = 4;

// === СЛОТЫ ТЕХНИК ===
const BASE_TECH_SLOTS = 2;
const SOUL_RITES = { karma: 60, power: 300, refined: 12, dust: 120, essence: 120 };

// === РЕАЛМЫ ===
const REALMS = [
    // Смертные реалмы
    { name: "Смертный",                    baseQi: 110,        maxAge: 70,      color: "#777",     tier: "mortal",
      desc: "Ци уже отзывается теплом в ладонях. Пока это длится всего один вдох." },
    { name: "Очищение Ци",                 baseQi: 450,       maxAge: 120,     color: "#5a8acc",  tier: "mortal",
      desc: "По открывшимся меридианам вы проводите ци из одной ладони в другую. Жизнь становится длиннее." },
    { name: "Закладка Основания",          baseQi: 1800,      maxAge: 200,     color: "#4acc6a",  tier: "mortal",
      desc: "Ци образует в теле основание, способное выдержать дальнейшие прорывы." },
    { name: "Золотое Ядро",                baseQi: 11000,     maxAge: 350,     color: "#ccaa3a",  tier: "mortal",
      desc: "В даньтяне сформировалось золотое ядро — хранилище ци. Прорывы становятся опасны." },
    // От Зарождающейся Души до Махаяны действуют итоговые значения профиля «23 часа».
    { name: "Зарождающаяся Душа",          baseQi: 157500,    maxAge: 1225,    color: "#cc7a3a",  tier: "mortal",
      desc: "Внутри Золотого Ядра просыпается малая душа. С каждым вашим вдохом поднимается и её грудь." },
    { name: "Формирование Души",           baseQi: 472500,    maxAge: 2625,    color: "#aa5acc",  tier: "mortal",
      desc: "Малая душа обрела ваш облик. Иногда, прежде чем ответить на вопрос, вы успеваете встретиться с ней взглядом." },
    { name: "Слияние с Пустотой",          baseQi: 1400000,   maxAge: 5425,    color: "#5aaacc",  tier: "mortal",
      desc: "Разум проникает в пустоту между вещами. В складке пространства порой умещается целое ущелье." },
    { name: "Слияние Тела",                baseQi: 3850000,   maxAge: 9625,    color: "#cc5a7a",  tier: "mortal",
      desc: "Дух и тело движутся заодно. Одной и той же рукой вы крошите гранит и продеваете шёлковую нить в игольное ушко." },
    { name: "Преодоление Небесной Кары",   baseQi: 11900000,  maxAge: 16625,   color: "#ee7744",  tier: "mortal",
      desc: "Молнии Небесной Кары проходят сквозь тело. От того, сумеете ли вы направить их силу, зависит исход испытания." },
    { name: "Махаяна",                     baseQi: 31500000,  maxAge: 34125,   color: "#eebb44",  tier: "mortal",
      desc: "Последняя ступень смертного пути. Для первого вознесения нужны одна зачётная жизнь и 50 кармы за все жизни, включая уже потраченную." },
    // Бессмертные реалмы
    { name: "Земной Бессмертный",          baseQi: 27000000,  maxAge: 50000,   color: "#88ccff",  tier: "immortal",
      desc: "Первая ступень бессмертия. Вы превзошли смертных, но для Небес вы — лишь новичок." },
    { name: "Небесный Бессмертный",        baseQi: 75000000,  maxAge: 200000,  color: "#aaddff",  tier: "immortal",
      desc: "Небеса признали вашу силу. Законы мира подчиняются вашей воле." },
    { name: "Истинный Бессмертный",        baseQi: 225000000, maxAge: 1000000, color: "#ccddff",  tier: "immortal",
      desc: "Истинное бессмертие. Время и пространство — лишь инструменты в ваших руках." },
    { name: "Мистический Бессмертный",     baseQi: 675000000, maxAge: 5000000, color: "#dd99ff",  tier: "immortal",
      desc: "Тайны мироздания раскрыты. Ваша сила сотрясает основы небесного порядка." },
    { name: "Золотой Бессмертный",         baseQi: Infinity,  maxAge: Infinity, color: "#ffe080", tier: "immortal",
      desc: "Абсолютная вершина. Вы стали вечным — вне времени, вне закона, вне смерти." },
];

// Дополнительные строки после финала демоверсии. До первого вознесения
// у каждого перехода одна сцена в ui/breakthrough-lore.js.
const REALM_BREAKTHROUGH_TEXTS = {
    11: { // Небесный Бессмертный
        flavor: "Небеса признали вас. Законы мира подчиняются вашей воле. Облака расступаются при вашем приближении.",
        log: "Вы — Небесный Бессмертный. Целые секты не посмеют встать на вашем пути.",
    },
    12: { // Истинный Бессмертный
        flavor: "Иллюзии бессмертия развеялись. Вы постигли истинную суть вечности — не долголетие, а власть над законами.",
        log: "Истинное Бессмертие! Ваше имя начинают произносить с благоговением даже Небожители.",
    },
    13: { // Мистический Бессмертный
        flavor: "Реальность трещит вокруг вас. Вы видите нити судьбы, переплетающие все живые существа. Мистерия открылась.",
        log: "Мистический Бессмертный. Грань между возможным и невозможным стёрлась.",
    },
    14: { // Золотой Бессмертный
        flavor: "Золотой свет затопил всё вокруг. Само пространство дрожит от вашей силы. Вы достигли вершины.",
        log: "Золотой Бессмертный — вершина, о которой не смеют мечтать даже бессмертные. Вы — легенда.",
    },
};

// === ЭЛЕМЕНТЫ ===
const ELEMENTS = [
    { id: "fire",    name: "Огонь",  color: "#ff6644", icon: "🔥" },
    { id: "water",   name: "Вода",   color: "#4488ff", icon: "💧" },
    { id: "wood",    name: "Дерево", color: "#44bb44", icon: "🌿" },
    { id: "earth",   name: "Земля",  color: "#bb8844", icon: "⛰️" },
    { id: "wind",    name: "Ветер",  color: "#88ccaa", icon: "🌀" },
    { id: "thunder", name: "Гром",   color: "#ccaa44", icon: "⚡" },
    { id: "void",    name: "Пустота", color: "#8844aa", icon: "🕳️" },
];

// === ДУХОВНЫЕ КОРНИ ===
const SPIRITUAL_ROOTS = [
    {
        id: "none",
        name: "Никакого",
        description: "Ни одна стихия не отозвалась. Приходится собирать ци понемногу. Зато в мелочах вам удивительно везёт.",
        qiMultiplier: 0.8,
        statBonus: { luck: 5 },
        elements: [],
        tier: "trash",
        color: "#666",
        unlock: { rebirths: 3 } // челлендж-корень, доступен позже
    },
    {
        id: "common",
        name: "Обычный корень",
        description: "Ци собирается ровно, вдох за вдохом. С такого корня начинали многие мастера.",
        qiMultiplier: 1.0,
        statBonus: {},
        elements: [],
        tier: "common",
        color: "#aaa",
        unlock: null // всегда доступен
    },
    {
        id: "dual",
        name: "Двойной корень",
        description: "Две стихии отзываются друг на друга, усиливая ваше дыхание.",
        qiMultiplier: 1.15,
        statBonus: { spirit: 1 },
        elements: 2,
        tier: "uncommon",
        color: "#4acc6a",
        unlock: { rebirths: 1 }
    },
    {
        id: "triple",
        name: "Тройной корень",
        description: "Три стихии ищут равновесия. С таким корнем проще найти созвучную технику.",
        qiMultiplier: 1.10,
        statBonus: { spirit: 2, luck: 1 },
        elements: 3,
        tier: "rare",
        color: "#4a8acc",
        unlock: { rebirths: 2 }
    },
    {
        id: "single",
        name: "Корень одной стихии",
        description: "На первом же вдохе одна стихия заглушила остальные. Её ци легко проходит по вашим меридианам.",
        qiMultiplier: 1.25,
        statBonus: { spirit: 2 },
        elements: 1,
        tier: "rare",
        color: "#aa6acc",
        unlock: { rebirths: 2, milestone: "realm_5" }
    },
    {
        id: "spirit_body",
        name: "Духовное Тело",
        description: "Ци входит в тело так же легко, как воздух в лёгкие. Даже выдохнув, вы чувствуете её тепло под рёбрами.",
        qiMultiplier: 1.30,
        statBonus: { spirit: 3, strength: 1 },
        elements: 2,
        tier: "epic",
        color: "#cc6aee",
        unlock: { rebirths: 4, milestone: "realm_9" }
    },
    {
        id: "chaotic",
        name: "Хаотическое Тело",
        description: "В таком теле уживаются до шести стихий. Удержать их в равновесии — редкий дар.",
        qiMultiplier: 1.50,
        statBonus: { spirit: 3, strength: 2, luck: 2 },
        elements: 6,
        tier: "legendary",
        color: "#ffaa44",
        unlock: { rebirths: 7, milestone: "immortal" }
    },
];

// === TIER-МНОЖИТЕЛИ ТЕХНИК ===
const TIER_MULTIPLIERS = {
    common: 1,
    uncommon: 1.5,
    rare: 2.5,
    epic: 4,
    legendary: 7,
    divine: 12
};

const TIER_XP_BASE = {
    common: 30,
    uncommon: 60,
    rare: 120,
    epic: 250,
    legendary: 500,
    divine: 1000
};

const TIER_ORDER = { trash: 0, common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, divine: 6 };
