// ============================================================
// EVENTS/XIANXIA_MID.JS — Новые события в стиле xianxia (реалм 4-9)
// Чеки через _eventCheck(stat, порог): 85-95% шанс
// ============================================================

EVENTS.push(
    // --- 11. Великий аукцион Золотого Лотоса ---
    {
        id: "golden_lotus_auction",
        text: "В Аукционном Доме Золотого Лотоса торгуют запечатанным ларцом. Пока его несли к помосту, в зале не раздалось ни звука.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.stones >= 50,
        effect: (g) => {
            g.stones -= 50;
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 20)) {
                const tier = g.realmIndex >= 6 ? "rare" : "uncommon";
                const art = g.generateArtifact(tier);
                if (art && g.addArtifact(art)) {
                    return `В замочной скважине блеснул свет. Зал ахнул. Вам достался артефакт «${art.name}». −50 камней.`;
                }
            }
            g.pills += 5;
            return "В ларце под пятью слоями шёлка лежало ровно пять пилюль. −50 камней, +5 пилюль";
        }
    },

    // --- 12. Состязание алхимиков ---
    {
        id: "alchemy_competition",
        text: "На состязании алхимиков каждому отвели по печи и по одной палочке благовоний. Пока она не догорит, нужно сварить пилюли лучше судейских.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 7 && g.pills >= 2,
        effect: (g) => {
            g.pills -= 2;
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const threshold = 10 + g.realmIndex * 8;
            if (_eventCheck(totalSpirit, threshold)) {
                g.pills += 5;
                const stones = 10 + Math.floor(Math.random() * 11);
                g.stones += stones;
                g.spirit += 1;
                return `Старший судья долго вертел пилюлю на свету, а потом попросил рецепт. Первое место. −2 пилюли, +5 пилюль, ${formatCountedReward(stones, "stones")}, +1 дух`;
            }
            g.spirit += 1;
            return "Печь взорвалась, когда палочка прогорела всего на треть. Публика вежливо отвернулась. −2 пилюли, +1 дух";
        }
    },

    // --- 13. Пробуждение духовного зверя ---
    {
        id: "spirit_beast_awakening",
        text: "У обочины лежит раненый духовный зверь. Раздвигая колючие ветви, вы загнали в ладонь занозу. Зверь ткнулся носом во флакон с пилюлями.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.pills >= 2,
        effect: (g) => {
            g.pills -= 2;
            g.luck += 2;
            g.spirit += 1;
            g.flags.spirit_beast_healed = true;
            return "Зверь проглотил обе пилюли. Прежде чем скрыться в лесу, он осторожно, самыми кончиками зубов, вытянул занозу из вашей ладони. −2 пилюли, +2 удача, +1 дух";
        }
    },

    // --- 14. Карма прошлого: долг крови ---
    {
        id: "blood_karma_debt",
        text: "Заметив знак вашей секты, путник вынул из ножен ржавый меч. «С таким знаком на рукаве пришли однажды в наш дом. Из всей семьи только я и остался».",
        type: "danger",
        condition: (g) => g.sect && g.realmIndex >= 5 && g.realmIndex <= 9,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const spiritThreshold = 15 + g.realmIndex * 8;
            // Уговорить — лучший исход
            if (_eventCheck(totalSpirit, spiritThreshold)) {
                g.spirit += 2;
                g.luck += 1;
                return "Вы спросили, как звали погибших. Перечисляя имена, он опустил меч. До самого вечера вы сидели у дороги и слушали. +2 дух, +1 удача";
            }
            // Бой
            const combatThreshold = 20 + g.realmIndex * 10;
            if (_eventCheck(g.getCombatPower(), combatThreshold)) {
                g.strength += 1;
                const stones = 10 + Math.floor(Math.random() * 11);
                g.stones += stones;
                return `Вы отбили атаку. Мститель бежал, бросив мешок. +1 сила, ${formatCountedReward(stones, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.20);
            g.qi = Math.max(0, g.qi - loss);
            return `На ржавом лезвии осталась ваша кровь. Путник молча вложил меч в ножны. −${loss} ци`;
        }
    },

    // --- 15. Нежданный прорыв (озарение) ---
    {
        id: "sudden_epiphany",
        text: "Во время медитации руки сами сложились в незнакомую печать. Поток ци на миг остановился, а потом хлынул по новому руслу.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 9 && g.currentActivity === "meditation" && Math.random() < 0.3,
        effect: (g) => {
            const qiGain = grantEventQi(g, (0.20 + Math.random() * 0.10));
            return `Вы попытались повторить движение. Пальцы всякий раз расходились на последнем знаке. ${formatQiGain(qiGain)}`;
        }
    },

    // --- 16. Проверка небесного ока ---
    {
        id: "heavenly_eye_test",
        text: "На циновке торговца десять вещиц. «Бери любую, денег не возьму. Угадаешь, какая из них настоящая?»",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8,
        effect: (g) => {
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 15)) {
                if (totalLuck >= 15) {
                    const tier = g.realmIndex >= 7 ? "rare" : "uncommon";
                    const art = g.generateArtifact(tier);
                    if (art && g.addArtifact(art)) {
                        return `Вы выбрали артефакт «${art.name}». Торговец разом побледнел.`;
                    }
                }
                const stones = 8 + Math.floor(Math.random() * 8);
                g.stones += stones;
                return `Позолота сошла под ногтем. Торговец заплатил, чтобы вы не показывали это остальным. ${formatCountedReward(stones, "stones")}`;
            }
            return "Под блестящей обёрткой лежала галька. «Обе стороны гладкие, — утешил торговец. — Хоть печать вырежи».";
        }
    },

    // --- 17. Печь девяти трансформаций (рефайн пилюль) ---
    {
        id: "nine_transformations_furnace",
        text: "В заброшенном гроте ещё теплится Небесное пламя. Над горлом алхимической печи вырезано пять кружков. Под ними один.",
        type: "danger",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9 && g.pills >= 5,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const threshold = 15 + g.realmIndex * 8;
            if (_eventCheck(totalSpirit, threshold)) {
                const count = Math.min(Math.floor(g.pills / 5), 3);
                g.pills -= count * 5;
                g.refinedPills = (g.refinedPills || 0) + count;
                return `Небесное пламя очистило пилюли. ${formatCountedReward(-count * 5, "pills")}, +${count} ${_plural(count, "очищенная пилюля", "очищенные пилюли", "очищенных пилюль")}`;
            }
            const lost = Math.min(3, g.pills);
            g.pills -= lost;
            g.spirit += 1;
            return `Под стынущими обломками печи вы нашли ошибку в начертании печати. ${formatCountedReward(-lost, "pills")}, +1 дух`;
        }
    },

    // --- 18. Странствующий оружейник Грид ---
    {
        id: "wandering_blacksmith_grid",
        text: "Кузнец Грид поставил посреди тропы наковальню. «Всё равно ведь мимо пойдёшь. Покажешь, что носишь?»",
        type: "event",
        condition: (g) => {
            if (g.realmIndex > 9 || g.stones < 10) return false;
            return ARTIFACT_SLOTS.some(s => g.equippedArtifacts[s] && g.equippedArtifacts[s].secondBreath !== true);
        },
        effect: (g) => {
            // Выбрать случайный экипированный артефакт
            const slots = ARTIFACT_SLOTS.filter(s => g.equippedArtifacts[s] && g.equippedArtifacts[s].secondBreath !== true);
            if (slots.length === 0) {
                g.artifactDust += 15;
                return "Грид хмыкнул. «Всё дома оставил? Бери хоть пыль». +15 пыли";
            }
            const slot = slots[Math.floor(Math.random() * slots.length)];
            const art = g.equippedArtifacts[slot];

            // Слияние нельзя улучшить молотом. Старые сохранения могут помнить просьбу об ученичестве.
            if (art && (art.transcend || 0) >= 1) {
                const familiar = g.flags.grid_studied_seam || g.flags.grid_wants_apprentice;
                g.flags.grid_studied_seam = true;
                return familiar
                    ? `«Помнишь тот шов, которого я не нашёл? Теперь знаю, где искать». Грид поднёс артефакт «${art.name}» к глазам. «Вот он!» Провёл пальцем по тонкой полоске и вздохнул. «Волосок». За осмотр денег не взял.`
                    : `Грид повернул артефакт «${art.name}» к свету. «Две вещи слили, а шва нет. Молотом тут только испортишь». Он ещё долго водил ногтем по краю. За осмотр денег не взял.`;
            }

            // +7 до +10: не может улучшить, даёт свитки
            if (art && (art.enhance || 0) >= 7) {
                const scrolls = g.addDaoScroll(3);
                return `Грид осмотрел артефакт «${art.name}». «Ещё удар — и только испорчу. А за то, что дал поглядеть, спасибо». ${formatCountedReward(scrolls, "scrolls")} Воли Дао`;
            }

            // 0-6: улучшает за 10 камней
            if (art && (art.enhance || 0) < 7) {
                g.stones -= 10;
                art.enhance = (art.enhance || 0) + 1;
                g.onArtifactEnhanced(art);
                return `Грид ударил один раз. Пока звон не стих, успел убрать молот и пересчитать плату. −10 камней. ${art.name} теперь +${art.enhance}.`;
            }

            g.artifactDust += 15;
            return "Грид покачал головой. «Нечего тут точить». Оставил горсть пыли и ушёл. +15 пыли";
        }
    },

    // --- 19. Демон в обличье монаха ---
    {
        id: "demon_monk_disguise",
        text: "У дороги монах в золотых одеждах поднял ладонь для благословения. Чётки у него на запястье крутятся сами собой.",
        type: "danger",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const threshold = 12 + g.realmIndex * 8;
            if (_eventCheck(totalSpirit, threshold)) {
                g.spirit += 1;
                const stones = 10 + Math.floor(Math.random() * 11);
                g.stones += stones;
                return `Стоило вам открыть духовное зрение, как демон сбросил обличье монаха и бежал, оставив награбленное. +1 дух, ${formatCountedReward(stones, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.20);
            g.qi = Math.max(0, g.qi - loss);
            return `С последним оборотом чёток в ваши меридианы хлынула демоническая ци. −${loss} ци`;
        }
    },

    // --- 20. Благословение умирающего старейшины ---
    {
        id: "dying_elder_blessing",
        text: "Под сосной сидел умирающий старейшина в одеждах незнакомой школы. «Побудь со мной, пока я вспоминаю». Он коснулся вашего лба.",
        type: "reward",
        condition: (g) => g.realmIndex >= 6 && g.realmIndex <= 9 && Math.random() < 0.4,
        effect: (g) => {
            g.spirit += 2;
            g.strength += 1;
            const qiGain = grantEventQi(g, 0.15);
            const essence = 10 + Math.floor(Math.random() * 11);
            g.daoEssence += essence;
            return `За один вдох вы прожили с ним целую жизнь. Под конец он всё вспоминал, как в детстве ему шили первый халат. +2 дух, ${withQiGain("+1 сила", qiGain)}, +${essence} эссенции`;
        }
    }
);
