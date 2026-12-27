// ============================================================
// EVENTS/EARLY.JS — Ранние события (реалм 0-7)
// Награды, нейтральные, опасности, находки техник
// ============================================================

EVENTS.push(
    // --- Награды ---
    {
        id: "herbalist_gift",
        text: "На рынке вам протянули крошечный свёрток из лавки лекарственных трав. Сквозь бумагу пахло мятой.",
        type: "reward",
        condition: (g) => g.realmIndex <= 3,
        effect: (g) => {
            g.pills += 1;
            if (!g.flags.apothecary_knot && g.flags.mortal_funeral_year == null) {
                g.flags.apothecary_knot = true;
                return "«Потяни за короткий конец. Так и одной рукой развяжешь». Старый торговец показал, как это делается, и наотрез отказался от платы. +1 пилюля";
            }
            return "Подарок от лавки. +1 пилюля";
        }
    },
    {
        id: "caravan_guard",
        text: "Возницы столпились у дорожного столба. Впереди Перевал Костей. Вы взялись провести караван.",
        type: "reward",
        condition: (g) => g.realmIndex <= 4 && !g.flags.caravan_ally,
        effect: (g) => {
            const name = _rname();
            const threshold = 3 + g.realmIndex * 3;
            if (_eventCheck(g.getCombatPower(), threshold)) {
                const amount = 5 + Math.floor(Math.random() * 6);
                g.stones += amount;
                g.flags.wonCombat = true;
                g.flags.caravan_ally = true;
                g.flags.caravan_ally_year = g.years;
                g.flags.caravan_ally_name = name;
                return `Вы отбили нападение. Торговец ${name} дважды пересчитал повозки. «Все до одной. Я вас запомню». ${formatCountedReward(amount, "stones")}`;
            }
            const amount = 2 + Math.floor(Math.random() * 3);
            g.stones += amount;
            return `Разбойники унесли часть тюков. Торговец ${name} вздохнул, но за спасённый груз заплатил сполна. ${formatCountedReward(amount, "stones")}`;
        }
    },
    {
        id: "caravan_ally_return",
        text: "«Помните Перевал Костей?» На рукаве приказчика золотом вышиты повозки. Он протягивает вам пожелтевшее письмо. «У нас его из рук в руки передают. Велено искать вас на рынке».",
        type: "reward",
        condition: (g) => g.flags.caravan_ally && !g.flags.caravan_ally_returned && g.years - (g.flags.caravan_ally_year || 0) >= 30,
        effect: (g) => {
            g.flags.caravan_ally_returned = true;
            const name = g.flags.caravan_ally_name || "торговец";
            if (Math.random() < 0.5) {
                g.pills += 3;
                const stones = 5 + Math.floor(Math.random() * 6);
                g.stones += stones;
                return `«С того рейса всё и началось. Ваша доля ждёт в лавке». Подпись вам знакома — ${name}. К письму пришит мешочек с тремя пилюлями. +3 пилюли, ${formatCountedReward(stones, "stones")}`;
            }
            const stones = 15 + Math.floor(Math.random() * 11);
            const dust = 5 + Math.floor(Math.random() * 6);
            g.stones += stones;
            g.artifactDust += dust;
            return `Под письмом расписался ${name}. На обороте нарисована карта. К вечеру вы с приказчиком уже делите содержимое тайника. ${formatCountedReward(stones, "stones")}, +${dust} пыли`;
        }
    },
    {
        id: "stone_vein",
        text: "Ручей подмыл берег и обнажил жилу духовных камней.",
        type: "reward",
        condition: (g) => g.realmIndex <= 6,
        effect: (g) => {
            const amount = 5 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 2 * Math.random());
            g.stones += amount;
            return formatCountedReward(amount, "stones");
        }
    },
    {
        id: "elder_advice",
        text: "На подъёме вы сняли мешки с плеч сгорбленного старика. «Полегче, — сказал он. — Прежде чем поднимать, выдохни».",
        type: "reward",
        condition: (g) => g.realmIndex <= 4 && !g.flags.elder_kindness,
        effect: (g) => {
            g.spirit += 1;
            g.flags.elder_kindness = true;
            g.flags.elder_kindness_year = g.years;
            g.flags.elder_kindness_name = _rname();
            return "На следующем привале вы попробовали. Ци сама стекла к ступням, и груз будто стал вполовину легче. +1 дух";
        }
    },
    {
        id: "elder_patriarch_reveal",
        text: "Когда патриарх вышел к воротам секты, все склонились до земли. Вы успели разглядеть его лицо. Старик с мешками.",
        type: "reward",
        condition: (g) => g.flags.elder_kindness && !g.flags.elder_patriarch_done && g.years - (g.flags.elder_kindness_year || 0) >= 40,
        effect: (g) => {
            g.flags.elder_patriarch_done = true;
            const elderName = g.flags.elder_kindness_name || "Патриарх";
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 6 + g.realmIndex * 5)) {
                const essence = 8 + g.realmIndex * 3;
                g.daoEssence += essence;
                g.spirit += 1;
                // Озарение: +10% xp ко всем техникам
                for (const techId of g.techniques) {
                    const needed = g.techXpNeeded(techId);
                    g.techXP[techId] = (g.techXP[techId] || 0) + needed * 0.10;
                }
                return `${elderName} усмехнулся. «А теперь попробуй так же с моей ци». Под её тяжестью у вас подогнулись колени. Вы выдохнули и выпрямились. +1 дух, +${essence} эссенции${g.techniques.length ? ", +10% опыта каждой изученной технике" : ""}`;
            }
            g.spirit += 1;
            return `${elderName} кивнул вам издалека. Заметив ваш поклон, он на миг ссутулился, словно опять нёс мешки. +1 дух`;
        }
    },
    {
        id: "pill_shop",
        text: "На ночном рынке между двумя глухими стенами уместилась лавочка. «За пять камней, милок, — позвала старуха. — Пилюли собственной работы».",
        type: "reward",
        condition: (g) => g.stones >= 5 && g.realmIndex <= 5 && !g.flags.met_granny,
        effect: (g) => {
            g.stones -= 5;
            const name = "Бабушка " + _EVENT_SURNAMES[Math.floor(Math.random() * _EVENT_SURNAMES.length)];
            g.flags.met_granny = true;
            g.flags.met_granny_year = g.years;
            g.flags.met_granny_name = name;
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 5)) {
                g.pills += 3;
                const qiGain = grantEventQi(g, 0.05);
                return `${name} подмигнула. «Натощак, на рассвете». Едва вы открыли склянку, ци забурлила в жилах. −5 камней, +3 пилюли. ${formatQiGain(qiGain)}`;
            }
            g.pills += 1;
            return `От склянки пахнет мелом. «Не нравится — не ешь!» — отрезала старуха. −5 камней, +1 пилюля.`;
        }
    },
    {
        id: "granny_return",
        text: "Знакомая лавочка по-прежнему теснится между двумя стенами. Старуха за прилавком нисколько не постарела. «А, милок! Покажи, чем лечишься».",
        type: "reward",
        condition: (g) => g.flags.met_granny && !g.flags.granny_special && g.years - (g.flags.met_granny_year || 0) >= 40,
        effect: (g) => {
            g.flags.granny_special = true;
            const name = g.flags.met_granny_name || "Старуха";
            if (g.pills >= 10) {
                // Если много обычных — дать очищенную
                g.refinedPills = (g.refinedPills || 0) + 1;
                return `${name} пригляделась к вашим запасам. «Дай сюда пустую склянку. Эту храни отдельно». +1 очищенная пилюля. К утру между стенами осталась одна паутина.`;
            }
            g.pills += 3;
            return `${name} сунула вам в ладонь три пилюли. «За эти уже уплачено». +3 пилюли. Поутру вы нашли в переулке только две глухие стены.`;
        }
    },
    {
        id: "lake_meditation",
        text: "Вы сели на берегу горного озера. Рябь всё реже касалась ваших ступней, дыхание становилось глубже.",
        type: "reward",
        condition: (g) => g.realmIndex <= 6,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.12);
            return `Когда вы открыли глаза, вода была гладкой, как зеркало. Прошло три дня. ${formatQiGain(qiGain)}`;
        }
    },
    {
        id: "monk_technique",
        text: "«Куда так спешишь? Гора ещё постоит», — окликнул вас босой монах. Только тут вы заметили, что на подъёме задерживаете дыхание.",
        type: "reward",
        condition: (g) => g.realmIndex <= 5,
        effect: (g) => {
            g.spirit += 1;
            const qiGain = grantEventQi(g, 0.05);
            return withQiGain("+1 дух", qiGain);
        }
    },
    {
        id: "hermit_master",
        text: "У дороги вы перевязали раненому путнику руку. Пока убирали бинты, он воткнул в землю посох, легко вспрыгнул на него и замер на одной ноге.",
        type: "reward",
        condition: (g) => g.realmIndex <= 6 && !g.flags.helped_hermit,
        effect: (g) => {
            g.strength += 1; g.spirit += 1;
            g.flags.helped_hermit = true;
            g.flags.helped_hermit_year = g.years;
            return "«Поучить тебя?» До заката мастер показывал, как держать равновесие. +1 сила, +1 дух";
        }
    },
    {
        id: "hermit_master_return",
        text: "У тропы торчит посох. На нём, скрестив ноги, сидит ваш давний знакомый. Он помахал вам сверху. «Рука зажила, а долг остался».",
        type: "reward",
        condition: (g) => g.flags.helped_hermit && !g.flags.hermit_returned && g.years - (g.flags.helped_hermit_year || 0) >= 50,
        effect: (g) => {
            g.flags.hermit_returned = true;
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 8 + g.realmIndex * 6)) {
                // Spirit-чек: техника
                const unlearned = g.getRewardTechniquePool(["common", "uncommon", "rare"]);
                if (unlearned.length > 0) {
                    const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                    g.learnTechnique(tech.id);
                    return `Мастер показал вам технику «${tech.name}». До заката вы успели её освоить.`;
                }
                g.spirit += 2;
                return "Три дня вы спорили, можно ли спать сидя на посохе. На четвёртое утро вас разбудил храп сверху. +2 дух";
            }
            // Провал spirit-чека: артефакт
            const art = g.generateArtifact(g.realmIndex >= 4 ? "uncommon" : "common");
            if (art && g.addArtifact(art)) {
                return `Мастер спрыгнул на тропу и достал из дорожной сумки подарок. «Примерь». Получен артефакт «${art.name}».`;
            }
            g.stones += 20;
            return "«За повязку». Мастер оставил вам мешочек с камнями. Судя по весу, он счёл её шёлковой. +20 камней";
        }
    },
    {
        id: "lightning_minerals",
        text: "Молния расколола скалу. В свежем разломе блестят духовные камни.",
        type: "reward",
        condition: (g) => g.realmIndex >= 3,
        effect: (g) => {
            const amount = 15 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 3);
            g.stones += amount;
            return formatCountedReward(amount, "stones");
        }
    },
    {
        id: "spirit_cave",
        text: "Вы прошли по следу чистой ци до пещеры. Подле остывшей печи уцелел флакон с тремя пилюлями.",
        type: "reward",
        condition: (g) => g.realmIndex >= 5,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.2);
            g.pills += 3;
            return withQiGain("+3 пилюли", qiGain);
        }
    },

    // --- Награды (дополнительные) ---
    {
        id: "wandering_dao_singer",
        text: "Слепой флейтист на берегу протянул одну ноту, пока лодка шла через всю реку. На том же выдохе вы успели провести ци по всем меридианам.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.07);
            g.spirit += 1;
            return withQiGain("+1 дух", qiGain);
        }
    },
    {
        id: "fallen_star_fragment",
        text: "После падения звезды в поле осталась дымящаяся борозда. В осколке на её дне ещё горел свет.",
        type: "reward",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7,
        effect: (g) => {
            const stones = 8 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 2);
            g.stones += stones;
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 6 + g.realmIndex * 4) && !g.flags.star_prophecy) {
                // Определить следующую эпоху
                const currentEra = g.getCurrentEra();
                const nextEra = ERAS.find(e => e.startYear > g.years);
                if (nextEra) {
                    g.flags.star_prophecy = true;
                    g.flags.star_prophecy_era = nextEra.id;
                    g.spirit += 1;
                    return `Среди искр сложились иероглифы. Вы прочли название грядущей эпохи — «${nextEra.name}». +1 дух, ${formatCountedReward(stones, "stones")}`;
                }
            }
            return `Вы раскололи остывшую глыбу. ${formatCountedReward(stones, "stones")}`;
        }
    },
    {
        id: "star_prophecy_fulfilled",
        text: "Писец вывел на первой странице летописи название новой эпохи. Точно такие знаки вы видели в осколке упавшей звезды.",
        type: "reward",
        condition: (g) => {
            if (!g.flags.star_prophecy || g.flags.star_prophecy_claimed) return false;
            const currentEra = g.getCurrentEra();
            return currentEra && currentEra.id === g.flags.star_prophecy_era;
        },
        effect: (g) => {
            g.flags.star_prophecy_claimed = true;
            g.luck += 2;
            g.spirit += 1;
            const stones = 15 + Math.floor(g.luck * 3);
            g.stones += stones;
            const essence = 10 + g.realmIndex * 3;
            g.daoEssence += essence;
            return `Пока соседи привыкают к переменам, у вас уже полны кладовые. +2 удача, +1 дух, ${formatCountedReward(stones, "stones")}, +${essence} эссенции`;
        }
    },
    {
        id: "spirit_spring",
        text: "В роднике под корнями старого дуба перекатывается жемчужина. Вы зачерпнули воды. В чашке блеснула белая пилюля, пахнущая травами.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 6,
        effect: (g) => {
            g.pills += 1;
            const qiGain = grantEventQi(g, 0.05);
            return withQiGain("+1 пилюля", qiGain);
        }
    },
    {
        id: "old_cultivator_grave",
        text: "У старой могилы лежал мешочек духовных камней. Под завязку просунута полоска бумаги.",
        type: "reward",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7,
        effect: (g) => {
            const stones = 6 + g.realmIndex * 2;
            g.stones += stones;
            g.spirit += 1;
            const name = _rname();
            return `«Я, ${name}, не дошёл. Дойди ты». ${formatCountedReward(stones, "stones")}, +1 дух`;
        }
    },
    {
        id: "qi_rain",
        text: "Хлынул Духовный Дождь. Дорожная пыль прибита, рукава промокли насквозь. С каждой каплей в тело входит ци.",
        type: "reward",
        condition: (g) => g.realmIndex >= 3 && g.realmIndex <= 8,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.1);
            return formatQiGain(qiGain, " от Духовного Дождя");
        }
    },

    // --- Нейтральные ---
    {
        id: "cultivator_tea",
        text: "У дорожного костра заваривали чай. Седой мечник подвинулся и положил в вашу чашку ровно три листка.",
        type: "event",
        condition: (g) => g.realmIndex <= 6 && !g.flags.campfire_friend,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 4 + g.realmIndex * 3)) {
                g.spirit += 1;
                const qiGain = grantEventQi(g, 0.08);
                g.flags.campfire_friend = true;
                g.flags.campfire_friend_year = g.years;
                const cfName = _rname();
                g.flags.campfire_friend_name = cfName;
                return `«Последи за дыханием, пока не утонет последний листок», — предложил ${cfName}. Когда вы взялись за чашку, чай остыл. ${withQiGain("+1 дух", qiGain)}`;
            }
            const qiGain = grantEventQi(g, 0.03);
            return `Чай оказался крепким, истории — длинными. ${formatQiGain(qiGain)}`;
        }
    },
    {
        id: "campfire_sparring",
        text: "Седой мечник, с которым вы когда-то пили чай у костра, подбросил в воздух три листка. «Успеешь коснуться меня, пока они не упали?»",
        type: "danger",
        condition: (g) => g.flags.campfire_friend && !g.flags.campfire_sparred && g.years - (g.flags.campfire_friend_year || 0) >= 60,
        effect: (g) => {
            g.flags.campfire_sparred = true;
            const sparName = g.flags.campfire_friend_name || "мечник";
            const threshold = 8 + g.realmIndex * 6;
            if (_eventCheck(g.getCombatPower(), threshold)) {
                g.strength += 2;
                return `Листки ещё кружились в воздухе, а ${sparName} уже смеялся, потирая плечо. +2 сила`;
            }
            g.strength += 1;
            return `Вы почти достали его. Но ${sparName} раскрыл ладонь. Все три листка лежали на ней. +1 сила`;
        }
    },
    {
        id: "tournament",
        text: "На Турнире Сотни Кулаков освободилось место. «Кто ещё?» Зрители расступились, и вы оказались у самого края помоста.",
        type: "event",
        condition: (g) => g.realmIndex <= 5,
        effect: (g) => {
            const threshold = 5 + g.realmIndex * 5;
            if (_eventCheck(g.getCombatPower(), threshold)) {
                g.strength += 2;
                g.luck += 1;
                const stones = 8 + Math.floor(Math.random() * 8);
                g.stones += stones;
                g.flags.wonCombat = true;
                return `Последний соперник заступил за черту. Распорядитель поднял вашу руку, трибуны взревели. +2 сила, +1 удача, ${formatCountedReward(stones, "stones")}`;
            }
            if (_eventCheck(g.getCombatPower(), threshold * 0.6)) {
                g.strength += 1;
                return "В полуфинале вы на миг потеряли опору. Этого сопернику хватило. +1 сила";
            }
            g.spirit += 1;
            return "У помоста хорошо видно, как бойцы переносят вес перед ударом. Вы остались до конца. +1 дух";
        }
    },
    {
        id: "ruins_rumor",
        text: "Старик у колодца клянётся, что в развалинах за перевалом по ночам горят огни. «Сокровища там, помяни моё слово!»",
        type: "event",
        condition: (g) => g.realmIndex <= 5,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.03);
            return `«Вон там». Вы проследили за его рукой. Над перевалом и вправду что-то вспыхнуло. ${formatQiGain(qiGain)}`;
        }
    },
    {
        id: "torn_scroll",
        text: "На дне пересохшего колодца вы нашли половину шёлкового свитка. Каждая строка на нём обрывается на полуслове.",
        type: "event",
        condition: (g) => g.realmIndex <= 6 && !g.flags.scroll_fragment_1,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.08);
            g.flags.scroll_fragment_1 = true;
            g.flags.scroll_fragment_1_year = g.years;
            return `Вы разучили начало и спрятали шёлк за пазуху. ${formatQiGain(qiGain)}`;
        }
    },
    {
        id: "torn_scroll_2",
        text: "Из вороха тряпья в лавке старьёвщика выглянул знакомый шёлк. Края совпали с обрывком из колодца.",
        type: "event",
        condition: (g) => g.flags.scroll_fragment_1 && !g.flags.scroll_fragment_2 && g.years - (g.flags.scroll_fragment_1_year || 0) >= 50,
        effect: (g) => {
            g.flags.scroll_fragment_2 = true;
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 5 + g.realmIndex * 5)) {
                const unlearned = g.getRewardTechniquePool(["common", "uncommon"]);
                if (unlearned.length > 0) {
                    const tech = unlearned[Math.floor(Math.random() * unlearned.length)];
                    g.learnTechnique(tech.id);
                    return `Теперь вы смогли прочесть заглавие и повторить приём целиком. Изучена техника «${tech.name}».`;
                }
                g.spirit += 2;
                return "Знакомая техника. Только теперь вы поняли, где автор советовал сделать паузу. +2 дух";
            }
            g.spirit += 1;
            const essence = 5 + g.realmIndex * 2;
            g.daoEssence += essence;
            return `Даже на целом свитке часть знаков не разобрать. Вы сняли с шёлка остатки эссенции. +1 дух, +${essence} эссенции`;
        }
    },
    {
        id: "golden_sky",
        text: "На рассвете небо стало золотым. В деревне не пропел ни один петух. Старики шепчутся о знамении.",
        type: "event",
        condition: (g) => g.realmIndex <= 5,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 4 + g.realmIndex * 3)) {
                g.luck += 1;
                g.spirit += 1;
                const qiGain = grantEventQi(g, 0.08);
                return `Пока длилось сияние, вы успели провести ци по полному кругу. Под закрытыми веками всё ещё светло. +1 удача, ${withQiGain("+1 дух", qiGain)}`;
            }
            g.luck += 1;
            return "Петухи всё же запели. +1 удача";
        }
    },
    // У лавки всегда одно место среди доступных сцен. После похорон жизнь на рынке продолжается.
    {
        id: "mortal_funeral",
        text: "На рынке провожали в последний путь старого торговца пилюлями. У закрытой лавки мальчик в белом перевязывал свёртки для тех, кто пришёл проститься. Две петли, один конец короче другого.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7 && g.flags.mortal_funeral_year == null,
        effect: (g) => {
            g.flags.mortal_funeral_year = g.years;
            g.spirit += 1;
            return g.flags.apothecary_knot
                ? "«Потяни за короткий конец», — сказали вы вместе с мальчиком. На миг вам послышался голос старика. +1 дух"
                : "«Дедушка так вязал. Чтобы и раненый мог развязать одной рукой». Вы присели рядом и помогли мальчику закончить. +1 дух";
        }
    },
    {
        id: "apothecary_return",
        text: "С рыночной площади доносится стук аптекарского пестика. Вы сворачиваете к знакомой лавке пилюль.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7 && g.flags.mortal_funeral_year != null,
        effect: (g) => {
            g.spirit += 1;
            if (!g.flags.apothecary_returned && g.years - g.flags.mortal_funeral_year >= 10) {
                g.flags.apothecary_returned = true;
                return g.years - g.flags.mortal_funeral_year <= 50
                    ? "Две петли, один конец короче другого. «Дедушка велел учить этому каждого, кто войдёт в лавку». Внук поднял глаза и улыбнулся. «А вы уже умеете». +1 дух"
                    : "«Так у нас в семье вяжут, сколько себя помню». Лица за прилавком вы не узнали. Зато руки сами повторили знакомый узел. +1 дух";
            }
            const scenes = [
                "У дверей сушат травы. Вы успели занести последнюю связку под навес как раз перед дождём. +1 дух",
                "На прилавке дремлет кот. За всё утро ни один покупатель не решился вытащить из-под него книгу долгов. +1 дух",
                "Подмастерье учится держать весы. Вы дышите с ним в такт, пока дрожь в его руках не утихает. +1 дух",
                "Сегодня за пилюлями пришли до рассвета. Кто-то принёс скамью, кто-то поставил чайник. Вы ушли, когда очередь разошлась. +1 дух",
            ];
            const visit = g.flags.apothecary_visits || 0;
            g.flags.apothecary_visits = (visit + 1) % scenes.length;
            return scenes[visit];
        }
    },
    {
        id: "children_playing",
        text: "Дети у дороги играют в культиваторов. Двое повалились в пыль, а девочка стоит в безупречной стойке «Корня Каменного Дуба».",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 4,
        effect: (g) => {
            g.luck += 1;
            const threshold = 3 + g.realmIndex * 3;
            if (_eventCheck(g.strength, threshold)) {
                g.strength += 1;
                const stones = 3 + Math.floor(Math.random() * 3);
                g.stones += stones;
                return `Вы повторили стойку. Дети навалились втроём, а сдвинуть вас так и не смогли. Один из зевак выиграл на этом пари и поделился с вами. +1 сила, +1 удача, ${formatCountedReward(stones, "stones")}`;
            }
            // XP бонус к случайной технике
            if (g.techniques.length > 0) {
                const tid = g.techniques[Math.floor(Math.random() * g.techniques.length)];
                const needed = g.techXpNeeded(tid);
                g.techXP[tid] = (g.techXP[tid] || 0) + needed * 0.05;
                const tech = TECHNIQUES.find(t => t.id === tid);
                return `Вы повторили движение, на этот раз не думая, куда поставить ногу. Получилось сразу. +1 удача, +5% опыта технике${tech ? ` «${tech.name}»` : ""}`;
            }
            return "«Теперь вы водите», — объявила девочка. +1 удача";
        }
    },
    {
        id: "dao_debate",
        text: "Посреди площади спорят два мастера. «Дао — это порядок!» — кричит один. «Хаос!» — отвечает второй. Вокруг них уже целая толпа.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && g.realmIndex <= 8,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            if (_eventCheck(totalSpirit, 5 + g.realmIndex * 3)) {
                g.spirit += 1;
                const qiGain = grantEventQi(g, 0.06);
                return `Мимо протиснулся водонос. Толпа расступилась и тут же сомкнулась. Вёдра даже не качнулись. ${withQiGain("+1 дух", qiGain)}`;
            }
            const qiGain = grantEventQi(g, 0.03);
            return `К вечеру спорщики охрипли и перешли на жесты. Так стало немного понятнее. ${formatQiGain(qiGain)}`;
        }
    },
    {
        id: "strange_dream",
        text: "Вам снится, что вы стоите на вершине горы. Внизу до самого горизонта плывут облака.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 8,
        effect: (g) => {
            // Разные сны в зависимости от состояния
            if (g.qi >= g.qiNeeded() * 0.5) {
                const qiGain = grantEventQi(g, 0.08);
                if (!g.flags.prophetic_dream) {
                    g.flags.prophetic_dream = true;
                    return `Во сне вы совершили прорыв. Проснувшись, вы сумели повторить последний вдох. ${formatQiGain(qiGain)}. +5% к следующему прорыву`;
                }
                return `Облака под ногами расходятся в такт вашему дыханию. ${formatQiGain(qiGain)}`;
            }
            if (g.expedition) {
                g.luck += 1;
                return "С высоты хорошо виден весь ваш путь. Вы запомнили, на каком повороте осыпается тропа. +1 удача";
            }
            g.spirit += 1;
            return "Вы шагнули с обрыва. По ту сторону облаков уже светало. +1 дух";
        }
    },
    {
        id: "merchant_caravan_news",
        text: "У чайного дома остановился караван из восточных провинций. Пока закипала вода, торговцы успели разложить товар.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 6,
        weight: (g) => _zhouWeiWithMerchants(g) ? 3 : 1,
        effect: (g) => {
            // Если ранняя встреча уже прошла или герой вырос из неё, алхимик приезжает с купцами.
            if (_zhouWeiWithMerchants(g)) {
                addLog(_zhouWeiGreeting(g), "event");
            }
            // Если есть мировое событие — новости о нём
            if (g.worldEvent) {
                const stones = 3 + Math.floor(Math.random() * 5);
                g.stones += stones;
                g.luck += 1;
                return `Последняя весть с востока — «${g.worldEvent.name}». Соседи заплатили за пересказ. ${formatCountedReward(stones, "stones")}, +1 удача`;
            }
            // Иначе — торговый обмен
            if (g.pills >= 3 && g.stones < 50) {
                g.pills -= 2;
                const stones = 12 + Math.floor(Math.random() * 8);
                g.stones += stones;
                return `«У нас за такие пилюли в очередь встанут». −2 пилюли, ${formatCountedReward(stones, "stones")}`;
            }
            if (g.stones >= 20) {
                g.stones -= 15;
                g.pills += 2;
                return "Торговец достал из рукава флакон. «С западных плантаций. Понюхайте пробку». −15 камней, +2 пилюли.";
            }
            const qiGain = grantEventQi(g, 0.02);
            return `Под разговоры о дальних дорогах вы просидели в чайном доме до самых сумерек. ${formatQiGain(qiGain)}`;
        }
    },

    // --- Опасности ---
    {
        id: "wild_dog_attack",
        text: "Из переулка выскочил одичавший пёс-дух. Прохожие бросились врассыпную. На камнях тлеют следы лап.",
        type: "danger",
        condition: (g) => g.realmIndex <= 3 && !g.flags.wonCombat,
        effect: (g) => {
            const power = 1 + g.realmIndex;
            if (_eventCheck(g.getCombatPower(), power)) {
                g.stones += 2;
                g.strength += 1;
                g.flags.wonCombat = true;
                return "Удар пришёлся точно в ядро зверя. На мостовую со звоном упали два камня. Первая победа! +2 камня, +1 сила.";
            }
            const loss = Math.floor(g.qi * 0.05);
            g.qi = Math.max(0, g.qi - loss);
            return `Клыки сомкнулись на пустом рукаве. Вы успели захлопнуть за собой калитку. −${loss} ци.`;
        }
    },
    {
        id: "beast_attack",
        text: "Выше по тропе посыпались камни. Демонический зверь метит вам в горло.",
        type: "danger",
        condition: (g) => g.realmIndex <= 5,
        effect: (g) => {
            const power = 2 + g.realmIndex * 2;
            if (g.getCombatPower() >= power) {
                const reward = 2 + g.realmIndex * 2;
                g.stones += reward;
                g.flags.wonCombat = true;
                return `Зверь отступил, оставив в осыпи несколько духовных камней. ${formatCountedReward(reward, "stones")}`;
            } else {
                const loss = Math.floor(g.qi * 0.2);
                g.qi = Math.max(0, g.qi - loss);
                if (g.qi < g.qiNeeded() * 0.1) g.flags.survivedLowQi = true;
                return `Вам едва удалось уйти от погони. −${loss} ци`;
            }
        }
    },
    {
        id: "bandit_attack",
        text: "Бандиты-культиваторы перегородили тропу. Главарь постучал по вашему кошелю ножом с обломанным кончиком. «За проход».",
        type: "danger",
        condition: (g) => g.realmIndex <= 5 && !g.flags.paid_bandits,
        effect: (g) => {
            const power = 3 + g.realmIndex * 2;
            if (_eventCheck(g.getCombatPower(), power)) {
                g.strength += 1;
                const reward = 4 + g.realmIndex;
                g.stones += reward;
                g.flags.wonCombat = true;
                return `Увидев, как далеко отлетел главарь, остальные побросали добычу. ${formatCountedReward(reward, "stones")}, +1 сила`;
            } else if (g.stones > 3) {
                const lost = Math.min(g.stones, 3 + Math.floor(Math.random() * 5));
                g.stones -= lost;
                g.flags.paid_bandits = true;
                g.flags.bandit_toll = lost;
                g.flags.paid_bandits_year = g.years;
                return `Главарь пересчитал камни. «До следующей встречи». ${formatCountedReward(-lost, "stones")}`;
            } else {
                const loss = Math.floor(g.qi * 0.15);
                g.qi = Math.max(0, g.qi - loss);
                g.flags.paid_bandits = true;
                g.flags.bandit_toll = 0;
                g.flags.paid_bandits_year = g.years;
                return `Вас избили и бросили у дороги. «В следующий раз захвати камни», — посоветовал главарь.${loss ? ` −${loss} ци` : ""}`;
            }
        }
    },
    {
        id: "bandit_revenge",
        text: "На тропе блеснул нож с обломанным кончиком. «Помнишь нас?» За плечом главаря мелькнули знакомые лица.",
        type: "danger",
        condition: (g) => g.flags.paid_bandits && !g.flags.bandit_revenge_done && g.years - (g.flags.paid_bandits_year || 0) >= 30,
        effect: (g) => {
            g.flags.bandit_revenge_done = true;
            // Старые сохранения отмечали встречу, но не способ, которым она закончилась.
            const demand = g.flags.bandit_toll > 0 ? "«За проход теперь берём вдвое больше»."
                : g.flags.bandit_toll === 0 ? "«Ну что, на этот раз камни захватил?»" : "«Плати за проход».";
            const power = 5 + g.realmIndex * 3;
            if (_eventCheck(g.getCombatPower(), power)) {
                const reward = 10 + g.realmIndex * 3;
                g.stones += reward;
                g.luck += 1;
                g.flags.wonCombat = true;
                return `${demand} Вы сломали нож двумя пальцами. Бандиты бросили кошель и разбежались. ${formatCountedReward(reward, "stones")}, +1 удача`;
            }
            const lost = Math.min(g.stones, 5 + Math.floor(Math.random() * 8));
            if (lost > 0) {
                g.stones -= lost;
                return `${demand} Главарь выбил у вас из руки кошель. Вы успели подхватить только оборванный шнурок. ${formatCountedReward(-lost, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            return `${demand} Кошель оказался пуст. Удар рукоятью сбил вам дыхание, но вы успели скатиться с тропы в заросли.${loss ? ` −${loss} ци` : ""}`;
        }
    },
    {
        id: "formation_trap",
        text: "Под ногами вспыхнул круг рун. Вы задели чужую защитную формацию.",
        type: "danger",
        condition: (g) => g.realmIndex <= 7,
        effect: (g) => {
            if (_eventCheck(g.spirit + g.getArtifactBonus("spirit"), 5 + g.realmIndex * 3)) {
                const qiGain = grantEventQi(g, 0.03);
                return `Вы шагнули назад по собственным следам. На каждом шагу гасла одна руна. Теперь понятно, как замыкается круг. ${formatQiGain(qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.18);
            g.qi = Math.max(0, g.qi - loss);
            return `Пока вы выбирались из круга, руны вытянули часть вашей ци. −${loss} ци`;
        }
    },
    {
        id: "energy_storm",
        text: "Налетела буря духовной энергии. Вы успели ухватиться за сосну, прежде чем вихрь сорвал с неё всю хвою.",
        type: "danger",
        condition: (g) => g.realmIndex <= 7,
        effect: (g) => {
            if (_eventCheck(g.strength, 3 + g.realmIndex * 3)) {
                g.strength += 1;
                const qiGain = grantEventQi(g, 0.03);
                return `Вы удержались. Сквозь ладони в тело ещё долго стекала дикая ци. ${withQiGain("+1 сила", qiGain)}`;
            }
            const loss = Math.floor(g.qi * 0.1);
            g.qi = Math.max(0, g.qi - loss);
            return `Вас швырнуло в овраг. Пока выбирались, буря стихла. −${loss} ци`;
        }
    },
    {
        id: "battlefield_remains",
        text: "Две цепочки следов сходятся у расколотой скалы. Обратно не ведёт ни одна. Среди обломков блестят духовные камни.",
        type: "danger",
        condition: (g) => g.realmIndex >= 2,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const threshold = 5 + g.realmIndex * 4;
            if (_eventCheck(totalSpirit, threshold)) {
                const stones = 5 + g.realmIndex * 2;
                g.stones += stones;
                g.spirit += 1;
                return `Вы восстановили ход поединка и обошли места, где ещё кипит ци. ${formatCountedReward(stones, "stones")}, +1 дух`;
            }
            const loss = Math.floor(g.qi * 0.12);
            g.qi = Math.max(0, g.qi - loss);
            g.stones += 3;
            return `Вы успели подобрать три камня, прежде чем вас отбросило ударной волной. −${loss} ци, +3 камня`;
        }
    },
    {
        id: "heavenly_tribulation",
        text: "Гром грянул прямо над головой. Вы узнали первый удар Небесной Кары.",
        type: "danger",
        condition: (g) => g.realmIndex === 8,
        effect: (g) => {
            const totalPower = g.strength + g.spirit + g.luck;
            if (totalPower >= 50 + g.subLevel * 10) {
                g.strength += 2; g.spirit += 2;
                return "Вы устояли. Оплавленная земля под ногами ещё долго остывала. +2 сила, +2 дух";
            } else {
                const loss = Math.floor(g.qi * 0.4);
                g.qi = Math.max(0, g.qi - loss);
                return `Молния пробила вашу защиту. −${loss} ци`;
            }
        }
    },

    // --- Техники через события ---
    // iron_body и stone_meditation доступны из общего пула и на Ядре.
    // Ученик Бродячего Мастера начинает с iron_body II.
    // thunder_fist → ascend_beast_cave (тир 2)
    // stone_meditation → ascend_spirit_forest (тир 2)
    // wood_rejuvenation → ascend2_spirit_forest (тир 3)
    // sword_of_ten_thousand → ascend2_beast_cave (тир 3)

    // === СЛУХИ О ПРИКЛЮЧЕНИЯХ ===
    {
        id: "rumor_lost_caravan",
        text: "На рынке обсуждают пропавший караван с редкими пилюлями. Купец обещает щедрую награду за находку.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("lost_caravan") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("lost_caravan") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_abandoned_temple",
        text: "Путник заночевал в Нефритовых горах. «Свет в окнах видел, своими глазами. А утром гляжу — храм давно в развалинах».",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("abandoned_temple") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("abandoned_temple") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_root_eater",
        text: "Крестьяне принесли на рынок целый сноп увядших трав. За одну ночь кто-то объел все корни.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("root_eater") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("root_eater") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_hundred_schools",
        text: "На стене таверны золотыми чернилами выведено «Поединок Ста Школ». Внизу кто-то приписал углём «Вход свободный. Выход только для победителей».",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("hundred_schools") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("hundred_schools") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },

    // --- Алхимик Чжоу Вэй (сеет NPC для приключения lost_caravan) ---
    {
        id: "zhou_wei_caravan",
        text: "На повороте застучали друг о друга глиняные кувшины. На бортах трёх повозок выжжено клеймо алхимика Чжоу Вэя.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 3 && !g.flags.zhou_wei_seen,
        weight: (g) => _zhouWeiReturning(g) ? 3 : 1,
        effect: (g) => {
            g.flags.zhou_wei_seen = true;
            if (g.activeAdventures.some(a => a.id === "lost_caravan") || g.adventureRumors.some(r => r.id === "lost_caravan")) {
                return "На козлах сидят ученики алхимика. «Везём последние запасы со склада. О самом мастере с Пути Белого Змея так и нет вестей».";
            }
            if (_zhouWeiReturning(g)) return _zhouWeiGreeting(g);
            return "Впереди шагает худой человек в прожжённом у локтя халате. «Сам мастер, — шепнул возница. — Опять на три секты везёт». За повозками тянется запах целебных трав.";
        }
    },
);

function _zhouWeiReturning(g) {
    return !g.flags.zhou_wei_returned && g.completedAdventures.includes("lost_caravan");
}

function _zhouWeiWithMerchants(g) {
    return (g.flags.zhou_wei_seen || g.realmIndex > 3) && _zhouWeiReturning(g);
}

function _zhouWeiGreeting(g) {
    g.flags.zhou_wei_returned = true;
    switch (g.flags.fox_caravan_outcome) {
        case "true_name": return "Узнав вас, Чжоу Вэй наклонился к самому уху. «До сих пор гадаю, что вы тогда шепнули лису. Впрочем, не говорите. Вдруг он и сейчас подслушивает?»";
        case "gift": return "Чжоу Вэй помахал вам с дороги и потряс тугим кошельком. «На этот раз сам за проезд заплачу. Если лис цену не поднял».";
        case "fight": return "Чжоу Вэй узнал вас и подозвал молодого возницу. «Вот кто одним ударом развеял морок. А ты говоришь, я всё выдумал!»";
        case "escaped": return "Чжоу Вэй узнал вас и махнул рукой возницам. «Видите? Никто после той истории не бросил ремесла. А тех пилюль я уже вдвое больше сварил».";
        case "waited": return "Узнав вас, Чжоу Вэй показал на потемневшую плетёнку у себя под локтем. «Последняя корзина из-за водопада. Всё рука не поднимается выбросить».";
        default: return "Чжоу Вэй узнал вас и остановил повозки. «С тех пор как вы отыскали наш караван, я вожу груз малыми партиями. Чаю?»";
    }
}
