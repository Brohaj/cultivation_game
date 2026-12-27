// ============================================================
// EVENTS/CAMEOS.JS — Пасхалки из сянься-новелл + артефактные события
// ============================================================

// Сначала проходит общая проверка редкой встречи. Среди доступных вариантов шансы равны.
MANHUA_ENCOUNTERS.push(
    // --- Secretly Cultivate for a Thousand Years ---
    {
        id: "dark_lord_aura",
        text: "У края обрыва сидит человек. С такого расстояния вы едва различаете его силуэт, а тяжесть его ци уже пригнула вас к земле.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && !g.flags.met_dark_lord,
        effect: (g) => {
            g.flags.met_dark_lord = true;
            const qiGain = grantEventQi(g, 0.25);
            return `«Дед говорил, он так тысячу лет сидит», — шепнул пастух. ${formatQiGain(qiGain, " от воздействия его ауры")}`;
        }
    },
    {
        id: "dark_lord_rumor",
        text: "В таверне шёпотом спорят о Тёмном Запретном Владыке. Говорят, даже бессмертные боятся произнести его имя вслух.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && !g.flags.heard_dark_lord,
        effect: (g) => {
            g.flags.heard_dark_lord = true;
            g.luck += 1;
            return "За соседним столом кто-то чихнул. Все разом нырнули под лавки. +1 удача.";
        }
    },

    // --- I Shall Seal the Heavens (Мэн Хао) ---
    {
        id: "pill_merchant",
        text: "На рынке за вами увязался юноша с коробкой пилюль. «Свежие! Почти вчерашние!» С каждым вашим шагом он сбавлял цену.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 6 && g.stones >= 5 && !g.flags.met_pill_merchant,
        effect: (g) => {
            g.flags.met_pill_merchant = true;
            g.stones -= 5;
            g.pills += 3;
            g.luck += 1;
            return "На пяти камнях вы остановились. Юноша с облегчением прислонился к стене. Пилюли оказались на редкость хороши. −5 камней, +3 пилюли, +1 удача.";
        }
    },

    // --- A Will Eternal (Бай Сяочунь) ---
    {
        id: "alchemy_explosion",
        text: "Сначала с крыши соседней хижины слетела черепица. Потом сквозь крышу вылетела крышка алхимической печи. Из зелёного дыма донеслось отчаянное «Я не виноват! Она сама!»",
        type: "danger",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && !g.flags.saw_explosion,
        effect: (g) => {
            g.flags.saw_explosion = true;
            const loss = Math.floor(g.qi * 0.05);
            g.qi = Math.max(0, g.qi - loss);
            g.spirit += 1;
            return `Вы задержали дыхание. Увы, на один вдох позже, чем следовало. ${loss ? `−${loss} ци, ` : ""}+1 дух`;
        }
    },

    // --- Renegade Immortal (Ван Линь) ---
    {
        id: "cold_gaze",
        text: "Молчаливый культиватор в дорожной пыли на миг встретился с вами взглядом. Капля дождя на вашей щеке застыла льдинкой.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && !g.flags.met_cold_gaze,
        effect: (g) => {
            g.flags.met_cold_gaze = true;
            g.spirit += 1;
            g.strength += 1;
            return "Он уже скрылся за поворотом, когда вы наконец смогли разжать кулаки. +1 дух, +1 сила.";
        }
    },

    // --- Against the Gods (Юнь Чэ) ---
    {
        id: "miracle_survivor",
        text: "В чайной рассказывают о юноше, которого отравили, сбросили с обрыва и всем советом старейшин добивали у подножия.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 7 && !g.flags.heard_survivor,
        effect: (g) => {
            g.flags.heard_survivor = true;
            g.luck += 1;
            return "«Опять поминки?» — вздохнул хозяин. «В прошлый раз он первым пришёл». +1 удача.";
        }
    },

    // --- Coiling Dragon (Линли) ---
    {
        id: "sculptor_cultivator",
        text: "Старый скульптор высекает статую из скалы. С каждым ударом резца под ногами отзывается вся гора.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && !g.flags.met_sculptor,
        effect: (g) => {
            g.flags.met_sculptor = true;
            g.spirit += 1;
            const qiGain = grantEventQi(g, 0.1);
            return `Вы уловили ритм ударов и повели ци в том же темпе. ${withQiGain("+1 дух", qiGain)}`;
        }
    },

    // --- Battle Through the Heavens (Сяо Янь) ---
    {
        id: "broken_ring",
        text: "На стене постоялого двора нацарапано «Через три года я вернусь и смою этот позор». У стены валяется сломанное кольцо.",
        type: "event",
        condition: (g) => g.realmIndex >= 1 && g.realmIndex <= 5 && !g.flags.found_ring,
        effect: (g) => {
            g.flags.found_ring = true;
            g.strength += 1;
            return "Вы наклонились за ним. «Поздно, — пробормотал кто-то изнутри. — Он уже ушёл». +1 сила.";
        }
    },

    // --- Desolate Era (Цзи Нин) ---
    {
        id: "lake_swordsman",
        text: "Мечник в белом взмахнул клинком. Вода в озере разошлась от берега до берега и целый час стояла двумя отвесными стенами.",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && !g.flags.saw_swordsman,
        effect: (g) => {
            g.flags.saw_swordsman = true;
            g.strength += 1;
            g.spirit += 1;
            const loss = Math.floor(g.qi * 0.05);
            g.qi = Math.max(0, g.qi - loss);
            return `Вы попробовали повторить взмах. На воде дрогнула тонкая полоска. +1 сила, +1 дух, −${loss} ци от давления его меча.`;
        }
    },

    // --- Tales of Demons and Gods (Не Ли) ---
    {
        id: "junk_buyer",
        text: "На аукционе мальчишка лет тринадцати скупает битые артефакты. Скупщик старья уже не смеётся. Теперь он следит за тем, что мальчишка вертит в руках.",
        type: "event",
        condition: (g) => g.realmIndex >= 2 && g.realmIndex <= 6 && !g.flags.met_junk_buyer,
        effect: (g) => {
            g.flags.met_junk_buyer = true;
            g.luck += 1;
            g.stones += 10;
            return "Вы заглянули в ящик с ломом. На дне под рваной парчой нашлись духовные камни. +1 удача, +10 камней.";
        }
    },

    // --- Soul Land (Тан Сань) ---
    {
        id: "hidden_weapon_boy",
        text: "Юноша с травинкой во рту одолел противника на две ступени выше. Судьи наклонились над помостом. Никто не видел удара.",
        type: "event",
        condition: (g) => g.flags.joinedSect && g.realmIndex >= 2 && !g.flags.met_weapon_boy,
        effect: (g) => {
            g.flags.met_weapon_boy = true;
            g.strength += 1;
            g.spirit += 1;
            return "И только когда юноша поднял руку, вы заметили, как в рукав скользнула тончайшая нить. +1 сила, +1 дух.";
        }
    },

    // --- Stellar Transformations (Цинь Юй) ---
    {
        id: "star_gazer",
        text: "На ночном перевале вы встретили юношу, который дышал в такт мерцанию звёзд. «Я впитываю их свет», — сказал он.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && !g.flags.met_stargazer,
        effect: (g) => {
            g.flags.met_stargazer = true;
            g.spirit += 1;
            g.luck += 1;
            return "На миг вы увидели сквозь ткань его халата знакомое созвездие. +1 дух, +1 удача.";
        }
    },

    // --- Артефакты ---
    {
        id: "artifact_cave",
        text: "В горной пещере за кладкой из плоских камней нашёлся тайник. Крышка поддалась с первого раза.",
        type: "reward",
        condition: (g) => g.realmIndex >= 2,
        effect: (g) => {
            const art = g.generateArtifact();
            if (g.addArtifact(art)) {
                return `Пыль скрывала артефакт «${art.name}».`;
            }
            return "Инвентарь полон. Вы вернули камни на место.";
        }
    },
    {
        id: "artifact_merchant",
        text: "Странствующий торговец предложил вам необычный предмет за 30 камней.",
        type: "event",
        condition: (g) => g.realmIndex >= 3 && g.stones >= 30 && g.hasArtifactSpace(),
        effect: (g) => {
            if (g.stones < 30 || !g.hasArtifactSpace()) return "Сделка не состоялась. Камни остались у вас.";
            const art = g.generateArtifact("uncommon");
            if (!art || !g.addArtifact(art)) return "Сделка не состоялась. Камни остались у вас.";
            g.stones -= 30;
            return "Торговец спрятал камни в рукав и свернул циновку. −30 камней";
        }
    },
    {
        id: "artifact_battle_spoils",
        text: "В логове сражённого вами зверя остался обрывок дорожной сумки. На дне слабо мерцает артефакт.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.getCombatPower() >= 15,
        effect: (g) => {
            // Лучше тир на высоком реалме
            const tierRoll = g.realmIndex >= 8 ? "rare" : null;
            const art = g.generateArtifact(tierRoll);
            if (g.addArtifact(art)) {
                return `Вам достался артефакт «${art.name}».`;
            }
            return "Для трофея не нашлось места. Инвентарь полон.";
        }
    },
    {
        id: "artifact_trial_reward",
        text: "На вершине безымянной горы вы нашли колодец. Вода стояла так глубоко, что пришлось спустить ведро на нити ци. Обратно оно поднялось сухим, с тяжёлым свёртком на дне.",
        type: "reward",
        condition: (g) => g.realmIndex >= 6 && !g.flags.trial_artifact,
        effect: (g) => {
            g.flags.trial_artifact = true;
            const art = g.generateArtifact("rare");
            if (g.addArtifact(art)) {
                return `Награда: ${art.name}!`;
            }
            return "Для свёртка не нашлось места. Вы опустили ведро обратно.";
        }
    },
    {
        id: "artifact_heavenly",
        text: "Облака разошлись. Тонкий луч скользнул по склону и замер у ваших ног. Под слоем глины что-то сверкнуло.",
        type: "reward",
        condition: (g) => g.realmIndex >= 10 && !g.flags.heavenly_artifact,
        effect: (g) => {
            g.flags.heavenly_artifact = true;
            const art = g.generateArtifact("epic");
            if (g.addArtifact(art)) {
                return `Небесный дар — артефакт «${art.name}».`;
            }
            return "Инвентарь полон!";
        }
    },
);
