// ============================================================
// EVENTS/SECTS.JS — События сект (общие + уникальные для каждой)
// ============================================================

EVENTS.push(
    // --- Секта (общие) ---
    {
        id: "sect_recruitment",
        text: "В дороге вы разделили трапезу со странствующим старейшиной. На прощание он оттиснул на клочке бумаги свою печать.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 3 && !g.flags.sectRecommendation,
        effect: (g) => {
            g.flags.sectRecommendation = true;
            g.spirit += 1; g.stones += 20;
            const note = g.getCurrentEra().id === "desolation"
                ? "«Нашего зала больше нет. Если встретишь кого-нибудь с такой же печатью, передай, что мы по-прежнему учим»."
                : g.sect ? "«Передай привет вашим старейшинам. Они узнают этот знак»."
                    : "«Покажи её у ворот школы. Скажи, что мы вместе ели из одной миски».";
            return `${note} +1 дух, +20 камней.`;
        }
    },

    // == Секта Нефритовой Чистоты (jade_purity) ==
    {
        id: "jade_herb_garden",
        text: "На тропе к Нефритовому Саду пахнет горькой мятой. За оградой журчит вода.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "jade_purity" && g.realmIndex >= 2,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.1);
            g.pills += 2;
            const garden = g.getCurrentEra().id === "desolation"
                ? "Под обгоревшей оградой показались зелёные побеги. У родника дежурят двое учеников."
                : "Под широкими листьями целебных трав шумит ручей. За последней грядкой вода уходит в долину.";
            return `${garden} ${withQiGain("+2 пилюли", qiGain)}.`;
        }
    },
    {
        id: "jade_elder_lecture",
        text: "Старейшина Нефритовой Чистоты нарисовал реку с десятью рукавами. «Куда отведёте воду, чтобы спасти сад от паводка?»",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "jade_purity" && g.realmIndex >= 3,
        effect: (g) => {
            g.spirit += 1;
            return "Вы попросили вторую кисть и нанесли на карту деревни ниже по течению. Старейшина кивнул. +1 дух.";
        }
    },
    {
        id: "jade_formation_practice",
        text: "Ученики сомкнули защитную формацию. Дождь выдал слабое место. У одного из новичков промок рукав.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "jade_purity" && g.sect.rank >= 1,
        effect: (g) => {
            g.spirit += 1;
            g.luck += 1;
            const stones = 5 + g.sect.rank * 5;
            g.stones += stones;
            return `Вы чуть сместили круг. Даже на его краю теперь сухо. +1 дух, +1 удача, +${stones} камней.`;
        }
    },

    // == Орден Алого Пламени (crimson_flame) ==
    {
        id: "crimson_arena",
        text: "Три удара молота. Орден открывает Турнир Пламени!",
        type: "danger",
        condition: (g) => g.sect && g.sect.id === "crimson_flame" && g.realmIndex >= 3,
        effect: (g) => {
            const power = 10 + g.realmIndex * 5;
            const arena = g.getCurrentEra().id === "desolation"
                ? "Круг очертили в золе на месте сгоревшего зала. Зрителей хватило ровно на один ряд."
                : "Трибуны ревут. По каменным плитам пляшут искры.";
            if (g.getCombatPower() >= power) {
                const reward = 10 + g.realmIndex * 5;
                g.stones += reward;
                g.strength += 1;
                g.flags.wonCombat = true;
                return `${arena} Победа в турнире! ${formatCountedReward(reward, "stones")}, +1 сила.`;
            }
            g.strength += 1;
            return `${arena} Вы за чертой. Соперник подаёт вам руку. +1 сила.`;
        }
    },
    {
        id: "crimson_forge_access",
        text: "Кузнец Ордена машет вам рукой. «Сегодня закаляем кости. Подходи ближе!»",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "crimson_flame" && g.realmIndex >= 4,
        effect: (g) => {
            g.strength += 1;
            return g.getCurrentEra().id === "desolation"
                ? "Мехи сшили из старых плащей. Огонь под открытым небом всё такой же жаркий. +1 сила."
                : "Молот ударил по наковальне. Звон отдался в каждом суставе. Кузнец всё это время следил за вашей тенью. +1 сила.";
        }
    },
    {
        id: "crimson_beast_hunt",
        text: "На глине у переправы следы когтей. Охотники Ордена затягивают ремни. «След свежий. С нами?»",
        type: "danger",
        condition: (g) => g.sect && g.sect.id === "crimson_flame" && g.realmIndex >= 3,
        effect: (g) => {
            const power = 8 + g.realmIndex * 4;
            if (g.getCombatPower() >= power) {
                const stones = 8 + g.realmIndex * 3;
                g.stones += stones;
                g.pills += 1;
                g.flags.wonCombat = true;
                const hunt = g.getCurrentEra().id === "desolation"
                    ? "Мяса хватит до весны. Шкурой накрыли прохудившийся шатёр Ордена." : "Зверя взяли у самой воды. Назад шли медленно, меняясь у тяжёлых носилок.";
                return `${hunt} ${formatCountedReward(stones, "stones")}, +1 пилюля из ядра зверя.`;
            }
            const loss = Math.floor(g.qi * 0.1);
            g.qi = Math.max(0, g.qi - loss);
            return `Зверь сбил вас в воду. Братья из Ордена вытащили вас на берег за ремень. −${loss} ци.`;
        }
    },

    // == Секта Лунного Озера (moon_lake) ==
    {
        id: "moon_alchemy_lesson",
        text: "У Лунного Озера мастер разложила на белой ткани четыре пилюли. «Примесь видна только при лунном свете. Найдёте?»",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "moon_lake" && g.realmIndex >= 3,
        effect: (g) => {
            g.pills += 3;
            g.spirit += 1;
            return "У одной пилюли тень раздваивается. Мастер отложила её в сторону, остальные ссыпала вам в ладонь. +3 пилюли, +1 дух.";
        }
    },
    {
        id: "moon_lake_ritual",
        text: "По знаку мастера ученики Лунного Озера сели у кромки воды. С каждым вдохом лунная дорожка подбиралась ближе.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "moon_lake" && g.realmIndex >= 4,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.18);
            g.spirit += 1;
            return withQiGain("+1 дух", qiGain, " от лунной энергии озера");
        }
    },
    {
        id: "moon_herb_exchange",
        text: "Лекарка Лунного Озера оставила вам свёрток с пилюлями. У шнурка один конец заметно короче другого.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "moon_lake",
        effect: (g) => {
            g.pills += 2;
            return "Стоит потянуть за короткий конец, и свёрток раскрывается в одной руке. +2 пилюли из редких трав.";
        }
    },

    // == Культ Бездны (abyss_cult) ==
    {
        id: "abyss_dark_meditation",
        text: "Во время Тёмной Медитации Бездна шепчет вам в такт дыханию. Вы задерживаете вдох, чтобы расслышать последнее слово.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "abyss_cult" && g.realmIndex >= 5,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.2);
            g.strength += 1;
            return `«Бери». Шёпот стих. ${withQiGain("+1 сила", qiGain)}.`;
        }
    },
    {
        id: "abyss_forbidden_tome",
        text: "В тайной библиотеке Культа лежит запретный том. На первой странице рукою переписчика выведено «Принимаю». Ниже пустая строка.",
        type: "danger",
        condition: (g) => g.sect && g.sect.id === "abyss_cult" && g.realmIndex >= 6 && !g.flags.abyss_tome,
        effect: (g) => {
            if (g.spirit >= 15 + g.realmIndex * 3) {
                g.flags.abyss_tome = true;
                g.spirit += 2;
                g.strength += 1;
                return "Вы зажали пальцами два знака, через которые книга пьёт ци читателя, и дочитали до конца. Строка для подписи осталась пустой. +2 дух, +1 сила.";
            }
            const loss = Math.floor(g.qi * 0.25);
            g.qi = Math.max(0, g.qi - loss);
            return `За пальцем по листу потянулся чёрный след. Вы узнали в нём свою ци и захлопнули книгу. −${loss} ци.`;
        }
    },
    {
        id: "abyss_sacrifice_offering",
        text: "У алтаря старший адепт по очереди спрашивает каждого, сколько ци он готов отдать. Один молча сжимает кулак.",
        type: "event",
        condition: (g) => g.sect && g.sect.id === "abyss_cult",
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.08);
            return `Старший обошёл его и замкнул круг. По вашим меридианам разлилось тепло. ${formatQiGain(qiGain)}.`;
        }
    },

    // == Скрытая Секта (hidden_hermit) ==
    {
        id: "hermit_dao_discussion",
        text: "Мастер Скрытой Секты пригласил вас к чаю. «Не стану задерживать. Посидите, пока чай не остынет».",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "hidden_hermit" && g.realmIndex >= 7,
        effect: (g) => {
            g.spirit += 2;
            g.luck += 1;
            return "Стоило вам осушить чашку до половины, как мастер подлил кипятку. +2 дух, +1 удача.";
        }
    },
    {
        id: "hermit_secret_cave",
        text: "В пещере за раздвоенной сосной совсем тихо. Вы сели у входа и закрыли глаза.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "hidden_hermit" && g.realmIndex >= 8,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.22);
            return `После медитации вы долго стряхивали с рукава брызги водопада, которого так и не услышали. ${formatQiGain(qiGain)}.`;
        }
    },
    {
        id: "hermit_wind_walk",
        text: "Ветер тронул листву. Старший брат из Скрытой Секты шагнул одновременно с порывом. Вы попробовали следом.",
        type: "reward",
        condition: (g) => g.sect && g.sect.id === "hidden_hermit" && g.sect.rank >= 1,
        effect: (g) => {
            g.spirit += 1;
            g.luck += 1;
            return "На ветке у плеча всё так же спал воробей. +1 дух, +1 удача.";
        }
    },

    // === МЕЖСЕКТОВЫЕ СОБЫТИЯ ===

    {
        id: "jade_vs_crimson",
        text: "У брода спорят двое учеников. Алый плащ на одном берегу, нефритовый на другом. Река сменила русло. Где теперь граница?",
        type: "event",
        condition: (g) => g.sect && (g.sect.id === "jade_purity" || g.sect.id === "crimson_flame")
            && g.realmIndex >= 3 && g.realmIndex <= 6
            && (g.flags.jade_crimson_cd == null || g.years - g.flags.jade_crimson_cd >= 80),
        effect: (g) => {
            g.flags.jade_crimson_cd = g.years;
            if (g.sect.id === "jade_purity") {
                g.spirit += 1;
                return "Вы нашли на камне старую отметку воды. Дозор Ордена отошёл за прежнюю черту. +1 дух.";
            } else {
                g.strength += 1;
                return "Вы подняли межевой камень со дна и поставили его у нового русла. Нефритовый ученик уступил дорогу. +1 сила.";
            }
        }
    },
    {
        id: "moon_lake_supplies",
        text: "Из деревни навстречу каравану Лунного Озера выбежали дети. У каждого в руке дощечка с именем больного.",
        type: "event",
        condition: (g) => g.sect && g.realmIndex >= 4 && g.realmIndex <= 7
            && (!g.flags.moon_supply_cd || g.years - g.flags.moon_supply_cd >= 100),
        effect: (g) => {
            g.flags.moon_supply_cd = g.years;
            if (g.sect.id === "moon_lake") {
                g.sect.contribution += 10;
                g.pills += 3;
                return "Вы вели обоз. Последнюю дощечку забрали уже у перевала. За лекарством пришли из соседней долины. +10 вклада, +3 пилюли.";
            }
            g.pills += 1;
            return "Алхимик отсчитал пилюли по числу дощечек. Оставшуюся протянул вам. «В дорогу». +1 пилюля.";
        }
    },
    {
        id: "abyss_suspicion",
        text: "Торговец духовными камнями взглянул на вашу мантию, побледнел и захлопнул ставни. «С Бездной дел не имею!»",
        type: "event",
        condition: (g) => g.sect && g.sect.id === "abyss_cult"
            && g.realmIndex >= 5 && g.realmIndex <= 8
            && (!g.flags.abyss_suspicion_cd || g.years - g.flags.abyss_suspicion_cd >= 120),
        effect: (g) => {
            g.flags.abyss_suspicion_cd = g.years;
            g.luck += 1;
            return "Через щель в ставнях высунулась ладонь. «А если без расписки?» +1 удача.";
        }
    },
    {
        id: "hermit_whispers",
        text: "В чайной за соседним столом шепчутся. «Говорят, этот путник из Скрытой Секты». «Тише! Они и сквозь ветер слышат».",
        type: "event",
        condition: (g) => g.sect && g.sect.id === "hidden_hermit"
            && g.realmIndex >= 7
            && (!g.flags.hermit_whisper_cd || g.years - g.flags.hermit_whisper_cd >= 150),
        effect: (g) => {
            g.flags.hermit_whisper_cd = g.years;
            g.spirit += 1;
            return "Сосед оглянулся. На вашем месте уже остывала пустая чашка. +1 дух.";
        }
    },
    {
        id: "sect_territory_patrol",
        text: "Пришла ваша очередь обходить границу. В караульной книге между записями дежурных кто-то рисует птиц.",
        type: "event",
        condition: (g) => g.sect && g.realmIndex >= 3 && g.realmIndex <= 7
            && (!g.flags.patrol_cd || g.years - g.flags.patrol_cd >= 60),
        effect: (g) => {
            g.flags.patrol_cd = g.years;
            const sectLoc = { jade_purity: "Леса Духовных Трав", crimson_flame: "Пещеры Древнего Зверя",
                              moon_lake: "Руин Забытой Секты", abyss_cult: "Бездны Демонов",
                              hidden_hermit: "Вершины Ветров" };
            const loc = sectLoc[g.sect.id] || "священных земель";
            g.stones += 5;
            const qiGain = grantEventQi(g, 0.05);
            return `Дозор у ${loc} прошёл спокойно. На полях прибавился журавль. ${withQiGain("+5 камней", qiGain)}.`;
        }
    },

    // === ЭПОХА-ЗАВИСИМЫЕ СОБЫТИЯ ===

    {
        id: "sect_era_conflict",
        text: "Эпоха Конфликта. На карте у старейшин пограничный брод перечёркнут красной тушью. К вечеру там ждут нападения.",
        type: "event",
        condition: (g) => g.sect && g.getCurrentEra && g.getCurrentEra().id === "conflict"
            && g.realmIndex >= 3
            && (!g.flags.era_conflict_cd || g.years - g.flags.era_conflict_cd >= 200),
        effect: (g) => {
            g.flags.era_conflict_cd = g.years;
            g.strength += 1;
            g.sect.contribution += 5;
            return "Вы успели укрепить берег. Ночью по ту сторону реки зажглись костры. +1 сила, +5 вклада.";
        }
    },
    {
        id: "sect_era_invasion",
        text: "Демоническое Нашествие. На переправе висят знамёна всех пяти сект. Нефритовые ученики держат щит, пока Орден выводит раненых.",
        type: "event",
        condition: (g) => g.sect && g.getCurrentEra && g.getCurrentEra().id === "invasion"
            && g.realmIndex >= 3
            && (!g.flags.era_invasion_cd || g.years - g.flags.era_invasion_cd >= 200),
        effect: (g) => {
            g.flags.era_invasion_cd = g.years;
            g.spirit += 1;
            g.strength += 1;
            return "У брода дозорный в мантии Культа сменил лекарку с Лунного Озера. Кто принёс ей чай, никто не заметил. +1 дух, +1 сила.";
        }
    },
    {
        id: "sect_era_golden",
        text: "Золотая Эра. У пограничного брода яблоку негде упасть. На месте дозорной вышки теперь шумит рынок.",
        type: "reward",
        condition: (g) => g.sect && g.getCurrentEra && g.getCurrentEra().id === "golden"
            && g.realmIndex >= 2
            && (!g.flags.era_golden_cd || g.years - g.flags.era_golden_cd >= 200),
        effect: (g) => {
            g.flags.era_golden_cd = g.years;
            g.stones += 20;
            g.pills += 3;
            return "Казначей с трудом протиснулся сквозь толпу. «Заберите свою долю. У меня ось на телеге трещит». +20 камней, +3 пилюли.";
        }
    },
);
