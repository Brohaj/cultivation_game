// ============================================================
// PRESTIGE.JS — Тела перерождения, вознесение тел, кармические улучшения
// Зависит от: core.js (TIER_ORDER), milestones.js (MILESTONES)
// ============================================================

// === ТЕЛА ПЕРЕРОЖДЕНИЯ ===
// Тиры: 0 (всегда), 1 (1 reb), 2 (2 reb), 3 (3 reb), 4 (5 reb), 5 (7 reb), 6 (10 reb)
// В каждом тире — 2 тела на выбор (кроме тир 0)
// Каждое тело имеет уникальный перк (perk) помимо стартовых бонусов

const REBIRTH_BODIES = [
    // === ТИР 0: всегда доступен ===
    {
        id: "peasant",
        name: "Обычный Крестьянин",
        tier: 0,
        description: "В деревне у подножия гор старую бумагу берегут для заклейки окон. Этот свиток с наставлениями о дыхании вы успели отложить.",
        opening: "Под соломенной крышей капает в миску. В паузах между каплями вы разбираете знаки на старом свитке. Руки сами расправляют ломкие края.",
        requirement: null,
        bonuses: {},
        minRootTier: null,
        startRealm: 0,
        startTechniques: [],
        karmaBonus: 0.25,
        perk: "karmaBonus",       // +25% карма (быстрые циклы)
        perkDesc: "+25% карма",
        color: "#888"
    },

    // === ТИР 1: первое перерождение ===
    {
        id: "merchant_son",
        name: "Сын Торговца",
        tier: 1,
        description: "Отец знал по имени каждого возницу на перевале. Когда лавка перешла к вам, они по очереди зашли спросить, чем помочь.",
        opening: "Вместе с ключами от лавки вам досталась отцовская книга долгов. Последняя запись сделана в день вашего рождения. «Должен сыну один день на реке».",
        requirement: { milestones: ["realm_5", "stones_100"], rebirths: 1 },
        bonuses: { stones: 25, luck: 2 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: [],
        karmaBonus: 0.1,
        perk: "stoneIncome",      // доход камней x1.3, формации -20%, обмен ресурсов, ×2 вклад секты
        perkDesc: "Доход камней x1.3, формации -20%, обмен ресурсов, вклад секты ×2",
        color: "#cc9"
    },
    {
        id: "wanderer_disciple",
        name: "Ученик Бродячего Мастера",
        tier: 1,
        description: "На спуске учитель велел вам с каждым шагом укрывать колени слоем ци. За три перевала вы освоили Железное Тело. Название узнали гораздо позже.",
        opening: "Учитель всегда шёл на полшага впереди. В детстве вам приходилось бежать за ним в гору. Сегодня на перевале вы впервые услышали, как за спиной стукнул его посох.",
        requirement: { milestones: ["win_combat", "realm_5"], rebirths: 1 },
        bonuses: { strength: 5, spirit: 3 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: ["iron_body", "body_masters_legacy"],
        startTechLevels: { iron_body: 2 },
        karmaBonus: 0,
        perk: "xpSpeed",          // эксклюзивная техника усиливает медитацию и XP техник
        perkDesc: "«Техника Железного Тела» II уровня и «Наследие Бродячего Мастера» (скорость медитации и опыт техник)",
        color: "#8ac"
    },

    // === ТИР 2: 2 перерождения ===
    {
        id: "alchemist_heir",
        name: "Наследник Алхимика",
        tier: 2,
        description: "От деда вам достались печь, запас лекарственных трав и книга рецептов. Почти на каждой странице видны следы ваших детских пальцев.",
        opening: "В дедовой печи давно остыл пепел. Стоило открыть заслонку, как из щели потянуло горькой сливой. Так пахли дни, когда дед разрешал вам раздувать мехи.",
        requirement: { milestones: ["realm_6", "ten_breakthroughs"], rebirths: 2 },
        bonuses: { spirit: 2, pills: 4, stones: 10 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: [],
        karmaBonus: 0.05,
        perk: "alchemist",        // рефайн 4:1, перенос 50% пыли/эссенции, разбор +50%
        perkDesc: "Рефайн пилюль 4:1, перенос 50% пыли/эссенции, базовая добыча при разборе +50%",
        color: "#8c8"
    },
    {
        id: "wandering_warrior",
        name: "Странствующий Воин",
        tier: 2,
        description: "Вы выросли при караванах. Пока другие дети учились считать на камешках, вы считали всадников на дальнем склоне.",
        opening: "На постоялом дворе новый хозяин. Вмятина от вашего кулака всё ещё на воротах. Теперь вы умеете остановить удар за волос до дерева.",
        requirement: { milestones: ["win_combat", "realm_6"], rebirths: 2 },
        bonuses: { strength: 6, spirit: 2, stones: 15 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: ["thunder_fist"],
        karmaBonus: 0.05,
        perk: "warrior",          // экспедиции -5%, боевая мощь x1.3, освоение царств быстрее
        perkDesc: "Скорость экспедиций +5%, боевая мощь x1.3. Для углубления царств нужно на 10% меньше успешных походов.",
        color: "#c66"
    },

    // === ТИР 3: 3 перерождения ===
    {
        id: "demon_heir",
        name: "Сосуд Небесного Демона",
        tier: 3,
        description: "В ваших жилах течёт кровь Небесного Демона. Стоит пораниться, и голод, который обычно удаётся унять, просыпается снова.",
        opening: "Повитуха поклялась, что в час вашего рождения в комнате забилось ещё одно сердце. Сегодня среди ночи вы услышали его сами. Оно ждало, пока вы уснёте.",
        requirement: { milestones: ["realm_7", "failed_break"], rebirths: 3 },
        bonuses: { strength: 8, spirit: 2, luck: 1, stones: 20 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: [],
        karmaBonus: 0.25,
        perk: "demonPact",        // +25% карма, +боевая мощь, но демон жрёт 50% статов
        perkDesc: "+25% карма, боевая мощь x1.5, но демон пожирает 50% статов",
        color: "#8a2a4a"
    },
    {
        id: "dao_hermit",
        name: "Отшельник Дао",
        tier: 3,
        description: "Десятилетиями вы разбирали в затворе один свиток. На пустых полях поместилось всё, что вы поняли о Дао.",
        opening: "За годы затвора сосна у входа успела заслонить солнце. Пора бы срубить нижнюю ветвь. Поразмыслив, вы перетащили подстилку на другую сторону пещеры.",
        requirement: { milestones: ["realm_7", "five_techniques"], rebirths: 3 },
        bonuses: { spirit: 6, luck: 2, stones: 20 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: ["body_dao_insight"],
        karmaBonus: 0.1,
        perk: "daoInsight",       // вознесение техник -30% эссенции, техника +qi/breakthrough
        perkDesc: "Вознесение техник -30% эссенции, техника «Прозрение Дао»",
        color: "#a8f"
    },

    // === ТИР 4: 5 перерождений ===
    {
        id: "sect_genius",
        name: "Гений Секты",
        tier: 4,
        description: "Старейшины знают вас с рождения. В зале для занятий до сих пор хранят дощечку, на которой вы в детстве исправили ошибку наставника.",
        opening: "Старейшины спорят, кому выпадет честь наставлять вас. Посреди спора самый старый из них присаживается рядом и просит ещё раз показать, как вы дышите.",
        requirement: { milestones: ["joined_sect", "realm_8"], rebirths: 5 },
        bonuses: { spirit: 8, strength: 3, luck: 2, stones: 40, pills: 3 },
        minRootTier: null,
        startRealm: 1,
        startTechniques: ["body_sect_prodigy"],
        karmaBonus: 0.15,
        perk: "sectProdigy",      // любая секта с realm 0, вклад заданий x1.5, техника
        perkDesc: "Можно вступить в секту со ступени Смертного, если выполнены остальные условия. Вклад ×1,5. Стартовая техника «Печать Гениального Ученика».",
        color: "#a8c"
    },
    {
        id: "fortune_child",
        name: "Дитя Фортуны",
        tier: 4,
        description: "В гороскопе на день вашего рождения гадатель оставил одну строчку. «Если опоздает к переправе, не торопите».",
        opening: "Ночью вы встали напиться. За спиной что-то треснуло. К тому времени, как вы вернулись с кувшином, на постели уже лежала потолочная балка.",
        requirement: { milestones: ["realm_8", "age_1000"], rebirths: 5 },
        bonuses: { luck: 10, spirit: 4, stones: 30 },
        minRootTier: null,
        startRealm: 0,
        startTechniques: ["body_fortune_star"],
        karmaBonus: 0.1,
        perk: "fortuneBreak",
        perkDesc: "−45 п. п. к риску встречи с внутренним демоном, +8 п. п. к шансу прорыва. Стартовая техника «Благословение Счастливой Звезды».",
        color: "#eebb44"
    },

    // === ТИР 5: 7 перерождений ===
    {
        id: "ancient_smith",
        name: "Кузнец Древних",
        tier: 5,
        description: "В прежней жизни вы ковали оружие богов. Лица заказчиков стёрлись из памяти, а руки по-прежнему помнят вес молота.",
        opening: "На рынке вам дали подержать обломок небесного клинка. Большой палец сразу нащупал под ржавчиной крошечную зарубку. Так вы когда-то ставили своё клеймо.",
        requirement: { milestones: ["realm_9", "age_1000"], rebirths: 7 },
        bonuses: { strength: 8, spirit: 5, stones: 50 },
        minRootTier: null,
        startRealm: 1,
        startTechniques: [],
        karmaBonus: 0.1,
        perk: "masterSmith",      // failstacks сохраняются, заточка +10%, разбор x2
        perkDesc: "Воля Дао сохраняется, заточка +10% шанс, базовая добыча при разборе x2",
        color: "#c93"
    },
    {
        id: "heavens_child",
        name: "Дитя Небес",
        tier: 5,
        description: "В ночь вашего рождения над горами стоял золотой свет. С тех пор вам легче других различить тропу к тайному царству.",
        opening: "В день вашего рождения золотой свет стоял над долиной до полуночи. С тех пор в каждой горной гряде вы замечаете тонкий просвет, словно кто-то оставил дверь приоткрытой.",
        requirement: { milestones: ["immortal", "age_1000"], rebirths: 7 },
        bonuses: { strength: 6, spirit: 6, luck: 5, stones: 60, pills: 3 },
        minRootTier: "uncommon",
        startRealm: 1,
        startTechniques: ["body_fortune_star"],
        karmaBonus: 0.15,
        perk: "heavenExplorer",   // экспедиции -10%, артефакт тир +1 при дропе
        perkDesc: "Скорость экспедиций +10%, артефакты из экспедиций +1 тир в пределах локации",
        color: "#ec8"
    },

    // === ТИР 6: 10 перерождений ===
    {
        id: "ancient_reincarnation",
        name: "Реинкарнация Древнего",
        tier: 6,
        description: "Вы не всегда узнаёте города, которые помните с прошлых рождений. Зато безошибочно находите под мостовой старые узлы формаций.",
        opening: "Каменщики спорят, как поднять рухнувшие ворота. Вы чертите палкой на песке схему старой лебёдки и только потом вспоминаете, кто строил эти ворота в первый раз.",
        requirement: { milestones: ["immortal", "age_10000"], rebirths: 10 },
        bonuses: { strength: 15, spirit: 15, luck: 10, stones: 150, pills: 5 },
        minRootTier: "rare",
        startRealm: 2,
        startTechniques: ["thunder_fist"],
        karmaBonus: 0.2,
        perk: "ancientPower",     // формации стартуют с +2 уровнями
        perkDesc: "Формации +2 стартовых уровня",
        color: "#fc8"
    },
    {
        id: "golden_arhat",
        name: "Золотой Архат",
        tier: 6,
        description: "Вы уже достигли просветления. И всё же, услышав, как кто-то по другую сторону храмовой стены зовёт на помощь, решили вернуться.",
        opening: "Когда стих последний храмовый колокол, вы всё ещё слышали за стеной плач ребёнка. Ради этого голоса вы и вернулись в мир.",
        requirement: { milestones: ["immortal", "age_10000"], rebirths: 10 },
        bonuses: { spirit: 20, luck: 8, stones: 100, pills: 8 },
        minRootTier: "rare",
        startRealm: 2,
        startTechniques: ["body_golden_sutra"],
        karmaBonus: 0.5,
        perk: "arhatWisdom",      // +50% карма, кармические улучшения +1 бесплатный уровень
        perkDesc: "+50% карма, численные кармические бонусы +1 бесплатный уровень",
        color: "#ffe066"
    },
];

// === ВОЗНЕСЕНИЕ ТЕЛ ===
// Тир 2+ тела можно возносить за карму (3 уровня)
// Каждый уровень усиливает уникальный перк

const BODY_ASCENSIONS = {
    // --- Тир 2 ---
    alchemist_heir: [
        { level: 1, cost: 40,  name: "Мастер Зелий", desc: "75% пыли и эссенции переносится в следующую жизнь", perkUpgrade: { carryOver: 0.75, disassembleBonus: 0.5 } },
        { level: 2, cost: 80,  name: "Великий Алхимик", desc: "100% переносится, базовая добыча при разборе x2", perkUpgrade: { carryOver: 1.0, disassembleBonus: 1.0 } },
        { level: 3, cost: 150, name: "Архиалхимик", desc: "100% переносится, базовая добыча при разборе x3, авто-рефайн пилюль", perkUpgrade: { carryOver: 1.0, disassembleBonus: 2.0, autoRefine: true } },
    ],
    wandering_warrior: [
        { level: 1, cost: 40,  name: "Закалённый Воин", desc: "Скорость экспедиций +10%, для углубления царств на 15% меньше успешных походов. В опасных царствах для качества артефакта берётся лучший из 2 бросков. Пространственное Кольцо: 10 артефактов в следующую жизнь", perkUpgrade: { expeditionSpeed: 0.10, expeditionProgressReduction: 0.15, artifactQualityRolls: 2, carryArtifacts: 10 } },
        { level: 2, cost: 80,  name: "Полководец Дорог", desc: "Скорость экспедиций +20%, для углубления царств на 20% меньше успешных походов. В опасных царствах для качества артефакта берётся лучший из 3 бросков. Пространственное Кольцо: 20 артефактов в следующую жизнь", perkUpgrade: { expeditionSpeed: 0.20, expeditionProgressReduction: 0.20, artifactQualityRolls: 3, carryArtifacts: 20 } },
        { level: 3, cost: 150, name: "Бессмертный Странник", desc: "Скорость экспедиций +30%, для углубления царств на 25% меньше успешных походов. В опасных царствах для качества артефакта берётся лучший из 4 бросков. Пространственное Кольцо: 30 артефактов в следующую жизнь, авто-экспедиции", perkUpgrade: { expeditionSpeed: 0.30, expeditionProgressReduction: 0.25, artifactQualityRolls: 4, carryArtifacts: 30, autoExpedition: true } },
    ],

    // --- Тир 3 ---
    demon_heir: [
        { level: 1, cost: 60,  name: "Пробуждение Демонической Ци", desc: "+30% карма, боевая мощь x1.8, демон жрёт 50% статов", perkUpgrade: { karmaBonus: 0.30, combatMult: 1.8, demonStatPct: 0.5 } },
        { level: 2, cost: 120, name: "Владыка Внутреннего Демона", desc: "+40% карма, мощь x2.0, демон жрёт 50% статов, мин. корень: Редкий", perkUpgrade: { karmaBonus: 0.40, combatMult: 2.0, demonStatPct: 0.5, minRoot: "rare" } },
        { level: 3, cost: 200, name: "Небесный Демон", desc: "+50% карма, мощь x2.5, демон жрёт 50% статов, старт с 1 ступени, мин. корень: Редкий", perkUpgrade: { karmaBonus: 0.50, combatMult: 2.5, demonStatPct: 0.5, startRealm: 1, minRoot: "rare" } },
    ],
    dao_hermit: [
        { level: 1, cost: 60,  name: "Мудрец Дао", desc: "Вознесение техник стоит на 40% меньше эссенции", perkUpgrade: { ascendDiscount: 0.4 } },
        { level: 2, cost: 120, name: "Хранитель Дао", desc: "Вознесение на 50% дешевле, стартовая техника Редкого ранга", perkUpgrade: { ascendDiscount: 0.5, startTechTier: "rare" } },
        { level: 3, cost: 200, name: "Воплощение Дао", desc: "Вознесение на 60% дешевле, старт с 1 ступени, стартовая Эпическая техника, авто-вознесение техник", perkUpgrade: { ascendDiscount: 0.6, startRealm: 1, autoAscendTech: true, startTechTier: "epic" } },
    ],

    // --- Тир 4 ---
    sect_genius: [
        { level: 1, cost: 40, name: "Первый Ученик",
          desc: "Возврат в это тело со ступени «Формирование Души». При вступлении в секту вы становитесь Внутренним Учеником.",
          perkUpgrade: { contributionMult: 1.5, startRank: 1, returnRealm: 5 } },
        { level: 2, cost: 60, name: "Старейшина Секты",
          desc: "Внутренний Ученик. Поручения раз в 14 лет. Каждая освоенная техника вашей секты в активном слоте даёт +4 п. п. к шансу прорыва, всего до +8 п. п.",
          perkUpgrade: { contributionMult: 1.5, startRank: 1, returnRealm: 5, missionCdReduction: 0.3, masteryBonus: 0.04 } },
        { level: 3, cost: 100, name: "Патриарх Секты",
          desc: "Ядровой Ученик. Обе техники секты доступны при вступлении. Поручения раз в 12 лет. Корень не ниже Необычного. За каждую активную освоенную технику секты +4 п. п. к шансу прорыва, всего до +8 п. п.",
          perkUpgrade: { contributionMult: 1.5, startRank: 2, returnRealm: 5, missionCdReduction: 0.5, masteryBonus: 0.04, minRoot: "uncommon" } },
    ],
    fortune_child: [
        { level: 1, cost: 80,  name: "Избранник Судьбы", desc: "−55 п. п. к риску встречи с внутренним демоном, +13 п. п. к шансу прорыва", perkUpgrade: { demonReduction: 0.55, breakthroughBonus: 0.13 } },
        { level: 2, cost: 160, name: "Любимец Небес", desc: "−70 п. п. к риску встречи с внутренним демоном, +18 п. п. к шансу прорыва, +5 удачи", perkUpgrade: { demonReduction: 0.70, breakthroughBonus: 0.18, bonusLuck: 5 } },
        { level: 3, cost: 300, name: "Повелитель Удачи", desc: "−85 п. п. к риску встречи с внутренним демоном, +23 п. п. к шансу прорыва, +10 удачи", perkUpgrade: { demonReduction: 0.85, breakthroughBonus: 0.23, bonusLuck: 10 } },
    ],

    // --- Тир 5 ---
    ancient_smith: [
        { level: 1, cost: 120, name: "Мастер Реликвий", desc: "Шанс заточки +15%, шанс понижения уровня −50%", perkUpgrade: { enhanceBonus: 0.15, downgradeReduction: 0.5 } },
        { level: 2, cost: 250, name: "Кузнец Богов", desc: "Шанс заточки +20%, безопасная заточка до +5, слияние на 20% дешевле", perkUpgrade: { enhanceBonus: 0.20, safeEnhance: 5, fusionDiscount: 0.2 } },
        { level: 3, cost: 500, name: "Создатель Легенд", desc: "Шанс заточки +25%, безопасная заточка до +7, слияние на 40% дешевле", perkUpgrade: { enhanceBonus: 0.25, safeEnhance: 7, fusionDiscount: 0.4 } },
    ],
    heavens_child: [
        { level: 1, cost: 120, name: "Посланник Небес", desc: "Скорость экспедиций +20%, тир артефактов +1 в пределах локации, мин. корень: Редкий", perkUpgrade: { expeditionSpeed: 0.20, artifactTierBonus: 1, minRoot: "rare" } },
        { level: 2, cost: 250, name: "Наследник Небес", desc: "Скорость экспедиций +30%, тир +1 в пределах локации, доп. артефакт из экспедиций", perkUpgrade: { expeditionSpeed: 0.30, artifactTierBonus: 1, extraArtifact: true, minRoot: "rare" } },
        { level: 3, cost: 500, name: "Небесный Владыка", desc: "Скорость экспедиций +40%, тир +2 в пределах локации, доп. артефакт, старт со 2 ступени", perkUpgrade: { expeditionSpeed: 0.40, artifactTierBonus: 2, extraArtifact: true, minRoot: "rare", startRealm: 2 } },
    ],

    // --- Тир 6 ---
    ancient_reincarnation: [
        { level: 1, cost: 200, name: "Пробуждённый Древний", desc: "Формации начинаются с 3 уровня, мин. корень: Эпический", perkUpgrade: { formationBonus: 3, minRoot: "epic" } },
        { level: 2, cost: 400, name: "Вечный Древний", desc: "Формации с 5 уровня, старт с 3 ступени, мин. корень: Эпический", perkUpgrade: { formationBonus: 5, startRealm: 3, minRoot: "epic" } },
        { level: 3, cost: 800, name: "Изначальный", desc: "Формации с 7 уровня, +1 слот формаций, старт с 3 ступени, мин. корень: Эпический, +20 ко всем характеристикам", perkUpgrade: { formationBonus: 7, formationSlots: 1, startRealm: 3, minRoot: "epic", bonusStats: 20 } },
    ],
    golden_arhat: [
        { level: 1, cost: 200, name: "Просветлённый Архат", desc: "+60% кармы, численные кармические бонусы +1 бесплатный уровень, вознесение тел на 20% дешевле", perkUpgrade: { karmaBonus: 0.6, freeUpgradeLevel: 1, bodyAscendDiscount: 0.2 } },
        { level: 2, cost: 400, name: "Алмазный Архат", desc: "+75% кармы, численные кармические бонусы +2 уровня, вознесение на 30% дешевле", perkUpgrade: { karmaBonus: 0.75, freeUpgradeLevel: 2, bodyAscendDiscount: 0.3 } },
        { level: 3, cost: 800, name: "Будда Дао", desc: "+100% кармы, численные кармические бонусы +2 уровня, вознесение на 50% дешевле, старт с 3 ступени", perkUpgrade: { karmaBonus: 1.0, freeUpgradeLevel: 2, bodyAscendDiscount: 0.5, startRealm: 3 } },
    ],
};

// === КАРМИЧЕСКИЕ УЛУЧШЕНИЯ ===

const KARMA_QI_UPGRADE = {
    id: "enlightenment", name: "Течение ци",
    description: "Медитация даёт +5/10/15/25/35% ци. В режиме «По Дао» с Золотого Ядра прибавка удваивается, если Дао хватает для прорыва, и исчезает, если его не хватает.",
    costs: [20, 30, 50, 80, 120], maxLevel: 5, effect: {},
    rates: [0, 0.05, 0.10, 0.15, 0.25, 0.35]
};

const KARMA_UPGRADES = [
    { id: "wealth",        name: "Кармическое Наследие",   description: "Стартовые ресурсы: 10 камней, 5 пилюль, 3 эссенции, 3 пыли (×2 за ур.)", costs: [5, 10, 20, 40, 80], maxLevel: 5, effect: { stones: 10, pills: 5, essence: 3, dust: 3 },
        effectMultiplier: 2 },
    { id: "memory", name: "Остаточная Память", description: "Каждый уровень даёт +2 к силе, духу и удаче. Со II уровня можно удвоить одну прибавку и уменьшить две другие вдвое.",
        costs: [15, 25, 45, 80], maxLevel: 4, effect: {} },
    KARMA_QI_UPGRADE,
    { id: "talent",        name: "Врождённый Талант",       description: "+10% скорость XP техник",   cost: 25,  maxLevel: 6,  effect: { techXpSpeed: 0.10 } },
    { id: "artifactMemory", name: "Память Артефактов",       description: "Сохранить лучшие экипированные артефакты при перерождении (+1/ур.). Приоритет: слияние, заточка, тир.", cost: 50, maxLevel: 4, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes("realm_3"),
        requirementHint: "Требуется: достичь Закладки Основания" },
    { id: "timeFlow",       name: "Ускорение Потока",        description: "+25% скорость течения времени", cost: 100, maxLevel: 5, effect: { timeFlow: 0.25 },
        requirement: (g) => g.prestige.permanentMilestones.includes("realm_5"),
        requirementHint: "Требуется: достичь Зарождающейся Души" },
    { id: "earlyRebirth",   name: "Ранняя Мудрость",        description: "Снижение минимального возраста рассеивания на 10 лет", cost: 15, maxLevel: 10, effect: {} },
    { id: "techSlots",      name: "Расширение Сознания",    description: "+1 слот техники", costs: [20, 40, 60, 80, 100], maxLevel: 5, effect: {} },
    { id: "pathMemory", name: "Память Пути", description: "Начните жизнь с Очищения Ци, Закладки Основания или Золотого Ядра. Более высокая ступень тела сохраняется.",
        costs: [10, 100, 200], maxLevel: 3, effect: { startRealm: 1 },
        effectPerLevel: [{ startRealm: 1 }, { startRealm: 2 }, { startRealm: 3 }] },
    { id: "daoCall", name: "След прежнего Дао", description: "В одной знакомой секте тренировки дают +50% опыта Дао на 4 уровня дольше за каждый уровень улучшения, до вашего рекорда.",
        costs: [30, 60, 110], maxLevel: 3, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes("realm_4"),
        requirementHint: "Требуется: достичь Золотого Ядра" },
    { id: "elementChoice",  name: "Память Стихий",           description: "Выбирать элементы духовного корня при перерождении", cost: 80, maxLevel: 1, effect: { elementChoice: true },
        requirement: (g) => g.prestige.permanentMilestones.includes("sect_all_visited"),
        requirementHint: "Требуется: вступить в 3 разные секты" },
    { id: "formationSlot",  name: "Расширение Формаций",     description: "+1 слот активных формаций", costs: [200, 300], maxLevel: 2, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes("realm_7"),
        requirementHint: "Требуется: достичь Слияния с Пустотой" },
    { id: "pastLifeBook", name: "Книга прошлых жизней", description: "Выберите знакомую технику вместо Дыхания. Она откроется на нужной ступени. На II уровне вознесённый в этой жизни свиток начнёт следующую на одно качество выше исходного.",
        costs: [40, 80], maxLevel: 2, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('three_techniques'), requirementHint: "Требуется: изучить три техники" },
    { id: "formationRank", name: "Доверие старейшин", description: "Во всех сектах второй чертёж формации доступен на ранг раньше — с Ядрового Ученика вместо Старейшины.", cost: 80, maxLevel: 1, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('joined_sect'), requirementHint: "Требуется: вступить в секту" },
    { id: "formationRespec", name: "Пересмотр пути", description: "Раз за жизнь замените формацию с потерей её уровней. На II уровне половина потраченных камней идёт на развитие новой формации.",
        costs: [60, 60], maxLevel: 2, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('first_formation'), requirementHint: "Требуется: развить формацию до 1 уровня" },
    { id: "practiceSchedule", name: "Расписание практики", description: "Смена занятий по целям ци, Дао и характеристики. Прорывы остаются ручными.", cost: 50, maxLevel: 1, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('realm_4'), requirementHint: "Требуется: достичь Золотого Ядра" },
    { id: "mentorEye", name: "Глаз наставника", description: "Три видимых кандидата в ученики вместо двух. Состав не расширяется; найм оплачивается отдельно.", cost: 40, maxLevel: 1, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('joined_sect'), requirementHint: "Требуется: вступить в секту" },
    { id: "autoDiscipleHire", name: "Зов наставника", description: "Автоматически нанимает лучших доступных учеников на свободные места за камни. Сначала по качеству, затем по оставшимся годам жизни. Можно выключить в секте.", cost: 40, maxLevel: 1, effect: {},
        requirement: (g) => g.prestige.permanentMilestones.includes('joined_sect'), requirementHint: "Требуется: вступить в секту" },
];
