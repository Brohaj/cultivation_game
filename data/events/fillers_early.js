// ============================================================
// EVENTS/FILLERS_EARLY.JS — Атмосферные филлеры (реалм 0-7)
// Повторяемые, кулдаун 50 лет. Ноль статов, максимум ци/дао 2-3%
// ============================================================

EVENTS.push(
    // --- 1. Рассвет над долиной ---
    {
        id: "valley_dawn",
        text: "Солнце осветило туман в долине. Пока вы стояли на пороге, из него одна за другой выплыли крыши.",
        type: "event",
        condition: (g) => g.realmIndex <= 5 && g.years - (g.flags._cd_valley_dawn || 0) >= 50,
        effect: (g) => {
            g.flags._cd_valley_dawn = g.years;
            const qiGain = grantEventQi(g, 0.03);
            return formatQiGain(qiGain);
        }
    },

    // --- 2. Дождь на черепице ---
    {
        id: "rain_on_tiles",
        text: "Дождь стучит по черепице. Под самую звонкую каплю вы подставили пустую чашу.",
        type: "event",
        condition: (g) => g.realmIndex <= 4 && g.years - (g.flags._cd_rain_on_tiles || 0) >= 50,
        effect: (g) => {
            g.flags._cd_rain_on_tiles = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `К вечеру вы уже различали на слух, сколько в ней воды. ${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "К вечеру вы уже различали на слух, сколько в ней воды.";
        }
    },

    // --- 3. Пьяный культиватор ---
    {
        id: "drunk_cultivator",
        text: "Из канавы доносились стихи. «Дао — как вода! Вода — как вино! Вино — как Дао!»",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && g.years - (g.flags._cd_drunk_cultivator || 0) >= 50,
        effect: (g) => {
            g.flags._cd_drunk_cultivator = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `На третьем круге вы подпевали. ${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "На третьем круге вы подпевали.";
        }
    },

    // --- 4. Ночной рынок ---
    {
        id: "night_market_filler",
        text: "На ночном рынке вы купили сахарного дракона на палочке. Съели хвост и долго глядели на огни сквозь янтарные крылья.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 6 && g.years - (g.flags._cd_night_market_filler || 0) >= 50,
        effect: (g) => {
            g.flags._cd_night_market_filler = g.years;
            const qiGain = grantEventQi(g, 0.02);
            return formatQiGain(qiGain);
        }
    },

    // --- 5. Журавли летят на юг ---
    {
        id: "cranes_south",
        text: "Клин журавлей потянулся к югу. Один отстал. Вы проводили его взглядом до самого перевала. Успел.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && g.years - (g.flags._cd_cranes_south || 0) >= 50,
        effect: (g) => {
            g.flags._cd_cranes_south = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.03);
                return `${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            const qiGain = grantEventQi(g, 0.03);
            return formatQiGain(qiGain);
        }
    },

    // --- 6. Неудачный алхимик ---
    {
        id: "failed_alchemist",
        text: "Юноша рыдал над котлом с зелёной жижей. «Это должна была быть пилюля бессмертия!» Жижа булькнула и выплеснулась ему в лицо.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && g.years - (g.flags._cd_failed_alchemist || 0) >= 50,
        effect: (g) => {
            g.flags._cd_failed_alchemist = g.years;
            return "Вы подали ему платок. Он поблагодарил и на всякий случай отжал платок обратно в котёл.";
        }
    },

    // --- 7. Спящий кот-дух ---
    {
        id: "sleeping_spirit_cat",
        text: "Двухвостый кот дремал на тёплом камне. Когда вы сели рядом, он нехотя убрал один хвост.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4 && g.years - (g.flags._cd_sleeping_spirit_cat || 0) >= 50,
        effect: (g) => {
            g.flags._cd_sleeping_spirit_cat = g.years;
            const qiGain = grantEventQi(g, 0.02);
            return formatQiGain(qiGain);
        }
    },

    // --- 8. Спор торговцев ---
    {
        id: "merchant_argument",
        text: "Два торговца спорили о цене булыжника. «Да ты приглядись, он же духовный!» — «Он у меня десять лет дверь подпирал!»",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 6 && g.years - (g.flags._cd_merchant_argument || 0) >= 50,
        effect: (g) => {
            g.flags._cd_merchant_argument = g.years;
            return "Пока они спорили, дверь захлопнулась.";
        }
    },

    // --- 9. Старая чайная ---
    {
        id: "old_teahouse",
        text: "В чайной на перекрёстке вы молча выпили три чашки чая. Для четвёртой хозяин принёс подушку под спину.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && g.years - (g.flags._cd_old_teahouse || 0) >= 50,
        effect: (g) => {
            g.flags._cd_old_teahouse = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "Хороший чай.";
        }
    },

    // --- 10. Звёздная ночь ---
    {
        id: "starry_night",
        text: "Ночь без единого облака. Столько звёзд, что голова кружилась. Где-то среди них — бессмертные, которые смотрят вниз. Или им уже давно не до нас.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7 && g.years - (g.flags._cd_starry_night || 0) >= 50,
        effect: (g) => {
            g.flags._cd_starry_night = g.years;
            const qiGain = grantEventQi(g, 0.03);
            return formatQiGain(qiGain);
        }
    },

    // --- 11. Курица переходит дорогу ---
    {
        id: "chicken_crosses_road",
        text: "Курица перешла дорогу прямо перед вами. Остановилась и оглянулась. Вы тоже остановились.",
        type: "event",
        condition: (g) => g.realmIndex <= 3 && g.years - (g.flags._cd_chicken || 0) >= 50,
        effect: (g) => {
            g.flags._cd_chicken = g.years;
            return "Тогда она перешла обратно.";
        }
    },

    // --- 12. Ребёнок и жаба ---
    {
        id: "kid_and_toad",
        text: "Мальчишка на корточках показывал жабе боевую стойку. Жаба моргнула и ускакала. «Ну и ладно! Ты просто не готова!»",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4 && g.years - (g.flags._cd_kid_toad || 0) >= 50,
        effect: (g) => {
            g.flags._cd_kid_toad = g.years;
            return "Через канаву он перепрыгнул в точности как она.";
        }
    }
);
