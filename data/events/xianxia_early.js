// ============================================================
// EVENTS/XIANXIA_EARLY.JS — Новые события в стиле xianxia (реалм 0-4)
// Чеки через _eventCheck(stat, порог): 85-95% шанс
// ============================================================

EVENTS.push(
    // --- 1. Аукцион мелких сокровищ ---
    {
        id: "small_auction",
        text: "У дороги торгуют неразобранной поклажей. «Десять камней за узел. Развязывать после покупки!»",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4 && g.stones >= 10,
        effect: (g) => {
            g.stones -= 10;
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (totalLuck >= 10 && Math.random() < 0.4) {
                const art = g.generateArtifact("common");
                if (art && g.addArtifact(art)) {
                    return `За старой подкладкой нашёлся артефакт «${art.name}». −10 камней.`;
                }
            }
            g.pills += 2;
            return "На дне узла перекатывались две пилюли. −10 камней, +2 пилюли.";
        }
    },

    // --- 2. Надменный молодой мастер ---
    {
        id: "arrogant_young_master",
        text: "Юнец в шёлковом халате перегородил вам дорогу. «На колени, деревенщина! Я наследник рода Лю!» За его спиной ухмыляются двое охранников.",
        type: "danger",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4,
        effect: (g) => {
            const threshold = 5 + g.realmIndex * 8;
            if (_eventCheck(g.getCombatPower(), threshold)) {
                const stones = 8 + Math.floor(Math.random() * 8);
                g.stones += stones;
                g.luck += 1;
                return `Вы подсекли юнца. Охранники унесли его на руках, обронив кошель. +${stones} камней, +1 удача`;
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            g.spirit += 1;
            return `Охранники скрутили вам руки. Пришлось опуститься на колено. −${loss} ци, +1 дух`;
        }
    },

    // --- 3. Сломанная духовная жила ---
    {
        id: "broken_meridian",
        text: "Посреди медитации от плеча до кончиков пальцев прострелила боль. Один из меридианов не выдержал напора ци.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 4 && g.qi >= g.qiNeeded() * 0.1,
        effect: (g) => {
            const loss = Math.floor(g.qi * 0.10);
            g.qi = Math.max(0, g.qi - loss);
            g.strength += 2;
            return `К утру канал затянулся. Теперь ци свободно течёт там, где её приходилось проталкивать по капле. −${loss} ци, +2 сила`;
        }
    },

    // --- 4. Бродячий лекарь ---
    {
        id: "wandering_physician",
        text: "Старик с тыквой-горлянкой остановил вас на дороге. «Дай-ка пульс проверю». Два пальца на запястье, укол под ухом. Дышать сразу стало легче.",
        type: "reward",
        condition: (g) => g.realmIndex <= 3 && !g.flags.wandering_physician,
        effect: (g) => {
            g.flags.wandering_physician = true;
            g.spirit += 1;
            const qiGain = grantEventQi(g, 0.05);
            return `Вы обернулись поблагодарить лекаря. На дороге ещё пахло вином и травами. ${withQiGain("+1 дух", qiGain)}`;
        }
    },

    // --- 5. Испытание водопадом ---
    {
        id: "waterfall_trial",
        text: "Под водопадом чернеет отполированный камень. На нём едва хватает места, чтобы сесть, скрестив ноги. Вы входите в поток.",
        type: "danger",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4,
        effect: (g) => {
            const threshold = 5 + g.realmIndex * 8;
            if (_eventCheck(g.strength, threshold)) {
                g.strength += 2;
                const qiGain = grantEventQi(g, 0.08);
                return `Вы просидели под водопадом, пока не научились дышать между ударами воды. ${withQiGain("+2 сила", qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            g.strength += 1;
            return `Поток сбил вас с ног. До берега пришлось выгребать против течения. −${loss} ци, +1 сила`;
        }
    },

    // --- 6. Нефритовая красавица в беде ---
    {
        id: "jade_beauty_rescue",
        text: "Девушка в белом бежит по тропе, прижимая к боку окровавленную руку. За ней по пятам трое в чёрном.",
        type: "danger",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 5,
        effect: (g) => {
            const combatThreshold = 10 + g.realmIndex * 8;
            const spiritThreshold = 8 + g.realmIndex * 6;
            if (_eventCheck(g.getCombatPower(), combatThreshold)) {
                g.luck += 1;
                g.spirit += 1;
                const stones = 5 + Math.floor(Math.random() * 6);
                g.stones += stones;
                g.flags.jade_beauty_saved = true;
                return `Вы перекрыли тропу. Когда преследователи отступили, девушка отдала вам свой кошель. «Я у вас в долгу». +1 удача, +1 дух, +${stones} камней`;
            }
            if (_eventCheck(g.spirit + g.getArtifactBonus("spirit"), spiritThreshold)) {
                g.spirit += 1;
                g.flags.jade_beauty_saved = true;
                return `Вы послали по тропе её двойника. Пока трое гнались за иллюзией, девушка скрылась в лесу. +1 дух`;
            }
            return "Один из троих плечом сбил вас с тропы. Когда вы поднялись, погоня уже скрылась за перевалом.";
        }
    },

    // --- 7. Ядовитое болото ---
    {
        id: "poison_swamp",
        text: "Посреди болота светится корень Травы Девяти Ядов. Чем ближе вы к нему подходите, тем сильнее жжёт в груди.",
        type: "danger",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 5,
        effect: (g) => {
            const threshold = 8 + g.realmIndex * 6;
            if (_eventCheck(g.spirit + g.getArtifactBonus("spirit"), threshold)) {
                g.pills += 3;
                const qiGain = grantEventQi(g, 0.05);
                return `Духовный щит сдержал яд. Целого корня хватило на три пилюли. ${withQiGain("+3 пилюли", qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.20);
            g.qi = Math.max(0, g.qi - loss);
            g.pills += 1;
            return `Яд просочился сквозь щит. Из обрывка корня удалось сварить одну пилюлю. −${loss} ци, +1 пилюля`;
        }
    },

    // --- 8. Каменная стела предка ---
    {
        id: "ancestor_stele",
        text: "В горном ущелье надпись на стеле уходит под землю. Вы отгребли щебень, чтобы дочитать последнюю строку.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.10);
            g.spirit += 1;
            return `Внизу прописаны паузы между вдохами. Вы вернулись к первой строке и начали заново. ${withQiGain("+1 дух", qiGain)}`;
        }
    },

    // --- 9. Проигранное пари ---
    {
        id: "qi_dice_gamble",
        text: "«По пятнадцать камней с каждого?» Улыбчивый культиватор тряхнул чашкой. На игральных костях засветились точки.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && g.stones >= 15,
        effect: (g) => {
            g.stones -= 15;
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 8)) {
                g.stones += 30;
                return "Кости легли в вашу пользу. Улыбка у игрока стала натянутой. +15 камней чистой прибыли.";
            }
            g.spirit += 1;
            return "Вы проиграли. Зато теперь знаете, зачем он всякий раз дул на край чашки. −15 камней, +1 дух";
        }
    },

    // --- 10. Опустевший рынок духов ---
    {
        id: "abandoned_spirit_market",
        text: "На заброшенном рынке ветер треплет обрывки полога. Из-под опрокинутого прилавка доносится тихий звон.",
        type: "reward",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 5,
        effect: (g) => {
            const roll = Math.random();
            if (roll < 0.35) {
                const stones = 5 + Math.floor(Math.random() * 11);
                g.stones += stones;
                return `Мешочек с камнями под сломанным прилавком. +${stones} камней`;
            } else if (roll < 0.65) {
                const pills = 1 + Math.floor(Math.random() * 3);
                g.pills += pills;
                return `Под грудами разбитых склянок уцелела коробка с пилюлями. +${pills} ${_plural(pills, "пилюля", "пилюли", "пилюль")}`;
            } else {
                const dust = 5 + Math.floor(Math.random() * 6);
                g.artifactDust += dust;
                return `Когда вы приподняли прилавок, остатки артефакта осыпались вам в ладони. +${dust} пыли`;
            }
        }
    },

    // --- Эхо: Лис из каравана ---
    {
        id: "fox_demon_echo",
        text: "На крыше над рыночной площадью сидит серебристый лис. Стоило вам поднять голову, как он навострил уши.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && g.realmIndex <= 7 && (g.completedAdventures || []).includes("lost_caravan") && !g.flags.fox_echo,
        weight: () => 3,
        effect: (g) => {
            g.flags.fox_echo = true;
            switch (g.flags.fox_caravan_outcome) {
                case "true_name": return "Лис приложил лапу к морде. Вы сжали губы и кивнули. Его имя осталось между вами.";
                case "gift": return "Он чинно поклонился, как Чжоу Вэй на перевале, и повёл за собой заблудившегося купца. Интересно, сколько нынче берут проводники?";
                case "fight": return "Лис поспешно подобрал хвост. Уж этот жест вы помните с той встречи у водопада.";
                case "escaped": return "С крыши к вашим ногам скатился пустой пузырёк с печатью Чжоу Вэя. Сверху донеслось тихое хихиканье.";
                case "waited": return "Лис улёгся поудобнее и стал ждать, кто первым отведёт взгляд. На этот раз вы уступили ему до наступления весны.";
                default: return "Вы пригляделись. Лис подмигнул и скрылся за коньком крыши.";
            }
        }
    }
);
