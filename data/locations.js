// ============================================================
// LOCATIONS.JS — Тайные Царства (экспедиции)
// ============================================================

// Стоимость вознесения локации
const LOCATION_ASCEND_COST = { essence: 100, dust: 100, stones: 1000 };

// Добыча ци возвращает часть цены похода, но не обходит лимит текущей ступени.
// cultivationRealm — ступень ценности духовного опыта; minRealm — условие входа.
const EXPEDITION_CULTIVATION = { qiReturn: 0.8, daoYears: 10 };

// Орден проводит охоту в той же Пещере. Дополнительные годы уходят на выслеживание.
const CRIMSON_HUNT = { locationId: "beast_cave", sectId: "crimson_flame", duration: 16 };

// Вознесённые имена и описания
const LOCATION_ASCENDED = {
    spirit_forest:    { name: "Сердце Древнего Леса",          description: "Ветки Древа гнутся под золотой листвой, а на земле под ним не найти ни одного листа." },
    beast_cave:       { name: "Логово Праотца Зверей",         description: "Охотники Ордена различают по сквозняку, вдыхает сейчас Праотец или выдыхает." },
    forgotten_ruins:  { name: "Запретный Архив Секты",         description: "Под печатью Совета Девяти хранятся запрещённые свитки, кристаллы памяти и старые рецепты от кашля." },
    heavenly_auction: { name: "Небесный Чёрный Рынок",        description: "За портьерой у лестницы с вещей снимают бирки Аукциона, иногда по три с одного клинка." },
    demon_abyss:      { name: "Сердце Бездны",                description: "Здесь рождаются демоны, и первое, что они слышат, — стук огромного сердца под камнем." },
    immortal_palace:  { name: "Тронный Зал Бессмертного",     description: "Свет звёзд ложится на доску для игры в го, вырезанную прямо на подлокотнике пустого трона." },
    sect_secret_realm:{ name: "Истинное Царство Секты",       description: "В глубине хранилища лежат первые уставы школы, испещрённые поправками основателей." },
};

const LOCATION_ASCENDED_2 = {
    spirit_forest:    { name: "Корень Мира",                   description: "Из подземного озера ци по корням Древа вода поднимается к садам Нефритовой Чистоты." },
    beast_cave:       { name: "Охотничьи Угодья Праотца",     description: "Зверей у водопоя в долине выдают следы в глине, а вот ци в них не ощутит даже мастер." },
    forgotten_ruins:  { name: "Тайна Совета Девяти",          description: "В дальних залах Архива кристаллы памяти хранят голоса тех, кто решал судьбу секты." },
};

const LOCATIONS = [
    {
        id: "spirit_forest",
        name: "Лес Духовных Трав",
        description: "Высоко в кронах садовники Нефритовой Чистоты разводят целебные травы и спускают урожай на длинных верёвках. Под землёй здесь текут целые реки ци.",
        minRealm: 0,
        duration: 10,
        cultivationRealm: 1,
        entryCost: 10,
        daoSect: "jade_purity",
        rewards: {
            stones: { min: 8, max: 20 },
            pills: { min: 1, max: 3 },
            essence: { min: 5, max: 12 },
            dust: { min: 3, max: 8 },
            artifactChance: 0.15,
            artifactMaxTier: "common"
        },
        ascend: { dangerLevel: 100, artifactMaxTier: "uncommon", scrollChance: 0.10 },
        color: "#4acc6a"
    },
    {
        id: "beast_cave",
        name: "Пещера Древнего Зверя",
        description: "На верхних ярусах Орден Алого Пламени испытывает новичков, а у входа в глубину обрывается ряд зарубок. Внизу залегают духовные минералы.",
        minRealm: 0,
        duration: 12,
        cultivationRealm: 2,
        entryCost: 15,
        dangerLevel: 20,
        daoSect: "crimson_flame",
        rewards: {
            stones: { min: 10, max: 30 },
            pills: { min: 1, max: 3 },
            essence: { min: 8, max: 20 },
            dust: { min: 5, max: 15 },
            artifactChance: 0.30,
            artifactMaxTier: "uncommon"
        },
        ascend: { dangerLevel: 120, artifactMinTier: "uncommon", artifactMaxTier: "rare", scrollChance: 0.10 },
        color: "#cc5a3a"
    },
    {
        id: "forgotten_ruins",
        name: "Руины Забытой Секты",
        description: "В развалинах школы, из которой выросло Лунное Озеро, алхимики переписывают рецепты, пока бумага ещё держится. Под обломками попадаются свитки и уцелевшие сосуды.",
        minRealm: 0,
        duration: 15,
        cultivationRealm: 3,
        entryCost: 30,
        dangerLevel: 40,
        daoSect: "moon_lake",
        rewards: {
            stones: { min: 20, max: 60 },
            pills: { min: 2, max: 5 },
            essence: { min: 20, max: 50 },
            dust: { min: 15, max: 40 },
            artifactChance: 0.50,
            artifactMaxTier: "uncommon",
            techniqueChance: 0.10
        },
        ascend: { dangerLevel: 140, artifactMinTier: "uncommon", artifactMaxTier: "rare", scrollChance: 0.15 },
        color: "#aa44cc"
    },
    {
        id: "heavenly_auction",
        name: "Небесный Аукцион",
        description: "За вход платят камнями, а новички учатся торговаться, наблюдая за руками соседей. На торгах всегда есть артефакты.",
        minRealm: 3,
        duration: 15,
        cultivationRealm: null,
        entryCost: 100,
        daoSect: "no_dao",
        rewards: {
            stones: { min: 0, max: 0 },
            pills: { min: 2, max: 6 },
            essence: { min: 0, max: 0 },
            dust: { min: 5, max: 20 },
            artifactChance: 1.0,
            artifactMaxTier: "uncommon"
        },
        ascend: { artifactMinTier: "uncommon", artifactMaxTier: "rare" },
        color: "#eebb44"
    },
    {
        id: "demon_abyss",
        name: "Бездна Демонов",
        description: "У края разлома адепты Культа Бездны кладут ладони на камень и ждут, пока тот дрогнет. Чем ближе к краю, тем сильнее их ритуалы.",
        minRealm: 6,
        duration: 45,
        cultivationRealm: 6,
        entryCost: 50,
        dangerLevel: 80,
        daoSect: "abyss_cult",
        rewards: {
            stones: { min: 40, max: 120 },
            pills: { min: 3, max: 8 },
            essence: { min: 40, max: 100 },
            dust: { min: 30, max: 80 },
            artifactChance: 0.65,
            artifactMinTier: "uncommon",
            artifactMaxTier: "rare",
            scrollChance: 0.15
        },
        ascend: { dangerLevel: 180, artifactMinTier: "rare", artifactMaxTier: "epic" },
        color: "#aa3355"
    },
    {
        id: "immortal_palace",
        name: "Дворец Павшего Бессмертного",
        description: "Хозяин Дворца погиб много веков назад, а к вечерней трапезе в зале по-прежнему накрывают на двоих.",
        minRealm: 7,
        duration: 60,
        cultivationRealm: 7,
        entryCost: 100,
        dangerLevel: 200,
        daoSect: null,
        rewards: {
            stones: { min: 80, max: 250 },
            pills: { min: 5, max: 12 },
            essence: { min: 80, max: 200 },
            dust: { min: 60, max: 150 },
            artifactChance: 1.0,
            artifactMinTier: "rare",
            artifactMaxTier: "epic",
            techniqueChance: 0.05,
            scrollChance: 0.25
        },
        ascend: { dangerLevel: 300, artifactMinTier: "rare", artifactMaxTier: "epic" },
        color: "#eebb44"
    },
    {
        id: "sect_secret_realm",
        name: "Тайное Царство Секты",
        description: "У входа в это хранилище глава секты оставляет свою печать на пороге. Здесь хранят свитки, древние реликвии и наставления о Дао.",
        minRealm: 7,
        duration: 30,
        cultivationRealm: 7,
        dangerLevel: 120,
        daoSect: "current_sect",
        rewards: {
            stones: { min: 50, max: 150 },
            pills: { min: 4, max: 10 },
            essence: { min: 50, max: 120 },
            dust: { min: 40, max: 100 },
            artifactChance: 0.70,
            artifactMinTier: "rare",
            artifactMaxTier: "rare",
            scrollChance: 0.20
        },
        ascend: { dangerLevel: 220, artifactMinTier: "rare", artifactMaxTier: "rare" },
        requiresSectRank: "hall",
        color: "#cc8844"
    },
];
