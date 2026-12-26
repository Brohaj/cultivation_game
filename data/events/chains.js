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
        text: "На перекрёстке вы встретили странного торговца в чёрном плаще. Он подмигнул вам и исчез в толпе. Странно...",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.years >= 30 && !g.flags.merchant_step,
        minYearsBetween: 20,
        effect: (g) => {
            g.flags.merchant_step = 1;
            g.flags.merchant_year = g.years;
            return "Что-то подсказывает — вы ещё встретитесь.";
        }
    },
    {
        chainId: "merchant",
        step: 2,
        text: "Торговец в чёрном плаще снова! На этот раз он предложил вам сделку: запечатанный свёрток за 30 камней. «Поверь, оно того стоит», — сказал он с усмешкой.",
        type: "event",
        condition: (g) => g.flags.merchant_step === 1 && g.years - g.flags.merchant_year >= 15 && g.stones >= 30,
        effect: (g) => {
            g.stones -= 30;
            g.flags.merchant_step = 2;
            g.flags.merchant_year = g.years;
            return "-30 камней. Торговец вручил вам запечатанный свёрток.";
        }
    },
    {
        chainId: "merchant",
        step: 3,
        text: "Вы наконец вскрыли свёрток торговца. Внутри — пять древних пилюль и записка: «Для того, кто не побоялся рискнуть». Пилюли сохранили силу за долгие годы!",
        type: "reward",
        condition: (g) => g.flags.merchant_step === 2 && g.years - g.flags.merchant_year >= 5,
        effect: (g) => {
            g.flags.merchant_step = 99;
            g.pills += 5;
            g.spirit += 1;
            g.luck += 1;
            return "+5 пилюль, +1 дух, +1 удача — невероятная сделка!";
        }
    },

    // --- Наследие Древнего (5 частей) ---
    {
        chainId: "ancient",
        step: 1,
        text: "В старой библиотеке вы нашли странную карту с пометкой «Наследие Мастера Юнь». Часть карты стёрта...",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && !g.flags.ancient_step,
        minYearsBetween: 30,
        effect: (g) => {
            g.flags.ancient_step = 1;
            g.flags.ancient_year = g.years;
            return "Вы сохранили карту. Не хватает её второй половины.";
        }
    },
    {
        chainId: "ancient",
        step: 2,
        text: "Странствующий торговец продавал старые свитки. Среди них — вторая часть карты Мастера Юнь!",
        type: "event",
        condition: (g) => g.flags.ancient_step === 1 && g.years - g.flags.ancient_year >= 20,
        effect: (g) => {
            g.flags.ancient_step = 2;
            g.flags.ancient_year = g.years;
            const price = Math.min(g.stones, 10);
            g.stones -= price;
            return "Обе части карты у вас. Но последний знак пока не удаётся прочесть." + (price ? " " + formatCountedReward(-price, "stones") + "." : "");
        }
    },
    {
        chainId: "ancient",
        step: 3,
        text: "Во сне вам явился призрак старика. «Ты собрал мою карту. Твоя ци раскроет последний знак. Иди к Пику Облачного Журавля. Я жду.» Вы проснулись в холодном поту.",
        type: "event",
        condition: (g) => g.flags.ancient_step === 2 && g.years - g.flags.ancient_year >= 15,
        effect: (g) => {
            g.flags.ancient_step = 3;
            g.flags.ancient_year = g.years;
            return "Путь к Пику Облачного Журавля теперь ясен.";
        }
    },
    {
        chainId: "ancient",
        step: 4,
        text: "Путь к наследию Мастера Юнь вновь зовёт вас на Пик Облачного Журавля.",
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
            const power = 15 + g.realmIndex * 5;
            if (g.getCombatPower() >= power) {
                g.flags.ancient_step = 4;
                g.flags.ancient_year = g.years;
                g.adventureRumors = g.adventureRumors.filter(r => r.id !== "crane_peak");
                g.strength += 1;
                return "Голем повержен! +1 сила. Путь к вершине открыт.";
            } else {
                g.flags.ancient_year = g.years;
                const baseLoss = 0.15;
                const retention = g.getQiRetention();
                const loss = Math.floor(g.qi * baseLoss * (1 - retention));
                g.qi = Math.max(0, g.qi - loss);
                g.addAdventureRumor("crane_peak");
                return `Голем отбросил вас! -${loss} ци${retention > 0 ? ` (удержание: ${Math.round(retention * 100)}%)` : ""}. Мощь: ${Math.floor(g.getCombatPower())}/${power}. Возможно, есть обходной путь...`;
            }
        }
    },
    {
        chainId: "ancient",
        step: 5,
        text: "В пещере на вершине Пика вас ждал призрак Мастера Юнь. На коленях он держал раскрытый свиток.",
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
                ? "Вы узнали «Восприятие Пустоты» и дочитали последнюю строку наизусть. Призрак улыбнулся и исчез."
                : "Пока Юнь читал, вы учились различать пустоту между звуками. Когда открыли глаза, на камне лежал один свиток. Изучена техника «Восприятие Пустоты».";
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
        text: "Годы расспросов позади. Наконец у вас в руках улика.",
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
                const trail = g.flags.liu_escaped ? "Лю вновь скрылся. Теперь он знает, что вы его ищете." : "Он сбежал в Ущелье Чёрного Тумана...";
                return `${words} Старейшина Лю сильнее! −${loss} ци${retention > 0 ? ` (удержание: ${Math.round(retention * 100)}%)` : ""}. Мощь: ${Math.floor(g.getCombatPower())}/${power}. ${trail}`;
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
