// ADVENTURES/ASCENSION.JS — Приключения вознесения локаций
// Разблокируются после нужного числа завершённых экспедиций для локации
// Завершение = локация вознесена (×2 награды)
// Зависит от: adventures/_base.js, locations.js

const FOREST_ESSENCE_PER_EXCESS_LEVEL = 15;

ADVENTURES.push(
    // ── Вознесение: Лес Духовных Трав → Сердце Древнего Леса ──
    {
        id: "ascend_spirit_forest",
        name: "Сердце Древнего Леса",
        description: "За туманом на западной опушке растёт Древо. Садовники Нефритовой Чистоты говорят, что оно старше гор.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).spirit_forest || 0;
            return completions >= g.getLocationAscensionRequirement("spirit_forest", 1) && !g.ascendedLocations.spirit_forest;
        },
        rumor: "У западной опушки на ваш рукав опустился золотой лист. Травник долго вертел его в пальцах. «У нас во всём лесу таких нет».",
        ascendCost: { stones: 300, essence: 50, dust: 50 },
        steps: [
            {
                text: "На краю тумана вы останавливаетесь. Где-то впереди хрустит ветка. Вы делаете шаг, и оттуда доносится ещё один. Под ногами загорается полоска мха. Лес узнал вашу поступь.",
                choices: [
                    {
                        text: "Идти по тропе. Лес позвал — значит, пора",
                        description: "Проверка духа. При неудаче потеряете до 5% от запаса ци для прорыва",
                        check: { spirit: 14 },
                        success: { nextStep: 1, flag: "invited" },
                        fail: { nextStep: 1, flag: "forced", effect: (g) => { g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.05)); }, failText: "Мох гаснет. Вы пробираетесь на ощупь, тратя ци на каждый шаг. Потеря — до 5% от запаса ци для прорыва." }
                    },
                    {
                        text: "Оставить подношение у входа. Травы, камни, уважение",
                        description: "50 камней. Лес ценит дары",
                        cost: { stones: 50 },
                        success: { nextStep: 1, flag: "gifted" }
                    }
                ]
            },
            {
                text: (flags) => flags.invited
                    ? "Серебристый ствол уходит в облака. У самых корней один золотой лист ещё свёрнут в трубочку. Когда вы садитесь рядом, он расправляется у вас на колене."
                    : flags.gifted
                        ? "Камни по одному уходят в землю. По корню от ваших ног до самого Древа пробегает свет. Ветвь с золотыми листьями склоняется так низко, что вы касаетесь её лбом."
                        : "Корни разжимаются у вас за спиной. На поляне стоит Древо с серебристой корой. Вы тянетесь к золотому листу. Ветвь поднимается чуть выше.",
                choices: [
                    {
                        text: "Медитировать у корней Древа. Впитать его мудрость",
                        description: `«Медитация Каменного Будды» сразу III уровня. Если уже изучена, +2 уровня с сохранением опыта. За каждый уровень сверх максимума +${FOREST_ESSENCE_PER_EXCESS_LEVEL} эссенции. Также пыль, эссенция и дух, в секте ещё и опыт Дао`,
                        duration: 25,
                        success: {
                            ending: (_flags, g) => g.hasTechnique("stone_meditation")
                                ? "На двадцать пятую весну вы приподняли ладонь. Тонкий корешок потянулся за ней. Всё это время он повторял ваши движения."
                                : "Двадцать пять лет вы сидели у корней. Когда поднялись, на камне остался отпечаток ладони.",
                            effect: (g, flags, results) => {
                                g.ascendedLocations.spirit_forest = 1;
                                g.grantAdventureDao(0.10, "Древнее Древо", results);
                                addLog("\u2728 Лес Духовных Трав вознесён! Награды экспедиций ×2.", "breakthrough");
                                const tech = TECHNIQUES.find(t => t.id === "stone_meditation");
                                const learned = g.learnTechnique(tech.id);
                                // Сначала засчитываем оплаченное Озарение из старого сохранения.
                                g._flushPendingInsightXP();
                                const level = Math.min(tech.maxLevel, g.techLevels[tech.id] || 1);
                                const target = learned ? 3 : level + 2;
                                const finalLevel = Math.min(target, tech.maxLevel);
                                g.techLevels[tech.id] = finalLevel;
                                if (learned) {
                                    results.push(`изучена «${tech.name}» (уровень ${finalLevel})`);
                                } else if (finalLevel > level) {
                                    results.push(`«${tech.name}» (уровень ${level} → ${finalLevel})`);
                                }
                                if (target > finalLevel) {
                                    const extra = (target - finalLevel) * FOREST_ESSENCE_PER_EXCESS_LEVEL;
                                    g.daoEssence += extra;
                                    results.push(`+${extra} эссенции сверх предела «${tech.name}»`);
                                }
                            },
                            rewards: (flags) => ({
                                dust: { min: 20, max: 40 },
                                essence: { min: 20, max: 40 },
                                bonusStats: { spirit: flags.invited ? 2 : 1 }
                            }),
                            flag: "ascended"
                        }
                    },
                    {
                        text: "Попросить у Древа Семя Жизни",
                        legacyTexts: ["Попросить у Древа семя. Связать эту жизнь со следующей", "Попросить у Древа семя. На будущее"],
                        description: "Пыль и эссенция. При перерождении +30% кармы за эту жизнь. Бонусы двух семян не складываются",
                        duration: 25,
                        success: {
                            effect: (g) => {
                                g.ascendedLocations.spirit_forest = 1;
                                g.flags.ancient_tree_seed = true;
                                addLog("\u2728 Лес Духовных Трав вознесён! Награды экспедиций ×2.", "breakthrough");
                                const message = "На двадцать пятую весну в ладонь падает Семя Жизни. Между двумя ударами вашего сердца слышен третий. На запястье проступает такая же золотая жилка, как на скорлупе. При перерождении +30% кармы за эту жизнь. Второе семя бонуса не прибавит.";
                                if (!g.recordLoreEntry("forest", "seed_held", message)) addLog(message, "reward");
                            },
                            rewards: { dust: { min: 15, max: 30 }, essence: { min: 15, max: 30 } },
                            flag: "took_seed"
                        }
                    }
                ]
            }
        ]
    },

    // ── Вознесение: Пещера Древнего Зверя → Логово Праотца Зверей ──
    {
        id: "ascend_beast_cave",
        name: "Логово Праотца Зверей",
        description: "Под ареной Ордена Алого Пламени вьётся ход вглубь горы. Охотники зовут его дорогой к Праотцу Зверей.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).beast_cave || 0;
            return completions >= g.getLocationAscensionRequirement("beast_cave", 1) && !g.ascendedLocations.beast_cave;
        },
        rumor: "Огонь в факеле наклонился к трещине в стене пещеры. Вы успели досчитать до ста, прежде чем из щели пахнуло тёплой звериной шерстью.",
        ascendCost: { stones: 500, essence: 80, dust: 80 },
        steps: [
            {
                text: "Последнюю зарубку Ордена вы находите у самого лаза. Дальше на стенах только следы когтей. В одну из борозд вы помещаетесь целиком. Снизу доносится долгий вдох. Ноги сами несут вас обратно.",
                choices: [
                    {
                        text: "Подавить инстинкт бежать. Продолжать спуск",
                        description: "Проверка силы. При неудаче потеряете до 1 ед. силы, но пройдёте дальше",
                        check: { strength: 22 },
                        success: { nextStep: 1, flag: "descended" },
                        fail: { nextStep: 1, flag: "descended_shaken", effect: (g) => { g.strength = Math.max(1, g.strength - 1); }, failText: "Вам приходится спускаться на четвереньках. Руки дрожат. Потеря — до 1 ед. силы." }
                    },
                    {
                        text: "Оставить подношение из добычи прошлых экспедиций",
                        description: "30 пыли. Зверь уважает охотников",
                        cost: { dust: 30 },
                        success: { nextStep: 1, flag: "offered" }
                    }
                ]
            },
            {
                text: (flags) => flags.descended
                    ? "Холм у дальней стены поднимается на вдохе. В складках каменной чешуи вы различаете полуприкрытый золотой глаз. Пока вы шли вниз, Праотец Зверей следил за каждым шагом."
                    : flags.offered
                        ? "Праотец втягивает пыль с вашей ладони. На выдохе возвращает одну крупинку. Она тлеет, как уголёк, и освещает проход за гребнем каменной чешуи."
                        : "Внизу вы прислоняетесь к тёплой стене, чтобы перевести дух. Под ладонью шевелится каменная чешуя. Праотец Зверей медленно поворачивает к вам голову.",
                choices: [
                    {
                        text: "Выдержать его взгляд. Не отвести глаз",
                        description: "Проверка боевой мощи. При любом исходе откроется Логово и можно освоить «Кулак Грома». Успех принесёт больше добычи и прибавку к силе",
                        duration: 30,
                        check: { combatPower: 20 },
                        success: {
                            effect: (g) => {
                                g.ascendedLocations.beast_cave = 1;
                                addLog("\u2728 Пещера Древнего Зверя вознесена! Награды экспедиций ×2.", "breakthrough");
                                addLog("Праотец первым закрывает глаза. У вас за спиной сыплются камешки. Так громко вы ещё никогда не выдыхали.", "reward");
                                if (!g.hasTechnique("thunder_fist")) {
                                    g.learnTechnique("thunder_fist");
                                    addLog("Вы повторяете этот выдох на ударе. По пещере катится гром. Изучен «Кулак Грома».", "reward");
                                }
                            },
                            rewards: (flags) => ({
                                dust: { min: 30, max: 50 },
                                essence: { min: 20, max: 40 },
                                bonusStats: { strength: flags.descended ? 2 : 1 }
                            }),
                            flag: "ascended"
                        },
                        fail: {
                            effect: (g) => {
                                g.ascendedLocations.beast_cave = 1;
                                addLog("\u2728 Пещера Древнего Зверя вознесена! Награды экспедиций ×2.", "breakthrough");
                                if (!g.hasTechnique("thunder_fist")) {
                                    g.learnTechnique("thunder_fist");
                                    addLog("Вспомнив рокот под рёбрами Праотца, вы повторяете его на ударе. Изучен «Кулак Грома».", "reward");
                                }
                            },
                            rewards: { dust: { min: 15, max: 25 }, essence: { min: 10, max: 20 } },
                            flag: "ascended_weak",
                            failText: "Вы отводите взгляд. Праотец фыркает и подбирает лапу, освобождая вам место у стены."
                        }
                    }
                ]
            }
        ]
    },

    // ── Вознесение: Руины Забытой Секты → Запретный Архив Секты ──
    {
        id: "ascend_forgotten_ruins",
        name: "Запретный Архив Секты",
        description: "Под развалинами секты сохранился Архив. Бумага на верхних этажах рассыпается в руках. Печати внизу всё ещё держат.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).forgotten_ruins || 0;
            return completions >= g.getLocationAscensionRequirement("forgotten_ruins", 1) && !g.ascendedLocations.forgotten_ruins;
        },
        rumor: "Дождевая вода уходит под пол развалин. Вы смываете пыль с каменных плит, и под прозрачным слоем воды проступают ступени.",
        ascendCost: { stones: 800, essence: 120, dust: 100 },
        steps: [
            {
                text: "У каждой ступени в чёрный мрамор врезана руна. Внизу надпись крупнее прочих. «По решению Совета Девяти вход воспрещён». Вы замираете. Руна у ваших ног уже повторила ваше имя.",
                choices: [
                    {
                        text: "Обезвредить руны-ловушки и войти в архив",
                        description: "Проверка духа. При неудаче потеряете до 2 ед. духа и до 10% от запаса ци для прорыва",
                        check: { spirit: 35 },
                        success: { nextStep: 1, flag: "disarmed" },
                        fail: { nextStep: 1, flag: "triggered", effect: (g) => { g.spirit = Math.max(1, g.spirit - 2); g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.10)); }, failText: "Руна вспыхивает. Когда вы приходите в себя, щекой чувствуете холодный мрамор. Дверь Архива открыта. Потеря — до 2 ед. духа и до 10% от запаса ци для прорыва." }
                    },
                    {
                        text: "Пробить стену рядом с лестницей. Обойти ловушки",
                        description: "Проверка силы. При неудаче потеряете до 2 ед. силы, но всё же пробьёте стену",
                        check: { strength: 32 },
                        success: { nextStep: 1, flag: "smashed" },
                        fail: { nextStep: 1, flag: "smashed_fail", effect: (g) => { g.strength = Math.max(1, g.strength - 2); }, failText: "За первым слоем камня оказывается ещё одна формация. К тому времени, как вы пробиваете лаз, костяшки сбиты в кровь. Потеря — до 2 ед. силы." }
                    }
                ]
            },
            {
                text: (flags) => flags.disarmed
                    ? "Вы гасите последнюю руну. За порогом тянутся ряды свитков и кристаллов памяти. Теперь можно рассмотреть и саму печать Совета Девяти. На ней всего восемь оттисков."
                    : flags.smashed
                        ? "Вместе со стеной падает целый ряд стеллажей. Среди осколков хрусталя катится свиток с пометкой «Опасно для мира». Сквозь прореху в обёртке виден рецепт от детского кашля."
                        : "При каждом шаге вспыхивают руны. К дальним полкам не подойти. На ближних уцелели свитки в хрустальных футлярах и целая россыпь кристаллов памяти.",
                choices: [
                    {
                        text: "Изучить запрещённые свитки. Знание не бывает опасным",
                        description: "Эссенция, шанс получить свиток и постижение Дао для членов секты",
                        duration: 35,
                        success: {
                            effect: (g, flags, results) => {
                                g.ascendedLocations.forgotten_ruins = 1;
                                g.grantAdventureDao(flags.disarmed ? 0.12 : 0.06, "Запретные Знания", results);
                                addLog("\u2728 Руины Забытой Секты вознесены! Награды экспедиций ×2.", "breakthrough");
                            },
                            rewards: (flags) => ({
                                essence: { min: flags.disarmed ? 60 : 30, max: flags.disarmed ? 120 : 60 },
                                dust: { min: 20, max: 40 },
                                scrollChance: flags.disarmed ? 0.5 : 0.25,
                                bonusStats: { spirit: flags.disarmed ? 2 : 1 }
                            }),
                            flag: "ascended"
                        }
                    },
                    {
                        text: "Собрать кристаллы памяти. Практичнее, чем свитки",
                        description: "Пыль + эссенция",
                        duration: 35,
                        success: {
                            effect: (g) => {
                                g.ascendedLocations.forgotten_ruins = 1;
                                addLog("\u2728 Руины Забытой Секты вознесены! Награды экспедиций ×2.", "breakthrough");
                            },
                            rewards: (flags) => ({
                                dust: { min: flags.disarmed ? 50 : 25, max: flags.disarmed ? 100 : 50 },
                                essence: { min: 30, max: 60 }
                            }),
                            flag: "ascended_practical",
                            ending: "В одном из кристаллов памяти журчит ручей. Вы подносите кристалл к свету. У воды пасётся стадо под сводом из светящихся грибов."
                        }
                    }
                ]
            }
        ]
    },

    // ── Вознесение: Небесный Аукцион → Небесный Чёрный Рынок ──
    {
        id: "ascend_heavenly_auction",
        name: "Небесный Чёрный Рынок",
        description: "За десять визитов на Небесный Аукцион вы заслужили приглашение на Чёрный Рынок. Вход в него находится прямо в торговом зале.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).heavenly_auction || 0;
            return completions >= g.getLocationAscensionRequirement("heavenly_auction", 1) && !g.ascendedLocations.heavenly_auction;
        },
        rumor: "После десятого аукциона человек в чёрной маске придержал для вас портьеру. «Наверху торги окончены. Внизу как раз начинают».",
        ascendCost: { stones: 1500, essence: 80, dust: 80 },
        steps: [
            {
                text: "Под залом торгов сидят за чаем вчерашние соперники. Один из них снимает с клинка бирку с печатью Аукциона. Под ней ещё две. «Пока наверху спорят о цене, — говорит ваш проводник, — здесь договариваются, кому вещь достанется».",
                choices: [
                    {
                        text: "Осмотреться и завести знакомства. Связи важнее товара",
                        description: "Проверка духа. При неудаче потратите до 50 камней",
                        check: { spirit: 20 },
                        success: { nextStep: 1, flag: "connected" },
                        fail: { nextStep: 1, flag: "connected_fail", effect: (g) => { g.stones -= Math.min(g.stones, 50); }, failText: "Вы платите за список надёжных посредников. Все имена переписаны с вывесок у входа. На покупку ушло до 50 камней." }
                    },
                    {
                        text: "Сразу к делу. Купить артефакт из закрытой витрины",
                        description: "200 камней. В финале — артефакт не ниже редкого вместо обычного ассортимента",
                        cost: { stones: 200 },
                        success: { nextStep: 1, flag: "bought" }
                    }
                ]
            },
            {
                text: (flags) => flags.connected
                    ? "Вы узнаёте голос, который так часто поднимал цену в верхнем зале. Старик с золотыми глазами смеётся. «Работа такая. Я здесь хозяин». Он велит принести вам чай и придвигает поближе образцы звёздной пыли."
                    : flags.bought
                        ? "Хозяин пересчитал камни и убрал артефакт в ларец. На этот раз на бирке ваше имя. «Печать на договоре поставим, тогда и заберёте»."
                        : "Один из посредников молча наливает вам чай. На дне чашки тот же знак, что на купленном списке. Теперь вы хотя бы знаете, кто его составил.",
                choices: [
                    {
                        text: "Заключить постоянный контракт. Чёрный Рынок — ваш",
                        description: (flags) => flags.bought
                            ? "Вознесение. Купленный артефакт не ниже редкого + пыль"
                            : flags.connected ? "Вознесение. Артефакт + больше пыли за связи" : "Вознесение. Артефакт + пыль",
                        success: {
                            effect: (g) => {
                                g.ascendedLocations.heavenly_auction = 1;
                                addLog("\u2728 Небесный Аукцион вознесён! Доступ к Чёрному Рынку. Награды ×2.", "breakthrough");
                            },
                            rewards: (flags) => ({
                                dust: { min: flags.connected ? 40 : 20, max: flags.connected ? 80 : 40 },
                                pills: { min: 3, max: 6 },
                                artifactChance: 1.0,
                                artifactMinTier: flags.bought ? "rare" : "uncommon"
                            }),
                            flag: "ascended"
                        }
                    }
                ]
            }
        ]
    },

    // ── Вознесение: Бездна Демонов → Сердце Бездны ──
    {
        id: "ascend_demon_abyss",
        name: "Сердце Бездны",
        description: "В глубине разлома даже самые свирепые демоны уступают дорогу тому, кто решится подойти к Сердцу Бездны.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).demon_abyss || 0;
            return completions >= g.getLocationAscensionRequirement("demon_abyss", 1) && !g.ascendedLocations.demon_abyss;
        },
        rumor: "Во время спуска земля под ногами дрогнула, и демоны склонили головы. Прежде чем они успели выпрямиться, снизу донёсся второй удар.",
        ascendCost: { stones: 2000, essence: 200, dust: 150 },
        steps: [
            {
                text: "Демоны расступаются. Вы идёте между ними, касаясь ладонью горячей стены. У обрыва стена уходит вниз и там, в красном свете, переходит в одну из жил, на которых висит громадное сердце. С каждым ударом край обрыва подаётся под ногами.",
                choices: [
                    {
                        text: "Спуститься к Сердцу. Прикоснуться к демонической силе",
                        description: "Проверка боевой мощи. При неудаче потеряете до 3 ед. силы и до 10% от запаса ци для прорыва",
                        check: { combatPower: 40 },
                        success: { nextStep: 1, flag: "touched" },
                        fail: { nextStep: 1, flag: "touched_fail", effect: (g) => { g.strength = Math.max(1, g.strength - 3); g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.10)); }, failText: "Сердце сжимается, когда до него остаётся ширина ладони. Вас швыряет обратно на уступ. Потеря — до 3 ед. силы и до 10% от запаса ци для прорыва." }
                    },
                    {
                        text: "Медитировать на краю обрыва. Понять природу Бездны",
                        description: "Проверка духа. При неудаче потеряете до 2 ед. духа",
                        check: { spirit: 30 },
                        success: { nextStep: 1, flag: "meditated" },
                        fail: { nextStep: 1, flag: "meditated_fail", effect: (g) => { g.spirit = Math.max(1, g.spirit - 2); }, failText: "Вы считаете удары. На девятом сбиваетесь. «Десять», — подсказывает что-то у вас в голове. Вы открываете глаза. Потеря — до 2 ед. духа." }
                    }
                ]
            },
            {
                text: (flags) => flags.touched
                    ? "Ладонь погружается в горячую плоть. На миг вы помните каждую жертву, которую сюда приносили. В чашах ещё дымится кровь. Вы помните и тех, кто нёс чаши. От их запаха голод только сильнее."
                    : flags.meditated
                        ? "С каждым вашим вдохом пауза между ударами всё длиннее. Вы задерживаете дыхание, и ветер над разломом стихает. Один из демонов беспокойно поднимает голову. Вы выдыхаете, и Сердце бьётся снова."
                        : "Вы остаётесь на уступе. Демоны снова кланяются. Теперь у вас под ногами бьётся тот же пульс, что и на запястье.",
                choices: [
                    {
                        text: "Принять связь с Бездной. Сердце бьётся — для вас тоже",
                        description: "Эссенция, пыль, прибавка к силе или духу. В секте также даёт опыт Дао",
                        success: {
                            effect: (g, flags, results) => {
                                g.ascendedLocations.demon_abyss = 1;
                                g.grantAdventureDao(flags.touched ? 0.12 : flags.meditated ? 0.10 : 0.05, "Сердце Бездны", results);
                                addLog("\u2728 Бездна Демонов вознесена! Сердце Бездны открыто. Награды ×2.", "breakthrough");
                            },
                            rewards: (flags) => ({
                                essence: { min: flags.touched ? 60 : 30, max: flags.touched ? 120 : 60 },
                                dust: { min: 40, max: 80 },
                                bonusStats: flags.touched ? { strength: 3 } : flags.meditated ? { spirit: 3 } : { strength: 1 }
                            }),
                            flag: "ascended"
                        }
                    }
                ]
            }
        ]
    },

    // ── Вознесение: Дворец Павшего Бессмертного → Тронный Зал Бессмертного ──
    {
        id: "ascend_immortal_palace",
        challengeRealm: 7,
        name: "Тронный Зал Бессмертного",
        description: "В Тронном Зале сохранились два алтаря Павшего Бессмертного. За ними стоит трон. Тот, кто займёт его, примет самое тяжёлое испытание.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).immortal_palace || 0;
            return completions >= g.getLocationAscensionRequirement("immortal_palace", 1) && !g.ascendedLocations.immortal_palace;
        },
        rumor: "При вашем приближении на дверях Тронного Зала погасла последняя руна. Из-за створок потянуло ночной прохладой.",
        ascendCost: { stones: 3000, essence: 300, dust: 250 },
        steps: [
            {
                text: "Двери со скрипом расходятся. Над головой мерцают звёзды. Слева от трона стоит алтарь Силы, справа — алтарь Духа. От белого нефрита веет такой мощью, что колени подгибаются. На подлокотнике кто-то вырезал доску для игры в го.",
                choices: [
                    {
                        text: "Подойти к алтарю Силы. Бессмертный был воином",
                        description: "Проверка силы. При неудаче потеряете до 3 ед. силы",
                        check: { strength: 40 },
                        success: { nextStep: 1, flag: "altar_strength" },
                        fail: { nextStep: 1, flag: "altar_str_fail", effect: (g) => { g.strength = Math.max(1, g.strength - 3); }, failText: "Под тяжестью руки Бессмертного колени ударяются о камень. Вы всё же поднимаетесь. Потеря — до 3 ед. силы." }
                    },
                    {
                        text: "Подойти к алтарю Духа. Бессмертный был мудрецом",
                        description: "Проверка духа. При неудаче потеряете до 3 ед. духа",
                        check: { spirit: 40 },
                        success: { nextStep: 1, flag: "altar_spirit" },
                        fail: { nextStep: 1, flag: "altar_spi_fail", effect: (g) => { g.spirit = Math.max(1, g.spirit - 3); }, failText: "Тысячи голосов разом начинают рассказывать о его жизни. Вы успеваете разобрать всего несколько слов. Потеря — до 3 ед. духа." }
                    },
                    {
                        text: "Сесть на трон. Бессмертный был правителем",
                        description: "Проверка боевой мощи. При неудаче потеряете до 15% от запаса ци для прорыва, до 2 ед. силы и до 2 ед. духа",
                        check: { combatPower: 60 },
                        success: { nextStep: 1, flag: "throne" },
                        fail: { nextStep: 1, flag: "throne_fail", effect: (g) => { g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.15)); g.strength = Math.max(1, g.strength - 2); g.spirit = Math.max(1, g.spirit - 2); }, failText: "Трон сбрасывает вас на пол у самых дверей. Потеря — до 15% от запаса ци для прорыва, до 2 ед. силы и до 2 ед. духа." }
                    }
                ]
            },
            {
                text: (flags) => flags.altar_strength
                    ? "Над алтарём встаёт воин в звёздных доспехах. Вы ждёте удара. Он берёт вас за локоть и поправляет стойку на толщину пальца. Тяжесть, до сих пор гнувшая вас к земле, уходит в камень под ступнями."
                    : flags.altar_spirit
                        ? "Бессмертный оставил записи о каждом своём озарении. На полях он год за годом исправлял собственные ошибки. Вы дочитываете до конца и возвращаетесь к первой странице. Теперь понятно, почему она перечёркнута."
                        : flags.throne
                            ? "Звёзды над троном складываются в формацию. На миг вы видите этот зал глазами его хозяина. Он держит белый камень над доской. Человек напротив давно умер. Бессмертный всё ещё ждёт его хода."
                            : "Среди трещин в белом нефрите загорается тонкая линия. От неё к алтарям тянутся десятки других. Теперь вы видите, как сила Бессмертного расходится по всему залу.",
                choices: [
                    {
                        text: "Принять наследие. Тронный Зал — ваш",
                        description: "Вознесение Дворца. Эссенция, пыль, рост характеристик и шанс получить свиток",
                        success: {
                            effect: (g, flags, results) => {
                                g.ascendedLocations.immortal_palace = 1;
                                g.grantAdventureDao(flags.throne ? 0.15 : (flags.altar_strength || flags.altar_spirit) ? 0.10 : 0.05, "Наследие Бессмертного", results);
                                addLog("\u2728 Дворец Павшего Бессмертного вознесён! Тронный Зал открыт. Награды ×2.", "breakthrough");
                            },
                            rewards: (flags) => ({
                                essence: { min: flags.throne ? 100 : 50, max: flags.throne ? 200 : 100 },
                                dust: { min: 60, max: 120 },
                                scrollChance: flags.throne ? 0.6 : 0.3,
                                bonusStats: flags.altar_strength ? { strength: 3 } : flags.altar_spirit ? { spirit: 3 } : flags.throne ? { strength: 2, spirit: 2 } : { strength: 1 }
                            }),
                            flag: "ascended"
                        }
                    }
                ]
            }
        ]
    },

    // ══════════════════════════════════════════
    // ТИР 3 — Высшее вознесение
    // ══════════════════════════════════════════

    // ── Тир 3: Корень Мира (spirit_forest) ──
    {
        id: "ascend2_spirit_forest",
        name: "Корень Мира",
        description: "Между корнями Древа открылся спуск к подземному озеру ци. Отсюда вода поднимается до самых высоких садов Леса.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).spirit_forest || 0;
            return completions >= g.getLocationAscensionRequirement("spirit_forest", 2) && g.ascendedLocations.spirit_forest === 1;
        },
        rumor: "На выступе между корнями лежит мокрый золотой лист. Вы наклоняетесь за ним и слышите, как далеко внизу с камня на камень падают капли.",
        ascendCost: { stones: 600, essence: 100, dust: 100 },
        steps: [
            {
                text: "Целый час вы спускаетесь вдоль тёплого корня. Внизу он входит в озеро, от которого своды пещеры светятся голубым. Вы останавливаетесь у кромки воды. От дальнего берега к вам уже бегут круги.",
                choices: [
                    {
                        text: "Подойти к воде с открытым сердцем. Без страха, без жадности",
                        description: "Проверка духа. При неудаче потеряете до 8% от запаса ци для прорыва",
                        check: { spirit: 20 },
                        success: { nextStep: 1, flag: "accepted" },
                        fail: { nextStep: 1, flag: "rejected", effect: (g) => { g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.08)); }, failText: "Волна сбивает вас с ног и выносит обратно на берег. Потеря — до 8% от запаса ци для прорыва." }
                    },
                    {
                        text: "Принести дар — вылить собственную ци в озеро",
                        description: "Отдать до 15% от запаса ци для прорыва. Проверки духа не будет",
                        success: {
                            nextStep: 1,
                            flag: "gifted_qi",
                            effect: (g) => { g.qi = Math.max(0, g.qi - Math.floor(g.qiNeeded() * 0.15)); }
                        }
                    }
                ]
            },
            {
                text: (flags) => flags.accepted
                    ? "Вода расступается. Вы идёте к середине озера и чувствуете, как высоко над головой садовник срывает один лист. В ту же секунду под вашей ступнёй вздрагивает тонкий корешок."
                    : flags.gifted_qi
                        ? "По воде разбегаются светлые нити вашей ци. У корней посреди озера они уходят в землю. Где-то высоко над вами, на грядке в саду, проклюнулось семечко. Вы чувствуете, как тонкий корешок раздвигает крупинки земли."
                        : "Вода по-прежнему преграждает путь к середине озера. У самого берега из камня сочится тонкая струйка. Под неё как раз можно подставить ладони.",
                choices: [
                    {
                        text: "Пить из источника. Стать частью леса",
                        description: "Вознесение. Пыль, эссенция, постижение Дао для членов секты и техника «Восстановление Древесной Ци» (если ещё не изучена)",
                        success: {
                            effect: (g, flags, results) => {
                                g.ascendedLocations.spirit_forest = 2;
                                g.grantAdventureDao(flags.accepted ? 0.15 : flags.gifted_qi ? 0.12 : 0.05, "Корень Мира", results);
                                addLog("\u2728\u2728 Корень Мира раскрыт! Награды экспедиций \u00D72.5.", "breakthrough");
                                // Техника Восстановление Древесной Ци
                                if (!g.hasTechnique("wood_rejuvenation")) {
                                    g.learnTechnique("wood_rejuvenation");
                                    addLog("Вы ведёте ци от ступней к пальцам рук, как воду от корней к листьям. Изучено «Восстановление Древесной Ци».", "reward");
                                }
                            },
                            rewards: (flags) => ({
                                dust: { min: flags.accepted ? 40 : 20, max: flags.accepted ? 80 : 40 },
                                essence: { min: 30, max: 60 },
                                scrollChance: flags.accepted ? 0.4 : 0.15,
                                bonusStats: { spirit: flags.accepted ? 2 : 1 }
                            }),
                            flag: "ascended_t3"
                        }
                    }
                ]
            }
        ]
    },

    // ── Тир 3: Охотничьи Угодья Праотца (beast_cave) ──
    {
        id: "ascend2_beast_cave",
        name: "Охотничьи Угодья Праотца",
        description: "За логовом Праотца лежит долина, где до сих пор водятся звери из эпохи до культиваторов.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).beast_cave || 0;
            return completions >= g.getLocationAscensionRequirement("beast_cave", 2) && g.ascendedLocations.beast_cave === 1;
        },
        rumor: "В глубине пещеры Праотец поднялся на лапы. За его спиной открылся проход. Ветер оттуда пахнет травой и свежей кровью.",
        ascendCost: { stones: 1000, essence: 150, dust: 150 },
        steps: [
            {
                text: "Вы едва поспеваете за Праотцем. Ход выводит в долину под сводом из светящихся грибов. У ручья пасётся стадо. Вы закрываете глаза и пытаетесь нащупать ци хотя бы одного зверя. Пусто. В траве совсем рядом хрустит стебель.",
                choices: [
                    {
                        text: "Охотиться. Для этого вы здесь",
                        description: "Проверка боевой мощи. При успехе больше пыли, при неудаче потеряете до 2 ед. силы",
                        check: { combatPower: 25 },
                        success: { nextStep: 1, flag: "hunted" },
                        fail: { nextStep: 1, flag: "hunted_fail", effect: (g) => { g.strength = Math.max(1, g.strength - 2); }, failText: "Зверь прыгает бесшумно. Вы слышите только треск ткани, когда когти вспарывают плечо. Потеря — до 2 ед. силы." }
                    },
                    {
                        text: "Наблюдать. Узнать, как стадо чует опасность",
                        legacyTexts: ["Наблюдать. Понять, как они живут без ци"],
                        description: "Проверка духа. При успехе вместо силы вырастет дух",
                        duration: 10,
                        check: { spirit: 22 },
                        success: { nextStep: 1, flag: "observed" },
                        fail: { nextStep: 1, flag: "observed_fail", failText: "За десять лет вы изучили каждую тропу у ручья. Почему стадо вдруг срывается с места, вы так и не поняли." }
                    }
                ]
            },
            {
                text: (flags) => flags.hunted
                    ? "Зверь падает и рассыпается в пыль. Вы перебираете оставшиеся на траве кристаллы. Ни в одном нет следа ци. За ручьём Праотец отвечает на ваш крик низким рокотом."
                    : flags.observed
                        ? "На десятый год вы поднимаете голову одновременно со стадом. На другом берегу на миг стихли кузнечики. Когда из травы выпрыгивает хищник, вы уже на ногах."
                        : "У выхода Праотец проводит когтем по стене. На камень сыплется крошка. Теперь вы найдёте дорогу в долину и без проводника.",
                choices: [
                    {
                        text: "Принять дар Праотца. Охотничьи Угодья — ваши",
                        description: "Пыль, эссенция, прибавка к силе или духу и «Десять Тысяч Мечей», если техника ещё не изучена",
                        success: {
                            effect: (g, flags) => {
                                g.ascendedLocations.beast_cave = 2;
                                addLog("\u2728\u2728 Охотничьи Угодья Праотца открыты! Награды экспедиций \u00D72.5.", "breakthrough");
                                if (!g.hasTechnique("sword_of_ten_thousand")) {
                                    g.learnTechnique("sword_of_ten_thousand");
                                    addLog("Праотец разжимает когти. На стенах разом вспыхивают тысячи старых следов. Изучена техника «Десять Тысяч Мечей».", "reward");
                                }
                            },
                            rewards: (flags) => ({
                                dust: { min: flags.hunted ? 50 : 25, max: flags.hunted ? 100 : 50 },
                                essence: { min: 30, max: 60 },
                                bonusStats: flags.observed ? { spirit: 2 } : { strength: 2 }
                            }),
                            flag: "ascended_t3"
                        }
                    }
                ]
            }
        ]
    },

    // ── Тир 3: Тайна Совета Девяти (forgotten_ruins) ──
    {
        id: "ascend2_forgotten_ruins",
        name: "Тайна Совета Девяти",
        description: "В дальнем конце Запретного Архива стоит дверь с железными скобами. По эту сторону у неё нет ручки.",
        condition: (g) => {
            const completions = (g.expeditionCompletions || {}).forgotten_ruins || 0;
            return completions >= g.getLocationAscensionRequirement("forgotten_ruins", 2) && g.ascendedLocations.forgotten_ruins === 1;
        },
        rumor: "В Архиве вы прижали к уху кристалл памяти и услышали три удара. Вы отложили кристалл. Стук повторился.",
        ascendCost: { stones: 1500, essence: 200, dust: 200 },
        steps: [
            {
                text: "На чёрном дереве разными почерками вырезано «Простите нас», «Другого выхода не было», «Не открывайте». Печать Совета поставлена десять тысяч лет назад. По косяку бежит нить ци. Вы касаетесь её пальцем. Изнутри стучат трижды.",
                choices: [
                    {
                        text: "Открыть дверь. Десять тысяч лет — достаточно",
                        description: "Проверка духа. Дверь откроется в любом случае. При неудаче потеряете до 3 ед. духа и часть воспоминаний ускользнёт",
                        check: { spirit: 38 },
                        success: { nextStep: 1, flag: "opened" },
                        fail: { nextStep: 1, flag: "opened_fail", effect: (g) => { g.spirit = Math.max(1, g.spirit - 3); }, failText: "Дверь открывается. Десять тысяч лет чужой памяти обрушиваются на вас разом. Потеря — до 3 ед. духа." }
                    },
                    {
                        text: "Не открывать. Говорить через дверь",
                        description: "Безопасно. Но вы узнаете меньше",
                        success: { nextStep: 1, flag: "talked_through" }
                    },
                    {
                        text: "Уничтожить дверь вместе с тем, что за ней",
                        description: "Проверка силы. Удар может погасить нить ци. При неудаче потеряете до 3 ед. силы",
                        check: { strength: 40 },
                        success: { nextStep: 1, flag: "destroyed" },
                        fail: { nextStep: 1, flag: "destroyed_fail", effect: (g) => { g.strength = Math.max(1, g.strength - 3); }, failText: "Дверь выдержала. Вы ждёте ещё трёх ударов. За дверью тихо. Потеря — до 3 ед. силы." }
                    }
                ]
            },
            {
                text: (flags) => flags.opened
                    ? "Женщина у стены встаёт вам навстречу. Вы помните её руку над столом Совета. Она одна голосовала против уничтожения секты. «Я всё думала, — говорит она, — кто из них первым вернётся открыть»."
                    : flags.talked_through
                        ? "Сначала вы слышите долгий кашель. «Десять тысяч лет. Вы первый, кто остановился послушать». Женщина говорит, что Совет уничтожил секту из страха перед тем, что хранилось в Архиве. Вы спрашиваете, чего они так боялись. Под дверью появляется край нефритовой таблички."
                        : flags.destroyed
                            ? "Дверь рассыпается. Вместе с ней гаснет нить ци, поддерживавшая жизнь в камере. На полу в позе медитации сидит скелет. От сквозняка кости обращаются в прах. С колен падает нефритовая табличка."
                            : flags.opened_fail
                                ? "Сквозь чужие воспоминания проступает открытая дверь. На пороге стоит женщина. Вы помните, как она одна голосовала против уничтожения секты. Остальное ускользает. Она протягивает вам нефритовую табличку и впервые за десять тысяч лет выходит из камеры."
                                : "Дверь по-прежнему закрыта. В щели у самого пола белеет уголок нефритовой таблички. Вы вытягиваете её и стучите трижды. Ответа нет.",
                choices: [
                    {
                        text: "Принять знание. Чего бы оно ни стоило",
                        description: "Пыль, эссенция, дух, шанс получить свиток и техника «Восприятие Пустоты», если ещё не изучена. В секте также даёт опыт Дао",
                        success: {
                            effect: (g, flags, results) => {
                                g.ascendedLocations.forgotten_ruins = 2;
                                g.grantAdventureDao(flags.opened ? 0.15 : flags.talked_through ? 0.10 : 0.05, "Тайна Совета", results);
                                if (flags.opened || flags.opened_fail) g.flags.council_prisoner_freed = true;
                                addLog("\u2728\u2728 Тайна Совета Девяти раскрыта! Награды экспедиций \u00D72.5.", "breakthrough");
                                if (!g.hasTechnique("void_perception")) g.learnTechnique("void_perception");
                            },
                            rewards: (flags) => ({
                                essence: { min: flags.opened ? 80 : 40, max: flags.opened ? 160 : 80 },
                                dust: { min: 30, max: 60 },
                                scrollChance: flags.opened ? 0.6 : flags.talked_through ? 0.4 : 0.15,
                                bonusStats: { spirit: flags.opened ? 3 : 1 }
                            }),
                            flag: "ascended_t3",
                            ending: (flags, g) => {
                                const knowledge = g.hasTechnique("void_perception")
                                    ? "Вы узнаёте знакомую технику. Совет Девяти пытался уничтожить «Восприятие Пустоты»."
                                    : "Вы постигли запретную технику Совета Девяти — «Восприятие Пустоты».";
                                const witness = flags.opened || flags.opened_fail
                                    ? "На пороге женщина щурится от света и подставляет лицо ветру. «Копию унёс Мастер Юнь на Пик Облачного Журавля. Скажите, там ещё гнездятся журавли?»"
                                    : flags.talked_through
                                        ? "Из-за двери доносится шёпот. «Если встретите Мастера Юнь, скажите, что я сохранила подлинник»."
                                        : "На обороте таблички выцарапано: «Единственную копию унёс Мастер Юнь с Пика Облачного Журавля».";
                                const library = g.completedAdventures.includes("mirror_library")
                                    ? " Теперь вы узнаёте печать на полях. Так в Зеркальной Библиотеке помечали выданные книги."
                                    : "";
                                return knowledge + " " + witness + library;
                            }
                        }
                    }
                ]
            }
        ]
    }
);
