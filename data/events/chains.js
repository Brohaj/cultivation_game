// ============================================================
// EVENTS/CHAINS.JS — Цепочки событий (многочастевые квесты)
// ============================================================

// Одна и та же измена оставляет в каждой школе свой след.
const SECT_CRISIS_STORIES = {
    jade_purity: {
        warning: "Хранитель сада протянул вам чашу. «Попробуйте. Вода у истока горчит только в те дни, когда младшие ученики медитируют вместе».",
        clue: "Под камнем у истока вы нашли второе русло. По нему ци учеников уходит в тайную келью одного из старейшин.",
        defense: "«Каждый отдавал по капле. Кто из них заметил бы недостачу?»",
        farewell: "Хранитель сада зачерпнул воды у истока. На этот раз он первым отпил из чаши и с улыбкой передал её вам.",
    },
    crimson_flame: {
        warning: "Начальник дозора бросил на стол три обломка стрел. «Три отряда. Три засады. Кто-то выдаёт наши тропы».",
        clue: "Под обмоткой ножен старейшины вы нашли узкую полоску шёлка. На ней рукой Лю отмечены места для засад и дни выхода ваших охотников.",
        defense: "«Я учил их чуять засаду за три ли. За невнимательность платят кровью».",
        farewell: "На перевале зажглись сигнальные огни. По одному на каждый отряд. «Все дома», — сказал начальник дозора и крепко сжал ваше плечо.",
    },
    moon_lake: {
        warning: "Лекарка опустила пилюлю в чашку воды. На дно осела чёрная пыль. «Печать на склянке цела. Кто мог подменить лекарство до обжига?»",
        clue: "В потайном ящике нашлись два рецепта под одной печатью старейшины. В списке для лекарей пропущена одна строка. Без указанной там травы лекарство становится ядом.",
        defense: "«Ты знаешь, сколько дают за противоядие, когда уже поздно варить своё?»",
        farewell: "Лекарка укрыла одеялом последнего больного. У двери она тихо поклонилась вам. «Спит. Сегодня мы оба можем отдохнуть».",
    },
    abyss_cult: {
        warning: "У алтаря вас перехватил младший адепт. «Каждое утро я просыпаюсь слабее. Кому уходит моя ци? Я никому её не обещал».",
        clue: "На обороте печати поглощения проступили имена учеников старейшины Лю. У каждого он крал ци во сне. Внизу оставалось место ещё для одного имени.",
        defense: "«Я дал им силу. С какой стати мне спрашивать разрешения забрать её обратно?»",
        farewell: "У алтаря вас ждёт знакомый адепт. На его ладони дрожит крохотный сгусток ци. «Вот теперь я сам могу решить, кому его отдать». Он протягивает ладонь вам.",
    },
    hidden_hermit: {
        warning: "Отшельник положил перед вами стебель тростника. «Уже третью осень за мной ходит чужой ветер».",
        clue: "В полом стебле обнаружилась крохотная печать старейшины. На другом конце горы через неё слышно каждое слово в келье отшельника.",
        defense: "«Знаешь, чем платят за чужие тайны? Тишиной».",
        farewell: "Отшельник принёс вам тростниковую дудочку. «Теперь её услышит только тот, кому вы сыграете».",
    },
};

EVENT_CHAINS.push(
    // --- Загадочный Торговец (3 части) ---
    {
        chainId: "merchant",
        step: 1,
        text: "На перекрёстке торговец в чёрном плаще спросил, как вас зовут. Пока вы отвечали, он водил пальцем по длинному списку.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.years >= 30 && !g.flags.merchant_step,
        minYearsBetween: 20,
        effect: (g) => {
            g.flags.merchant_step = 1;
            g.flags.merchant_year = g.years;
            return "«Нашёл. Рановато вы». Он свернул список и исчез в толпе.";
        }
    },
    {
        chainId: "merchant",
        step: 2,
        text: "«А вот теперь в самый раз». Торговец в чёрном плаще протянул вам свёрток с глиняной печатью. «Тридцать камней. Печать сама отпадёт».",
        type: "event",
        condition: (g) => g.flags.merchant_step === 1 && g.years - g.flags.merchant_year >= 15 && g.stones >= 30,
        effect: (g) => {
            g.stones -= 30;
            g.flags.merchant_step = 2;
            g.flags.merchant_year = g.years;
            return "Вы отсчитали камни. Торговец вычеркнул ваше имя из списка. −30 камней.";
        }
    },
    {
        chainId: "merchant",
        step: 3,
        text: "С купленного у торговца свёртка осыпалась глиняная печать. Внутри пять древних пилюль, ещё тёплых, как из печи.",
        type: "reward",
        condition: (g) => g.flags.merchant_step === 2 && g.years - g.flags.merchant_year >= 5,
        effect: (g) => {
            g.flags.merchant_step = 99;
            g.pills += 5;
            g.spirit += 1;
            g.luck += 1;
            return "На обёртке, рядом с вашим именем, выведено одно слово. «Вовремя». +5 пилюль, +1 дух, +1 удача.";
        }
    },

    // --- Наследие Древнего (5 частей) ---
    {
        chainId: "ancient",
        step: 1,
        text: "Между страницами старой книги лежала половина карты. Над горной грядой тушью выведено «Наследие Мастера Юнь».",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && !g.flags.ancient_step,
        minYearsBetween: 30,
        effect: (g) => {
            g.flags.ancient_step = 1;
            g.flags.ancient_year = g.years;
            return "Вы забрали карту с собой. У самого разрыва виднелись две тонкие птичьи лапки.";
        }
    },
    {
        chainId: "ancient",
        step: 2,
        text: "На лотке у странствующего торговца вы заметили журавля, нарисованного тушью. Лапки птицы остались на вашей половине карты.",
        type: "event",
        condition: (g) => g.flags.ancient_step === 1 && g.years - g.flags.ancient_year >= 20,
        effect: (g) => {
            g.flags.ancient_step = 2;
            g.flags.ancient_year = g.years;
            const price = Math.min(g.stones, 10);
            g.stones -= price;
            return "Вы совместили края. Теперь видна вся тропа, только последний знак на ней выцвел." + (price ? " " + formatCountedReward(-price, "stones") + "." : "");
        }
    },
    {
        chainId: "ancient",
        step: 3,
        text: "Во сне старик долго тёр тушечницу. «Раздобыл обе половины? Так чего ждёшь? Веди ци по тропе». Кончиком кисти он коснулся вашей ладони.",
        type: "event",
        condition: (g) => g.flags.ancient_step === 2 && g.years - g.flags.ancient_year >= 15,
        effect: (g) => {
            g.flags.ancient_step = 3;
            g.flags.ancient_year = g.years;
            return "Проснувшись, вы провели пальцем по карте. Ци согрела бумагу, и на ней проступил последний знак. Тропа ведёт на Пик Облачного Журавля.";
        }
    },
    {
        chainId: "ancient",
        step: 4,
        text: "У подножия Пика Облачного Журавля тропа уходит в облака. Вы сверяетесь с картой Мастера Юнь.",
        type: "danger",
        condition: (g) => g.flags.ancient_step === 3 && g.years - g.flags.ancient_year >= 10
            && !g.activeAdventures.some(a => a.id === "crane_peak"),
        effect: (g) => {
            if (g.completedAdventures && g.completedAdventures.includes("crane_peak")) {
                g.flags.ancient_step = 4;
                g.flags.ancient_year = g.years;
                g.strength += 1;
                switch (g.flags.crane_passage) {
                    case "destroyed": return "У тропы лежат обломки голема. В треснувшем нефрите больше нет света. +1 сила.";
                    case "tunnel": return "Голем по-прежнему сторожит тропу. Вы снова миновали его по тоннелю. +1 сила.";
                    case "offering": return "В глазах голема блеснули оставленные вами камни. Страж отступил. +1 сила.";
                    case "wounded": return "На этот раз вы помнили, куда ударит голем, и проскользнули под его рукой. +1 сила.";
                    default: return "Вы уже знаете дорогу в пещеру. Путь открыт. +1 сила.";
                }
            }
            g.flags.met_crane_guard = true;
            const power = 15 + g.realmIndex * 5;
            if (g.getCombatPower() >= power) {
                g.flags.ancient_step = 4;
                g.flags.ancient_year = g.years;
                g.adventureRumors = g.adventureRumors.filter(r => r.id !== "crane_peak");
                g.strength += 1;
                return "Каменный голем рухнул поперёк тропы. Вы поднялись к вершине по его спине. +1 сила.";
            } else {
                g.flags.ancient_year = g.years;
                const baseLoss = 0.15;
                const retention = g.getQiRetention();
                const loss = Math.floor(g.qi * baseLoss * (1 - retention));
                g.qi = Math.max(0, g.qi - loss);
                g.addAdventureRumor("crane_peak");
                return `Каменный голем сбил вас с тропы. −${loss} ци${retention > 0 ? ` (удержание: ${Math.round(retention * 100)}%)` : ""}. Мощь: ${Math.floor(g.getCombatPower())}/${power}. Из щели между валунами тянет сквозняком.`;
            }
        }
    },
    {
        chainId: "ancient",
        step: 5,
        text: "В пещере на вершине Пика вас ждал призрак Мастера Юнь. Он прижимал к колену край свитка кривым мизинцем.",
        type: "reward",
        condition: (g) => g.flags.ancient_step === 4 && g.years - g.flags.ancient_year >= 5 && g.realmIndex >= 6,
        effect: (g) => {
            g.flags.ancient_step = 99;
            const known = g.hasTechnique("void_perception");
            if (!known) g.learnTechnique("void_perception");
            g.spirit += 2;
            g.stones += 50;
            const teacher = g.flags.council_prisoner_freed
                ? "«Она свободна?» Вы кивнули. Юнь разгладил край свитка. «В тот день она доверила мне эту копию. С тех пор я только и ждал вестей»."
                : "Юнь указал на приписку у последней строки. «Я обещал сберечь эту копию. Теперь твой черёд».";
            const lesson = known
                ? "Вы узнали «Восприятие Пустоты» и произнесли последнюю строку наизусть. Призрак улыбнулся и исчез."
                : "Юнь читал вслух. Между двумя слогами вы расслышали взмах крыльев далеко внизу. Когда открыли глаза, на камне лежал один свиток. Изучена техника «Восприятие Пустоты».";
            return `${teacher} ${lesson} +2 дух, +50 камней.`;
        }
    },

    // --- Кризис Секты (4 части) ---
    {
        chainId: "sect_crisis",
        step: 1,
        text: "После вечернего собрания вас попросили задержаться. Дождались, пока уйдут старейшины.",
        type: "event",
        condition: (g) => !!g.sect && g.realmIndex >= 4 && !g.flags.sect_crisis_step,
        effect: (g) => {
            g.flags.sect_crisis_sect = g.sect.id;
            g.flags.sect_crisis_step = 1;
            g.flags.sect_crisis_year = g.years;
            return SECT_CRISIS_STORIES[g.sect.id].warning;
        }
    },
    {
        chainId: "sect_crisis",
        step: 2,
        text: "После долгих лет расспросов след привёл вас к одному из старейшин.",
        type: "event",
        condition: (g) => g.isSectCrisisHome() && g.flags.sect_crisis_step === 1 && g.years - g.flags.sect_crisis_year >= 15,
        effect: (g) => {
            g.flags.sect_crisis_step = 2;
            g.flags.sect_crisis_year = g.years;
            g.spirit += 1;
            return `${SECT_CRISIS_STORIES[g.sect.id].clue} +1 дух.`;
        }
    },
    {
        chainId: "sect_crisis",
        step: 3,
        text: "Из тумана выступает старейшина Лю. Он уже вынул меч из ножен.",
        type: "danger",
        condition: (g) => g.isSectCrisisHome() && g.flags.sect_crisis_step === 2 && g.years - g.flags.sect_crisis_year >= 15
            && !g.flags.liu_pursuit && !g.activeAdventures.some(a => a.id === "elder_betrayal"),
        effect: (g) => {
            if (!g.isSectCrisisHome() || g.flags.sect_crisis_step !== 2 || g.flags.liu_pursuit
                || g.activeAdventures.some(a => a.id === "elder_betrayal")) return "";
            g.flags.met_elder_liu = true;
            const power = 20 + g.realmIndex * 4;
            const words = SECT_CRISIS_STORIES[g.sect.id].defense;
            if (g.getCombatPower() >= power) {
                const sword = g.defeatLiu();
                g.strength += 2;
                return `${words} Вы выбили меч из рук Лю. Старейшина побеждён. +2 сила.${sword ? ` Трофей: ${sword.name}.` : ""}`;
            } else {
                g.flags.sect_crisis_year = g.years;
                const baseLoss = 0.20;
                const retention = g.getQiRetention();
                const loss = Math.floor(g.qi * baseLoss * (1 - retention));
                g.qi = Math.max(0, g.qi - loss);
                g.addAdventureRumor("elder_betrayal");
                const trail = g.flags.liu_escaped ? "Лю вновь скрылся. Теперь он знает, что вы его ищете." : "Его следы ведут в Ущелье Чёрного Тумана.";
                return `${words} Лю пробил вашу защиту. −${loss} ци${retention > 0 ? ` (удержание: ${Math.round(retention * 100)}%)` : ""}. Мощь: ${Math.floor(g.getCombatPower())}/${power}. ${trail}`;
            }
        }
    },
    {
        chainId: "sect_crisis",
        step: 4,
        text: "Старейшины принесли вам дары в память о победе над Лю.",
        type: "reward",
        condition: (g) => g.isSectCrisisHome() && !!g.flags.liu_defeated && g.flags.sect_crisis_step === 3 && g.years - g.flags.sect_crisis_year >= 5,
        effect: (g) => {
            if (!g.isSectCrisisHome() || !g.flags.liu_defeated || g.flags.sect_crisis_step !== 3) return "";
            g.flags.sect_crisis_step = 99;
            g.flags.coreDisciple = true;
            g.spirit += 2;
            g.stones += 100;
            g.pills += 5;
            return `${SECT_CRISIS_STORIES[g.sect.id].farewell} Награда за верность: +2 дух, +100 камней, +5 пилюль.`;
        }
    },
);
