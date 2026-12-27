// ============================================================
// EVENTS/LATE.JS — Высший тир (реалм 8-9) + Бессмертный тир (10+)
// ============================================================

EVENTS.push(
    // === ВЫСШИЙ ТИР (реалм 8-9) ===
    {
        id: "nearby_tribulation",
        text: "На соседней вершине кто-то принимает Небесную Кару. После каждого удара на миг виден человек, стоящий во весь рост. Одна из молний сворачивает к вам.",
        type: "danger",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            if (g.spirit >= 30 + g.realmIndex * 5) {
                const qiGain = grantEventQi(g, 0.1);
                return `Вы поймали молнию в ладони и провели остаток разряда через меридианы. ${formatQiGain(qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.2);
            g.qi = Math.max(0, g.qi - loss);
            return `Кожу на плече рассекло до кости. −${loss} ци`;
        }
    },
    {
        id: "demon_lord_awakens",
        text: "Из-под каменных плит доносится тяжёлое дыхание. С каждым выдохом гаснет ещё один знак на печати, сдерживающей владыку демонов.",
        type: "danger",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            if (g.getCombatPower() >= 60 + g.realmIndex * 10) {
                const reward = 50 + g.realmIndex * 10;
                const strBonus = 1 + Math.floor(g.realmIndex / 2);
                g.stones += reward;
                g.strength += strBonus;
                g.flags.wonCombat = true;
                return `Вы вдавили последнюю плиту на место. Дыхание под ней стихло. ${formatCountedReward(reward, "stones")}, +${strBonus} сила`;
            }
            const loss = Math.floor(g.qi * 0.35);
            g.qi = Math.max(0, g.qi - loss);
            return `Плита приподнялась вместе с вами. Вы едва успели отскочить. −${loss} ци`;
        }
    },
    {
        id: "spatial_rift",
        text: "Поперёк горной тропы открылась трещина. По ту сторону тоже утро, только солнце встаёт на западе.",
        type: "reward",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.25);
            g.pills += 5;
            return `Вы шагнули за трещину и тут же отдёрнули ногу. В руке оказалась склянка с пятью пилюлями. ${withQiGain("+5 пилюль", qiGain)}`;
        }
    },
    {
        id: "fallen_immortal_will",
        text: "Ваши пальцы сами складываются в печать. «Какие у тебя послушные руки», — произносит вашими губами дух павшего бессмертного.",
        type: "danger",
        condition: (g) => g.realmIndex >= 8,
        effect: (g) => {
            if (g.spirit >= 40 + g.realmIndex * 5) {
                g.spirit += 2;
                g.luck += 1;
                return "Вы разжали пальцы по одному. Чужая воля угасла, а память о печати осталась. +2 дух, +1 удача";
            }
            const loss = Math.floor(g.qi * 0.4);
            g.qi = Math.max(0, g.qi - loss);
            return `Чтобы сорвать печать, пришлось ударить себя по руке. −${loss} ци`;
        }
    },

    // === ВЫСШИЙ ТИР (доп. события) ===
    {
        id: "heavenly_dao_whisper",
        text: "На вершине горы вы услышали шёпот Небесного Дао. Ни одного слова разобрать не удалось, зато дыхание само подстроилось под его ритм.",
        type: "reward",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.15);
            g.spirit += 1;
            return `К подножию вы спустились на одном выдохе. ${withQiGain("+1 дух", qiGain)}`;
        }
    },
    {
        id: "tribulation_lightning_harvest",
        text: "На скале, в которую била Небесная Кара, выросла щётка кристаллов. Между гранями ещё скачут искры.",
        type: "reward",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const stones = 25 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 4);
            g.stones += stones;
            return `За громовые минералы платят щедро. ${formatCountedReward(stones, "stones")}`;
        }
    },
    {
        id: "mahayana_pressure",
        text: "Встречный мастер Махаяны остановился и сложил руки в приветствии. Под тяжестью его ауры плиты дороги подались вниз.",
        type: "danger",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            if (g.spirit >= 25 + g.realmIndex * 4) {
                g.strength += 1;
                g.spirit += 1;
                return "Вы ответили поклоном. Плиты под ногами встречного просели на ту же глубину. Он улыбнулся. +1 сила, +1 дух";
            }
            const loss = Math.floor(g.qi * 0.12);
            g.qi = Math.max(0, g.qi - loss);
            return `Вы удержались на ногах, но ответить на приветствие смогли, лишь когда мастер прошёл мимо. −${loss} ци.`;
        }
    },
    {
        id: "ancient_battlefield_legacy",
        text: "Тысячи лет назад здесь бились бессмертные. Там, где столкнулись два удара, ци до сих пор стоит в воздухе стеной кристаллов.",
        type: "reward",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.18);
            const stones = 15 + g.realmIndex * 3;
            g.stones += stones;
            return withQiGain(`${formatCountedReward(stones, "stones")} из кристаллов древней силы`, qiGain);
        }
    },
    {
        id: "heavenly_dao_test",
        text: "Вы почувствовали взгляд Небес. Внезапно даже собственное имя пришлось вспоминать по слогам.",
        type: "danger",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const totalPower = g.strength + g.spirit;
            if (totalPower >= 40 + g.realmIndex * 5) {
                g.spirit += 1;
                const qiGain = grantEventQi(g, 0.1);
                return `Вы назвали себя вслух. Давление исчезло. ${withQiGain("+1 дух", qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.2);
            g.qi = Math.max(0, g.qi - loss);
            return `Когда наваждение прошло, вы стояли на коленях. −${loss} ци`;
        }
    },
    {
        id: "void_whale_sighting",
        text: "Тень Пустотного Кита легла сразу на два горных хребта. С его чешуи сыплется золотая пыль.",
        type: "event",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 9,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.08);
            g.luck += 1;
            return `Вы успели подставить под неё ладони. ${withQiGain("+1 удача", qiGain)}`;
        }
    },

    // === БЕССМЕРТНЫЙ ТИР (реалм 10+) ===
    {
        id: "immortal_clan_war",
        text: "Битва между кланами бессмертных сотрясла пространство! Волны энергии разрушают горы.",
        type: "danger",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            if (g.getCombatPower() >= 100 + g.realmIndex * 15) {
                const reward = 100 + g.realmIndex * 20;
                g.stones += reward;
                g.flags.wonCombat = true;
                return `Вы вмешались и заслужили уважение обоих кланов! ${formatCountedReward(reward, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.2);
            g.qi = Math.max(0, g.qi - loss);
            g.stones += 30;
            return `Вы укрылись от ударной волны. -${loss} ци, но +30 камней из обломков`;
        }
    },
    {
        id: "divine_artifact_shard",
        text: "Среди осколков древнего храма вы нашли фрагмент Божественного Артефакта! Он пульсирует невероятной силой.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            const statBonus = 2 + Math.floor(g.realmIndex / 2);
            g.strength += statBonus;
            g.spirit += statBonus;
            const qiGain = grantEventQi(g, 0.3);
            return `Фрагмент артефакта влился в ваше тело! +${statBonus} сила, ${withQiGain(`+${statBonus} дух`, qiGain)}`;
        }
    },
    {
        id: "golden_immortal_message",
        text: "Древний Золотой Бессмертный оставил послание в потоке времени. Слова обращены... к вам?",
        type: "reward",
        condition: (g) => g.realmIndex >= 11,
        effect: (g) => {
            const spiritBonus = 1 + Math.floor(g.realmIndex / 2);
            const luckBonus = 1 + Math.floor(g.realmIndex / 3);
            g.spirit += spiritBonus;
            g.luck += luckBonus;
            const qiGain = grantEventQi(g, 0.2);
            return `«Упорство — единственный путь.» Мудрость Золотого Бессмертного! +${spiritBonus} дух, ${withQiGain(`+${luckBonus} удача`, qiGain)}`;
        }
    },
    {
        id: "heavenly_palace_hunt",
        text: "Небесный Дворец объявил охоту на отступников! Вас приняли за одного из них. Небесные стражи атакуют!",
        type: "danger",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            if (g.getCombatPower() >= 120 + g.realmIndex * 20) {
                const strBonus = 1 + Math.floor(g.realmIndex / 2);
                g.strength += strBonus;
                const reward = 80 + g.realmIndex * 15;
                g.stones += reward;
                g.flags.wonCombat = true;
                return `Вы доказали свою невиновность силой! +${strBonus} сила, ${formatCountedReward(reward, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.3);
            g.qi = Math.max(0, g.qi - loss);
            return `Вы бежали, скрывшись в пространственном разрыве. -${loss} ци`;
        }
    },
    {
        id: "spatial_storm_immortal",
        text: "Пространственная буря обрушилась на Бессмертный Мир! Законы реальности искажаются.",
        type: "danger",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            if (g.spirit >= 60 + g.realmIndex * 10) {
                const qiGain = grantEventQi(g, 0.15);
                g.luck += 1;
                return `Вы прочитали узоры бури и постигли тайну пространства! ${withQiGain("+1 удача", qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.25);
            g.qi = Math.max(0, g.qi - loss);
            return `Буря швырнула вас через пространство. -${loss} ци`;
        }
    },
    {
        id: "immortal_treasure_realm",
        text: "Тайное Царство Бессмертных открыло врата! Внутри — ресурсы, немыслимые для смертных.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            const stones = 50 + g.realmIndex * 10;
            g.stones += stones;
            g.pills += 8;
            return `${formatCountedReward(stones, "stones")}, +8 пилюль из Бессмертного Царства`;
        }
    },

    // === БЕССМЕРТНЫЙ ТИР (доп. события) ===
    {
        id: "dao_law_comprehension",
        text: "Сидя между облаками, вы внезапно узрели Закон — нить, связывающую все вещи. Понимание длилось лишь вздох, но изменило вас навсегда.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.12);
            g.spirit += 1 + Math.floor(g.realmIndex / 4);
            return `${withQiGain(`+${1 + Math.floor(g.realmIndex / 4)} дух`, qiGain)}. Постижение Закона.`;
        }
    },
    {
        id: "immortal_herb_garden",
        text: "Вы набрели на заброшенный сад бессмертного. Травы здесь росли тысячелетиями — каждый стебель пропитан эпохами.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            g.pills += 5 + Math.floor(g.realmIndex / 2);
            return `+${5 + Math.floor(g.realmIndex / 2)} пилюль из трав тысячелетней выдержки`;
        }
    },
    {
        id: "heavenly_court_decree",
        text: "Посланник Небесного Двора зачитал указ: новый закон о распределении духовных территорий. Это не касается вас напрямую... пока.",
        type: "event",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            g.luck += 1;
            return "+1 удача. Политика бессмертных — опасная игра, но осведомлённость не помешает.";
        }
    },
    {
        id: "ancient_immortal_duel",
        text: "Два древних бессмертных сошлись в поединке! Пространство трещит, звёзды гаснут. Вы едва успели поставить защитный барьер.",
        type: "danger",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            if (g.spirit >= 50 + g.realmIndex * 8) {
                g.strength += 1;
                g.spirit += 1;
                const qiGain = grantEventQi(g, 0.08);
                return `+1 сила, ${withQiGain("+1 дух", qiGain)}. Наблюдение за боем мастеров — бесценный опыт.`;
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            return `-${loss} ци от ударных волн. Слишком близко!`;
        }
    },
    {
        id: "time_river_glimpse",
        text: "Вы заглянули в Реку Времени. На миг увидели прошлое — и возможное будущее. Голова раскалывается, но знание осталось.",
        type: "event",
        condition: (g) => g.realmIndex >= 11,
        effect: (g) => {
            g.spirit += 2;
            g.luck += 1;
            return "+2 дух, +1 удача. Время — величайший учитель.";
        }
    },
    {
        id: "void_beast_territory",
        text: "Вы случайно забрели на территорию Пустотного Зверя! Его рёв исказил пространство вокруг.",
        type: "danger",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            const power = 80 + g.realmIndex * 12;
            if (g.getCombatPower() >= power) {
                const reward = 60 + g.realmIndex * 10;
                g.stones += reward;
                g.strength += 1;
                g.flags.wonCombat = true;
                return `Зверь повержен! ${formatCountedReward(reward, "stones")}, +1 сила`;
            }
            const loss = Math.floor(g.qi * 0.2);
            g.qi = Math.max(0, g.qi - loss);
            return `-${loss} ци. Вы сбежали через пространственный разрыв.`;
        }
    },
    {
        id: "karma_thread_vision",
        text: "На мгновение вы увидели нити кармы, опутывающие мир. Ваша собственная нить тянулась далеко — к чему-то огромному.",
        type: "event",
        condition: (g) => g.realmIndex >= 11,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.1);
            g.spirit += 1;
            return `${withQiGain("+1 дух", qiGain)}. Карма плетёт свои узоры...`;
        }
    },
    {
        id: "celestial_phenomenon",
        text: "От каждой травинки легло по девять теней. Вы подняли голову. Над горизонтом в ряд стояли девять солнц.",
        type: "reward",
        condition: (g) => {
            const last = g.prestige.lastNineSunsYear;
            return g.realmIndex >= 10 && (!Number.isSafeInteger(last) || last < 0 || g.years - last >= 10000);
        },
        effect: (g) => {
            g.prestige.lastNineSunsYear = g.years;
            const qiGain = grantEventQi(g, 0.2);
            const stones = 30 + g.realmIndex * 5;
            g.stones += stones;
            return `Летописцы ждут такого рассвета по десять тысяч лет. ${withQiGain(formatCountedReward(stones, "stones"), qiGain)}`;
        }
    },
    {
        id: "immortal_dao_conference",
        text: "Великая Конференция Дао! Бессмертные со всех сторон света собрались для обмена знаниями. Вы слушали три дня и три ночи.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            g.spirit += 2;
            const qiGain = grantEventQi(g, 0.1);
            return `${withQiGain("+2 дух", qiGain)}. Мудрость тысячелетий сконцентрирована в одном зале.`;
        }
    },
    {
        id: "space_fold_treasure",
        text: "Складка пространства! Вы провалились в щель между мирами и обнаружили забытое хранилище.",
        type: "reward",
        condition: (g) => g.realmIndex >= 11,
        effect: (g) => {
            const stones = 70 + g.realmIndex * 15;
            g.stones += stones;
            g.pills += 5;
            return `${formatCountedReward(stones, "stones")}, +5 пилюль из межмирового хранилища`;
        }
    },
    {
        id: "heavenly_dao_erosion",
        text: "Небесное Дао давит на вас! Чем сильнее вы становитесь, тем больше оно пытается стереть ваше существование.",
        type: "danger",
        condition: (g) => g.realmIndex >= 12,
        effect: (g) => {
            if (g.spirit >= 80 + g.realmIndex * 10) {
                g.strength += 2;
                g.spirit += 1;
                return "+2 сила, +1 дух. Вы выдержали давление Небесного Дао! Это закалило вашу волю.";
            }
            const loss = Math.floor(g.qi * 0.25);
            g.qi = Math.max(0, g.qi - loss);
            g.strength = Math.max(1, g.strength - 1);
            return `-${loss} ци, -1 сила. Давление Небесного Дао разрушительно.`;
        }
    },
    {
        id: "reincarnation_memory",
        text: "Во время медитации вы ощутили отголоски чужих жизней. Может быть, ваших прошлых воплощений?",
        type: "event",
        condition: (g) => g.realmIndex >= 10,
        effect: (g) => {
            g.spirit += 1;
            g.strength += 1;
            return "+1 дух, +1 сила. Эхо прошлых жизней принесло крупицы опыта.";
        }
    },

    // === СЛУХИ О ПРИКЛЮЧЕНИЯХ ===
    {
        id: "rumor_fallen_immortal",
        text: "Над Пиком Девяти Драконов треснуло небо. В разломе виден край крыши. Старейшины спорят, от какого зала Небесного Дворца он откололся.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("fallen_immortal") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("fallen_immortal") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_oblivion_gate",
        text: "На краю мира появилась трещина, из которой сочится тьма. Те, кто подходил близко, забывали своё имя. Старейшины назвали её Вратами Забвения.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("oblivion_gate") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("oblivion_gate") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
);
