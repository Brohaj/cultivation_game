// ============================================================
// TECHNIQUES.JS — Все техники культивации
// Тиры и XP: core.js; бюджеты эффектов: game/techniques.js
// ============================================================

const CORE_TECHNIQUES = ["stone_meditation", "iron_body"];
const CORE_TECHNIQUE_PRICE = 30;

const TECHNIQUES = [
    // Культивационные (ци)
    {
        id: "basic_breathing",
        name: "Базовая Техника Дыхания",
        description: "Вдох на четыре счёта, короткая пауза. Поначалу вы загибаете пальцы. Однажды замечаете, что руки давно лежат на коленях.",
        tier: "common",
        type: "cultivation",
        element: null,
        maxLevel: 5,
        effects: { qi: 0.03 },
        requirement: null,
        source: "start",
        ascendNames: {
            uncommon: "Техника Глубокого Дыхания",
            rare:     "Дыхание Небесного Потока",
            epic:     "Дыхание Изначальной Ци",
            legendary:"Дыхание Великого Дао"
        },
        ascendDescriptions: {
            uncommon: "К четвёртому счёту тепло доходит до кончиков пальцев. Теперь вы можете удержать его и на выдохе.",
            rare:     "На вдохе вы чувствуете, как туман поднимается со дна ущелья. На выдохе он оседает росой на соснах.",
            epic:     "Между вдохом и выдохом вы улавливаете медленный пульс земли. На один его удар приходится целая смена времён года.",
            legendary:"Чтобы показать ученику, как дышит мир, мастер кладёт его ладонь себе на грудь и считает до четырёх."
        }
    },
    {
        id: "stone_meditation",
        name: "Медитация Каменного Будды",
        description: "У подножия Пагоды Закалки в камне отпечатались две ладони. Говорят, мастер наполнил меридианы ци к вечеру первого дня. А просидел там тридцать лет.",
        coreLesson: "Под ладонью едва заметно дрогнул стол. По дальней ножке спускался муравей.",
        tier: "uncommon",
        type: "cultivation",
        element: "earth",
        maxLevel: 8,
        effects: { qi: 0.04 },
        requirement: { realm: 1 },
        source: "event",
        ascendNames: {
            rare:     "Медитация Горного Владыки",
            epic:     "Незыблемость Древнего Пика",
            legendary:"Сознание Вечной Горы"
        },
        ascendDescriptions: {
            rare:     "Положите ладони на камень. Когда он согреется, попробуйте различить сквозь него шаги на тропе.",
            epic:     "Зимой перевал завалило снегом. Вы всё равно узнаёте шаги старого дровосека. Он нашёл обходную тропу по другую сторону горы.",
            legendary:"Дровосек давно умер. По тропе идут двое его правнуков. На том же крутом повороте оба перехватывают вязанку поудобнее."
        }
    },
    // Боевые
    {
        id: "thunder_fist",
        name: "Кулак Грома",
        description: "Сначала удар, потом гром. Ученики годами учатся выдыхать в этот короткий промежуток. Говорят, первым его уловил мастер, переживший Небесную Кару на вершине горы.",
        tier: "rare",
        type: "combat",
        element: "thunder",
        maxLevel: 10,
        effects: { combatPower: 0.05 },
        requirement: { realm: 3 },
        source: "event",
        ascendNames: {
            epic:     "Кулак Девяти Громов",
            legendary:"Небесная Кара Громовержца"
        }
    },
    // Защитные
    {
        id: "iron_body",
        name: "Техника Железного Тела",
        description: "На каждом выдохе под кожей ложится тонкая пластинка ци. Край одной прикрывает край другой. За миг до прорыва такой доспех уже не соберёшь.",
        coreLesson: "Вы разжали кулак. Тонкий слой ци остался на костяшках.",
        tier: "uncommon",
        type: "defense",
        element: null,
        maxLevel: 8,
        effects: { qiRetention: 0.0125 },
        requirement: { realm: 1 },
        source: "event",
        ascendNames: {
            rare:     "Тело Звёздного Металла",
            epic:     "Несокрушимая Оболочка Дао",
            legendary:"Тело Алмазного Архата"
        },
        ascendDescriptions: {
            rare:     "В темноте на сгибе локтя виден ряд крохотных искр. Мастер велит согнуть руку. Где погасла искра, там и брешь.",
            epic:     "При неудачном прорыве первой лопается пластинка над сердцем. Пока вы слышите звон, соседние уже сдвигаются, закрывая брешь.",
            legendary:"Увидев вмятину на наковальне, кузнец попросил вас снять рукавицу. Вы перевернули ладонь и показали ему линии судьбы."
        }
    },
    // Выживание
    {
        id: "wood_rejuvenation",
        name: "Восстановление Древесной Ци",
        description: "Пустите ци от ступней к пальцам рук. Так вода по корням Древа доходит до самых верхних листьев. С каждым кругом к телу понемногу возвращается весна.",
        tier: "rare",
        type: "cultivation",
        element: "wood",
        maxLevel: 10,
        effects: { lifespan: 0.03 },
        requirement: { realm: 3 },
        source: "event",
        ascendNames: {
            epic:     "Вечнозелёное Древо Жизни",
            legendary:"Корни Мирового Древа"
        }
    },
    // Высшие
    {
        id: "void_perception",
        name: "Восприятие Пустоты",
        description: "На Пике Облачного Журавля Мастер Юнь читал этот свиток вслух. Ученики записывали каждое слово. Потом он спросил, что они слышали в паузах.",
        tier: "epic",
        type: "cultivation",
        element: null,
        maxLevel: 12,
        effects: { qi: 0.04 },
        requirement: { realm: 6 },
        source: "chain",
        ascendNames: {
            legendary:"Всевидящее Око Пустоты"
        }
    },
    {
        id: "six_paths_breathing",
        name: "Дыхание Шести Путей",
        description: "Шесть путей сходятся в одном дыхании. Даже в разгар грозы мастер слышит, как по стеблю поднимается вода.",
        tier: "legendary",
        type: "cultivation",
        element: null,
        maxLevel: 15,
        effects: { breakthroughBonus: 0.008 },
        requirement: { realm: 8 },
        source: "chain"
    },
    {
        id: "sword_of_ten_thousand",
        name: "Десять Тысяч Мечей",
        description: "Один взмах клинка будит тени древних мечей. На камне после такого удара остаются борозды, удивительно похожие на следы когтей.",
        tier: "epic",
        type: "combat",
        element: null,
        maxLevel: 12,
        effects: { combatPower: 0.05 },
        requirement: { realm: 5 },
        source: "event",
        ascendNames: {
            legendary:"Бесконечный Меч Вечности"
        }
    },
    {
        id: "heavenly_shield",
        name: "Щит Небесного Дао",
        description: "Когда прорыв срывается, щит сворачивается внутрь и возвращает часть рассеянной ци в меридианы.",
        tier: "epic",
        type: "defense",
        element: null,
        maxLevel: 12,
        effects: { qiRetention: 0.009 },
        requirement: { realm: 7 },
        source: "event",
        ascendNames: {
            legendary:"Непроницаемый Барьер Небес"
        }
    },
    // Бессмертные техники
    {
        id: "immortal_dao_heart",
        name: "Сердце Бессмертного Дао",
        description: "На один удар сердца мастер успевает провести ци через всё тело. В долгом затворе по этому мерному стуку можно сверять водяные часы.",
        tier: "divine",
        type: "cultivation",
        element: null,
        maxLevel: 20,
        effects: { qi: 0.035 },
        requirement: { realm: 10 },
        source: "chain"
    },

    // === ЭКСКЛЮЗИВНЫЕ ТЕХНИКИ ПРИКЛЮЧЕНИЙ ===
    // Нельзя получить иначе, source: "adventure"

    {
        id: "ninth_flame",
        name: "Девятый огонь",
        description: "Хранители из долины под Нефритовыми горами берегут огонь на ветру. Даже когда пламя гаснет, в фитиле остаётся жар.",
        tier: "rare",
        type: "cultivation",
        element: "fire",
        maxLevel: 9,
        effects: { daoSpeed: 0.005, qiRetention: 0.008 },
        requirement: { realm: 3 },
        source: "adventure"
    },
    {
        id: "oblivion_memory",
        name: "Память Забвения",
        description: "На полях свитка из библиотеки Небесного Суда есть пометка «До рассвета прочесть дважды». Стоит перевернуть последнюю страницу, и за окном уже светло.",
        tier: "legendary",
        type: "cultivation",
        element: null,
        maxLevel: 10,
        effects: { timeSpeed: 0.006 },
        requirement: { realm: 9 },
        source: "adventure"
    },
    {
        id: "blood_moon_sutra",
        name: "Сутра Кровавой Луны",
        description: "У Чёрного Утёса строки на камне проступают в свете Кровавой Луны. Тот, кто прочёл сутру, умеет обратить боевой пыл противника в собственную силу.",
        tier: "legendary",
        type: "combat",
        element: null,
        maxLevel: 15,
        effects: { combatPower: 0.035 },
        requirement: { realm: 7 },
        source: "adventure"
    },
    {
        id: "mirror_soul_art",
        name: "Искусство Зеркальной Души",
        description: "В гладкой воде движение видно целиком. Отражение выдаёт и ту короткую заминку, которой сам мастер за собой не замечает.",
        tier: "epic",
        type: "cultivation",
        element: null,
        maxLevel: 12,
        effects: { daoSpeed: 0.0075 },
        requirement: { realm: 5 },
        source: "adventure"
    },

    // === ЭКСКЛЮЗИВНЫЕ ТЕХНИКИ ТЕЛ ПЕРЕРОЖДЕНИЯ ===
    // Нельзя получить иначе, source: "body"

    {
        id: "body_masters_legacy",
        name: "Наследие Бродячего Мастера",
        description: "На каждой развилке учитель стучал посохом по камню. Дальше дорогу выбирали вы. Так же он учил разбирать незнакомый приём.",
        tier: "uncommon",
        type: "cultivation",
        element: null,
        maxLevel: 8,
        effects: { qi: 0.02, techXpSpeed: 0.02 },
        requirement: null,
        source: "body",
        ascendNames: {
            rare:      "Путь Тысячи Учителей",
            epic:      "Наставление Бессмертного Странника",
            legendary: "Абсолютное Постижение"
        }
    },
    {
        id: "body_dao_insight",
        name: "Прозрение Дао",
        description: "Долгие годы вам мешала сосна у входа в пещеру. Потом вы заметили, что ци обходит камень так же легко, как её корни.",
        tier: "uncommon",
        type: "cultivation",
        element: null,
        maxLevel: 8,
        effects: { qi: 0.03, breakthroughBonus: 0.005 },
        requirement: null,
        source: "body",
        ascendNames: {
            rare:      "Око Дао",
            epic:      "Прорыв Сквозь Иллюзии",
            legendary: "Абсолютное Прозрение"
        }
    },
    {
        id: "body_sect_prodigy",
        name: "Печать Гениального Ученика",
        description: "Старейшины по очереди показывали вам один приём. К концу урока вы уже могли повторить его на три разных лада.",
        tier: "rare",
        type: "cultivation",
        element: null,
        maxLevel: 10,
        effects: { qi: 0.04, techXpSpeed: 0.03 },
        requirement: null,
        source: "body",
        ascendNames: {
            epic:      "Печать Избранного Небесами",
            legendary: "Печать Основателя Секты"
        }
    },
    {
        id: "body_fortune_star",
        name: "Благословение Счастливой Звезды",
        description: "Гадатель трижды бросал монеты, чтобы узнать, что вас ждёт. В третий раз одну из них поймала пролетавшая мимо сорока.",
        tier: "rare",
        type: "cultivation",
        element: null,
        maxLevel: 10,
        effects: { breakthroughBonus: 0.008, luck: 0.02 },
        requirement: null,
        source: "body",
        ascendNames: {
            epic:      "Созвездие Девяти Удач",
            legendary: "Небесный Жребий Бессмертного"
        }
    },
    {
        id: "body_golden_sutra",
        name: "Золотая Сутра Архата",
        description: "В конце каждой строки сутры полагается прислушаться. Даже сквозь звон храмового колокола можно различить плач ребёнка за стеной.",
        tier: "epic",
        type: "cultivation",
        element: null,
        maxLevel: 12,
        effects: { qi: 0.04, breakthroughBonus: 0.006 },
        requirement: null,
        source: "body",
        ascendNames: {
            legendary: "Сутра Бодхисаттвы"
        }
    },
];

// Сохраняем оригинальные тиры, имена и описания для сброса после вознесения
const TECHNIQUES_ORIGINAL_TIERS = {};
const TECHNIQUES_ORIGINAL_NAMES = {};
const TECHNIQUES_ORIGINAL_DESCRIPTIONS = {};
function rememberTechniqueOriginal(tech) {
    if (Object.prototype.hasOwnProperty.call(TECHNIQUES_ORIGINAL_TIERS, tech.id)) return;
    TECHNIQUES_ORIGINAL_TIERS[tech.id] = tech.tier;
    TECHNIQUES_ORIGINAL_NAMES[tech.id] = tech.name;
    TECHNIQUES_ORIGINAL_DESCRIPTIONS[tech.id] = tech.description;
}
for (const tech of TECHNIQUES) rememberTechniqueOriginal(tech);
