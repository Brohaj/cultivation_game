// ============================================================
// FORMATIONS.JS — Культивационные формации (выбор до 3 за жизнь)
// Сбрасываются при перерождении. Стратегический выбор каждый ран.
// ============================================================

const MAX_FORMATION_SLOTS = 3;

const CULT_FORMATIONS = [
    {
        id: "qiPillar",
        name: "Нефритовый Столб Ци",
        description: "В нефрите из Леса Духовных Трав золотые жилки сходятся, как у листа. По ним рассеянная ци стекается к основанию столба.",
        effectKey: "qi",
        effectPerLevel: 0.10,   // +10% ци за уровень
        baseCost: 40,
        costPerLevel: 25,
        maxLevel: 20,
        sect: "jade_purity",
        color: "#4acc6a"
    },
    {
        id: "breakthroughAltar",
        name: "Алтарь Прорыва",
        description: "На месте первого прорыва основателя Нефритовой Чистоты в камне остались два следа босых ног. Встать точно в них трудно даже старейшинам.",
        effectKey: "breakthroughBonus",
        effectPerLevel: 0.004,  // +0.4% шанс прорыва за уровень
        baseCost: 100,
        costPerLevel: 70,
        maxLevel: 20,
        sect: "jade_purity",
        color: "#aa44cc"
    },
    {
        id: "bodyPagoda",
        name: "Пагода Закалки",
        description: "В основание пагоды у Пещеры Древнего Зверя вдавлены две ладони. Когда ци сгущается, камень между ними теплеет.",
        effectKey: "qi",
        effectPerLevel: 0.04,
        baseCost: 80,
        costPerLevel: 50,
        maxLevel: 20,
        sect: "crimson_flame",
        color: "#cc7a3a"
    },
    {
        id: "bladeArena",
        name: "Арена Тысячи Клинков",
        description: "Орден Алого Пламени вымостил арену камнем из Пещеры Древнего Зверя. От клинков остались зарубки. Одну глубокую борозду в камне нашли ещё до начала работ.",
        effectKey: "combatPower",
        effectPerLevel: 0.03,   // +3% боевая мощь за уровень
        baseCost: 90,
        costPerLevel: 55,
        maxLevel: 20,
        sect: "crimson_flame",
        color: "#cc4a3a"
    },
    {
        id: "alchemyFurnace",
        name: "Алхимическая Печь",
        description: "На чертеже печи из Руин Забытой Секты указан даже размер скамейки у мехов. Наследники всё воспроизвели в точности. Лишь подросший ученик попросил новую скамейку.",
        effectKey: "pillEffect",
        effectPerLevel: 0.05,   // +5% ци от обычных пилюль, пороги рецептов в game/moon.js
        baseCost: 100,
        costPerLevel: 60,
        maxLevel: 20,
        sect: "moon_lake",
        color: "#ee7744"
    },
    {
        id: "wisdomLibrary",
        name: "Библиотека Мудрости",
        description: "В Лунном Озере свитки из Руин переписывают вместе с пометками на полях. Порой весь смысл рецепта в одном слове, приписанном чужой рукой.",
        effectKey: "techXpSpeed",
        effectPerLevel: 0.05,   // +5% скорость техник за уровень
        baseCost: 90,
        costPerLevel: 55,
        maxLevel: 20,
        sect: "moon_lake",
        color: "#66ccff"
    },
    {
        id: "wardCircle",
        name: "Круг Подавления Демонов",
        description: "Круг начерчен весь. В темноте видно, до какой руны хватает вашего Дао. Если душа осквернена, каждая руна светится вполсилы.",
        effectKey: "demonReduction",
        effectPerLevel: 0.0125,
        // На уровнях 8 / 12 / 16 суммарная защита равна 10 / 17 / 25 п. п.
        effectAtLevel: level => (5 * Math.min(level, 8)
            + 7 * Math.max(0, Math.min(level, 12) - 8) + 8 * Math.max(0, level - 12)) / 400,
        baseCost: 80,
        costPerLevel: 50,
        maxLevel: 16,
        sect: "abyss_cult",
        color: "#cc5a7a"
    },
    {
        id: "absorptionAltar",
        name: "Алтарь Поглощения",
        description: "Кто положит на чёрный камень Бездны трофей, тот снова услышит шум минувшей схватки. На этот раз можно различить и шаги тех, кто успел уйти.",
        effectKey: "dangerReward",
        effectPerLevel: 0.05,   // +5% награды за опасные события за уровень
        baseCost: 100,
        costPerLevel: 65,
        maxLevel: 20,
        sect: "abyss_cult",
        color: "#8a44aa"
    },
    {
        id: "realmGate",
        name: "Врата Тайного Царства",
        description: "Отшельник соединил тропы тайных царств там, где сходятся ветры. Через открытые врата осенние листья порой летят навстречу весеннему пуху.",
        effectKey: "expeditionSpeed",
        effectPerLevel: 0.06,   // +6% скорости за уровень; длительность = база / (1 + скорость)
        baseCost: 150,
        costPerLevel: 80,
        maxLevel: 20,
        sect: "hidden_hermit",
        color: "#5aaacc"
    },
    {
        id: "fateHall",
        name: "Зал Судьбы",
        description: "На Вершине Ветров видны нити прожитой жизни. На одной завязаны сотни узлов. На другой всего один, да только к нему тянутся десятки чужих нитей.",
        effectKey: "karmaBonus",
        effectPerLevel: 0.04,   // +4% кармы за уровень
        baseCost: 120,
        costPerLevel: 80,
        maxLevel: 20,
        sect: "hidden_hermit",
        color: "#eebb44"
    },
];
