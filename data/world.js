// ============================================================
// WORLD.JS — Эпохи, мировые события, вступительная история
// ============================================================

// === ЭПОХИ ===
// Мировое время не сбрасывается при перерождении — эпохи необратимы.
// Каждая жизнь проходит в эпохе, соответствующей текущему мировому году.
const ERAS = [
    // --- Смертный мир (первые жизни) ---
    {
        id: "peace",
        name: "Мирная Эпоха",
        startYear: 0,
        description: "В долинах стелется утренний туман. Секты набирают учеников, и по горным тропам опять тянутся караваны с лекарственными травами.",
        dangerWeight: 0.8,
        rewardWeight: 1.2,
        qiMultiplier: 1.0,
        color: "#4acc6a"
    },
    {
        id: "conflict",
        name: "Эпоха Конфликта",
        startYear: 300,
        description: "Старые обиды между сектами переросли в открытую вражду. Поодиночке через перевалы теперь мало кто ходит.",
        dangerWeight: 1.5,
        rewardWeight: 1.4,
        qiMultiplier: 1.0,
        color: "#cc7a3a"
    },
    {
        id: "invasion",
        name: "Демоническое Нашествие",
        startYear: 700,
        description: "Из разломов Бездны хлынули демонические звери. За одну ночь на перевалах исчезло несколько малых сект.",
        dangerWeight: 2.0,
        rewardWeight: 1.6,
        qiMultiplier: 0.9,
        color: "#cc4a4a"
    },
    {
        id: "golden",
        name: "Золотая Эра",
        startYear: 1500,
        description: "Общими силами секты отбили Нашествие. Открываются забытые тайные царства, духовные жилы вновь полны ци.",
        dangerWeight: 0.5,
        rewardWeight: 2.0,
        qiMultiplier: 1.3,
        color: "#eebb44"
    },
    {
        id: "twilight",
        name: "Сумерки Богов",
        startYear: 3000,
        description: "Древние печати слабеют. Сквозь трещины в камне сочится незнакомая ци. В советах старейшин всё чаще говорят о возвращении богов.",
        dangerWeight: 1.8,
        rewardWeight: 1.8,
        qiMultiplier: 1.1,
        color: "#aa4acc"
    },
    // --- Переходный период ---
    {
        id: "heavenly_schism",
        name: "Раскол Небес",
        startYear: 6000,
        description: "Небесный Двор раскололся. Бессмертные сражаются за власть над Дао, и даже отголоски их битв меняют облик смертного мира.",
        dangerWeight: 2.2,
        rewardWeight: 2.0,
        qiMultiplier: 1.2,
        color: "#cc5588"
    },
    {
        id: "desolation",
        name: "Эра Запустения",
        startYear: 12000,
        description: "Война опустошила горы. Духовные жилы иссякли. В развалинах великих сект ученики собирают крупицы ци из высохших трав.",
        dangerWeight: 1.5,
        rewardWeight: 1.0,
        qiMultiplier: 0.8,
        color: "#8a7a6a"
    },
    // --- Бессмертный мир ---
    {
        id: "awakening",
        name: "Пробуждение Древних",
        startYear: 25000,
        description: "Древние печати лопнули одна за другой. Из заточения вышли существа, чьи имена сохранились лишь на обломках каменных стел.",
        dangerWeight: 2.5,
        rewardWeight: 2.0,
        qiMultiplier: 1.4,
        color: "#cc8844"
    },
    {
        id: "immortal_war",
        name: "Война Бессмертных",
        startYear: 60000,
        description: "Кланы бессмертных воюют за осколки Небесного Дао. Чтобы питать запретные техники, они гасят звёзды.",
        dangerWeight: 3.0,
        rewardWeight: 2.2,
        qiMultiplier: 1.3,
        color: "#ee5544"
    },
    {
        id: "new_order",
        name: "Новый Порядок",
        startYear: 150000,
        description: "Девять Мудрецов учредили новый Небесный Двор. Его законы невозможно нарушить. Ци снова течёт ровно.",
        dangerWeight: 1.0,
        rewardWeight: 2.0,
        qiMultiplier: 1.6,
        color: "#88bbee"
    },
    // --- Высшие реалмы ---
    {
        id: "dao_erosion",
        name: "Разрушение Дао",
        startYear: 500000,
        description: "Небесное Дао рушится. Время петляет, и порой следствие опережает причину.",
        dangerWeight: 2.0,
        rewardWeight: 2.2,
        qiMultiplier: 1.5,
        color: "#bb66cc"
    },
    {
        id: "chaos",
        name: "Эра Хаоса",
        startYear: 2000000,
        description: "Границы миров рухнули. Их затопила ци Изначального Хаоса, которая древнее самих Небес.",
        dangerWeight: 3.5,
        rewardWeight: 2.5,
        qiMultiplier: 2.0,
        color: "#ff6688"
    },
];

// === МИРОВЫЕ СОБЫТИЯ ===
const WORLD_EVENTS = [
    // --- Ранние (смертный мир) ---
    {
        id: "demon_invasion",
        name: "Демоническое Нашествие",
        description: "Через перевалы идут стаи демонических зверей. Пастухи загоняют скот за храмовые стены. Опасности и ценные находки встречаются чаще.",
        duration: 100,
        modifiers: { dangerWeight: 2.0, rewardWeight: 1.5 },
        minYear: 200,
        color: "#cc4444"
    },
    {
        id: "heavenly_anomaly",
        name: "Небесная Аномалия",
        description: "Даже в пустой чаше оседают капли чистой ци. Медитация приносит в 1,8 раза больше ци.",
        duration: 50,
        modifiers: { qiMultiplier: 1.8 },
        minYear: 100,
        minRealm: 9,
        color: "#88ccff"
    },
    {
        id: "spirit_plague",
        name: "Чума Духовной Энергии",
        description: "Духовные травы чернеют прямо на корню. Медитация даёт на 30% меньше ци, зато пилюли действуют в полтора раза сильнее.",
        duration: 60,
        modifiers: { qiMultiplier: 0.7, pillEffect: 1.5 },
        minYear: 300,
        color: "#88aa44"
    },
    {
        id: "secret_realm",
        name: "Прилив Сокровищ Тайных Царств",
        description: "В известных тайных царствах пробудились залежи сокровищ. Походы, начатые во время прилива, получают +100% к базовой награде камнями, эссенцией, пылью и пилюлями в пределах общего бонуса +300%. Коэффициенты сохраняются до возвращения.",
        duration: 80,
        modifiers: { rewardWeight: 2.0, expeditionReward: 2.0 },
        minYear: 500,
        color: "#cc88ff"
    },
    {
        id: "sect_war",
        name: "Война Великих Сект",
        description: "Великие секты объявили друг другу войну. Казначеи скупают припасы на годы вперёд. Доход камней удвоен, опасности встречаются чаще.",
        duration: 80,
        modifiers: { dangerWeight: 1.5, stoneIncome: 2.0 },
        minYear: 400,
        color: "#cc6644"
    },
    // --- Средние ---
    {
        id: "star_rain",
        name: "Звёздный Дождь",
        description: "Над крышами до рассвета тянутся огненные следы. Медитация даёт в полтора раза больше ци, ценные находки встречаются чаще.",
        duration: 40,
        modifiers: { qiMultiplier: 1.5, rewardWeight: 1.5 },
        minYear: 800,
        color: "#aaaaff"
    },
    {
        id: "spirit_tide",
        name: "Духовный Прилив",
        description: "В пересохших колодцах забили источники ци. Медитация даёт в 1,8 раза больше ци.",
        duration: 70,
        modifiers: { qiMultiplier: 1.8 },
        minYear: 1200,
        color: "#44ccaa"
    },
    // --- Поздние ---
    {
        id: "ancient_awakening",
        name: "Пробуждение Запечатанных",
        description: "Утром сторожа нашли двери древних темниц распахнутыми. На крутых склонах видны следы босых ног. Опасные встречи и находки участились.",
        duration: 120,
        modifiers: { dangerWeight: 2.5, rewardWeight: 2.0 },
        minYear: 2000,
        color: "#cc8844"
    },
    {
        id: "heavens_harmony",
        name: "Гармония Небес и Земли",
        description: "В обоих мирах одновременно рассвело. Пока ци Неба и Земли течёт в лад, медитация приносит в 2,5 раза больше ци.",
        duration: 60,
        modifiers: { qiMultiplier: 2.5 },
        minYear: 3000,
        color: "#eedd88"
    },
    // --- Бессмертный тир ---
    {
        id: "abyss_rift",
        name: "Разлом Бездны",
        description: "Края нового разлома усеяны духовными камнями. Их собирают до сумерек, пока из щелей не полезли твари. Доход камней утроен, опасности и находки встречаются чаще.",
        duration: 150,
        modifiers: { dangerWeight: 3.0, stoneIncome: 3.0, rewardWeight: 2.0 },
        minYear: 5000,
        color: "#882244"
    },
    {
        id: "dao_descent",
        name: "Нисхождение Дао",
        description: "В узоре прожилок на каждом листе проступает Небесное Дао. Медитация приносит втрое больше ци.",
        duration: 30,
        modifiers: { qiMultiplier: 3.0 },
        minYear: 10000,
        color: "#ffdd44"
    },
    {
        id: "void_collapse",
        name: "Коллапс Пустоты",
        description: "На другом берегу реки исчез целый уезд. Водой к пристани прибивает запечатанные ларцы. Опасности и находки участились.",
        duration: 80,
        modifiers: { dangerWeight: 2.5, rewardWeight: 2.0 },
        minYear: 30000,
        color: "#6644aa"
    },
    {
        id: "primordial_storm",
        name: "Изначальная Буря",
        description: "Из разрывов в небе хлещет ци Изначального Хаоса. Медитация и годовой доход камней удвоены. Опасные встречи и находки участились.",
        duration: 100,
        modifiers: { qiMultiplier: 2.0, dangerWeight: 2.0, rewardWeight: 2.0, stoneIncome: 2.0 },
        minYear: 100000,
        color: "#ff88aa"
    },
];

// === ВСТУПЛЕНИЕ ===
const INTRO_LINES = [
    "У вас в деревне за хворостом ходили до рассвета. Однажды в дупле старого дерева вы нащупали свиток, обвязанный выцветшей красной нитью.",
    "Дождь размыл почти все знаки. Уцелела фигурка человека и четыре точки у него под рёбрами. Вы сели под деревом и на четыре счёта втянули холодный воздух.",
    "На миг между ладонями стало тепло. Вы впервые ощутили ци.",
];
