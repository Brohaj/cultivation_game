// ============================================================
// EVENTS/MID.JS — Средний тир (реалм 4-8)
// ============================================================

EVENTS.push(
    // === Филлер: тень демона ===
    {
        id: "demon_shadow_flicker",
        text: "За закрытыми веками шевельнулась тень. Чужой голос шепнул ваше имя. Вы открыли глаза. Вокруг никого.",
        type: "event",
        condition: (g) => g.getEffectiveDemonChance() > 0,
        effect: () => "Вы снова закрыли глаза. На этот раз голос шепнул громче."
    },

    // === СРЕДНИЙ ТИР (реалм 4-7) ===
    {
        id: "sect_barrier_breach",
        text: "У ворот секты дрожит воздух. С каждым ударом в ворота на защитной печати гаснет по черте.",
        type: "danger",
        condition: (g) => g.sect && g.realmIndex >= 4 && g.realmIndex <= 7,
        effect: (g) => {
            if (g.getCombatPower() >= 15 + g.realmIndex * 5) {
                const reward = 10 + g.realmIndex * 5;
                g.stones += reward;
                g.flags.wonCombat = true;
                return `Вы удержали печать, пока ученики замыкали круг. За воротами стихли удары. ${formatCountedReward(reward, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            return `Печать разлетелась у вас в руках. Враг прорвался за ворота. −${loss} ци`;
        }
    },
    {
        id: "heavenly_auction",
        text: "На Небесном Аукционе продают сразу четыре пилюли. У распорядителя уже занесён молоток.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.stones >= 20,
        effect: (g) => {
            g.stones -= 20;
            g.pills += 4;
            g.spirit += 1;
            return "Вы назвали цену за миг до удара. −20 камней, +4 пилюли, +1 дух.";
        }
    },
    {
        id: "high_beast_attack",
        text: "Со склонов вниз по дороге бегут козы, за ними волки. Выше на перевале поднял голову демонический зверь на ступени Формирования Души.",
        type: "danger",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 7,
        effect: (g) => {
            if (g.getCombatPower() >= 20 + g.realmIndex * 6) {
                const reward = 15 + g.realmIndex * 4;
                g.stones += reward;
                g.pills += 2;
                g.flags.wonCombat = true;
                return `Зверь пал. Из его ядра удалось сварить две пилюли. ${formatCountedReward(reward, "stones")}, +2 пилюли`;
            }
            const loss = Math.floor(g.qi * 0.25);
            g.qi = Math.max(0, g.qi - loss);
            return `На спуске вам удалось оторваться от зверя. −${loss} ци`;
        }
    },
    {
        id: "ancient_ruins_explore",
        text: "Среди руин Забытой Секты ещё тлеет старая формация. В её свете на стене проступают ряды коротких и длинных чёрточек.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.15);
            const stones = 10 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 3);
            g.stones += stones;
            if (g.sect && g.sect.id === "moon_lake") {
                g.daoEssence = (g.daoEssence || 0) + 10;
                return `Так в Лунном Озере отмечают, когда прибавить огня под печью. Судя по последней чёрточке, здесь ждали на один удар сердца дольше. ${withQiGain(formatCountedReward(stones, "stones"), qiGain)}, +10 эссенции`;
            }
            return withQiGain(`${formatCountedReward(stones, "stones")} среди руин`, qiGain, " из остаточных формаций");
        }
    },
    {
        id: "void_cultivator_duel",
        text: "Культиватор на ступени Слияния с Пустотой вызвал вас на поединок. Он ещё кланяется, а вы уже чувствуете у горла остриё его меча.",
        type: "danger",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 8,
        effect: (g) => {
            if (g.getCombatPower() >= 30 + g.realmIndex * 8) {
                g.strength += 1;
                g.spirit += 1;
                g.flags.wonCombat = true;
                return "Вы ударили по руке, нащупав запястье там, где дрожал воздух. Меч упал к вашим ногам. +1 сила, +1 дух";
            }
            const loss = Math.floor(g.qi * 0.3);
            g.qi = Math.max(0, g.qi - loss);
            g.strength += 1;
            return `Вы отвели клинок, но на шее проступила капля крови. Противник завершил поклон. −${loss} ци, +1 сила`;
        }
    },

    // === СРЕДНИЙ ТИР (доп. события) ===
    {
        id: "inner_world_glimpse",
        text: "За время медитации вы обошли свой внутренний мир. На обратном пути пришлось искать брод через реку, которой утром ещё не было.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 7,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.12);
            g.spirit += 1;
            return withQiGain("+1 дух", qiGain);
        }
    },
    {
        id: "rogue_cultivator_trade",
        text: "Странствующий культиватор высыпал на ладонь пригоршню духовных камней. «Три пилюли за всё. До перевала как раз хватит».",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.pills >= 3,
        effect: (g) => {
            g.pills -= 3;
            const stones = 15 + Math.floor(Math.min(100, Math.max(0, g.luck)) * 2);
            g.stones += stones;
            return `Путник завязал пилюли в уголок платка и зашагал в гору. −3 пилюли, ${formatCountedReward(stones, "stones")}.`;
        }
    },
    {
        id: "dao_enlightenment_flash",
        text: "С дерева сорвался лист. Вы различили каждый его поворот в воздухе и успели провести ци тем же путём.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8,
        effect: (g) => {
            const qiGain = grantEventQi(g, 0.08);
            return formatQiGain(qiGain, " от мгновенного озарения");
        }
    },
    {
        id: "demon_cultivator_ambush",
        text: "На тропу бесшумно спрыгнул демонический культиватор. С его пальцев на камни капает кровь.",
        type: "danger",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8,
        effect: (g) => {
            // Культ Бездны — демон узнаёт своего
            if (g.sect && g.sect.id === "abyss_cult") {
                g.stones += 8;
                g.sect.contribution = (g.sect.contribution || 0) + 5;
                return `«Адепт Бездны?» Нападавший опустил руки и склонил голову. «Передайте мою дань». +8 камней, +5 вклада`;
            }
            const power = 18 + g.realmIndex * 6;
            if (g.getCombatPower() >= power) {
                const reward = 12 + g.realmIndex * 4;
                g.stones += reward;
                g.strength += 1;
                g.flags.wonCombat = true;
                return `Вы сбили нападавшего с ног и выбили у него из рук мешочек с камнями. ${formatCountedReward(reward, "stones")}, +1 сила`;
            }
            const loss = Math.floor(g.qi * 0.2);
            g.qi = Math.max(0, g.qi - loss);
            return `Вы отступили в заросли и там сбили его со следа. −${loss} ци`;
        }
    },
    {
        id: "ancient_formation_study",
        text: "На горной тропе уцелел узор древней формации. Там, где должен замкнуться круг, мастер обвёл резцом крохотный росток.",
        type: "reward",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 8,
        effect: (g) => {
            g.spirit += 1;
            const qiGain = grantEventQi(g, 0.06);
            return `Теперь посреди круга растёт сосна. ${withQiGain("+1 дух", qiGain)}`;
        }
    },
    {
        id: "pill_tribulation",
        text: "В золе заброшенной печи поблёскивают три пилюли. Между ними то и дело проскакивает синяя искра. Эхо Небесной Кары.",
        type: "danger",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9,
        effect: (g) => {
            if (g.spirit >= 10 + g.realmIndex * 2) {
                g.pills += 3;
                g.strength += 1;
                return "Вы отвели молнию через ладонь в землю. На коже остался тонкий узор из синих ветвей. +3 пилюли, +1 сила";
            }
            const loss = Math.floor(g.qi * 0.15);
            g.qi = Math.max(0, g.qi - loss);
            return `Молния ударила в пальцы. Когда вы снова заглянули в печь, там осталась одна зола. −${loss} ци`;
        }
    },

    // === СЛУХИ О ПРИКЛЮЧЕНИЯХ ===
    {
        id: "rumor_ancient_tomb",
        text: "После землетрясения на склоне открылись ступени. На верхней выбито имя Патриарха Лазурного Облака.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("ancient_tomb") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("ancient_tomb") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_demon_lair",
        text: "У Чёрного Утёса алые молнии бьют из-под земли. Старейшины говорят, что открылась Бездна Кровавой Луны.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("demon_lair") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("demon_lair") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_mirror_lake",
        text: "Рыбак за одну ночь на горном озере поседел до белизны. «Я зачерпнул воды, — твердит он, — а тот, в воде, всё черпал и черпал».",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("mirror_lake") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("mirror_lake") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
    {
        id: "rumor_tribulation_trial",
        text: "Над Пиком Сломанного Неба третий месяц гремит гром. Отшельники говорят, что пробудился Алтарь Небесной Кары.",
        type: "event",
        condition: (g) => g.canDiscoverAdventureRumor("tribulation_trial") && Math.random() < 0.20,
        effect: (g) => {
            return g.discoverAdventureRumor("tribulation_trial") ? "Новый слух! Проверьте вкладку Приключения." : "";
        }
    },
);
