// ============================================================
// EVENTS/XIANXIA_MID.JS — Новые события в стиле xianxia (реалм 4-9)
// Чеки через _eventCheck(stat, порог): 85-95% шанс
// ============================================================

EVENTS.push(
    // --- 11. Великий аукцион Золотого Лотоса ---
    {
        id: "golden_lotus_auction",
        text: "Аукционный Дом Золотого Лотоса снова открыл двери! Культиваторы трёх континентов съехались. На торги выставлен запечатанный ларец.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.stones >= 50,
        effect: (g) => {
            g.stones -= 50;
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 20)) {
                const tier = g.realmIndex >= 6 ? "rare" : "uncommon";
                const art = g.generateArtifact(tier);
                if (art && g.addArtifact(art)) {
                    return `-50 камней. Ларец содержал артефакт! ${art.name}. Зал ахнул.`;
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
        text: "На обочине лежит раненый духовный зверь. Шерсть залита кровью, но глаза — разумные, умоляющие. Его ядро мерцает: он при смерти.",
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
            return `Его ненависть дала ему силу. Вам досталось. -${loss} ци`;
        }
    },

    // --- 15. Нежданный прорыв (озарение) ---
    {
        id: "sudden_epiphany",
        text: "Во время медитации руки сами сложились в незнакомую печать. Поток ци на миг остановился, а потом хлынул по новому руслу.",
        type: "reward",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 9 && g.currentActivity === "meditation" && Math.random() < 0.3,
        effect: (g) => {
            const gain = eventQiBonus(g,(0.20 + Math.random() * 0.10));
            g.qi = Math.min(g.qi + gain, g.qiNeeded());
            return `Вы попытались повторить движение. Пальцы всякий раз расходились на последнем знаке. +${gain} ци`;
        }
    },

    // --- 16. Проверка небесного ока ---
    {
        id: "heavenly_eye_test",
        text: "Торговец разложил на циновке десять предметов. «Выбери один. Бесплатно. Но выбирай мудро.» Девять подделок. Один — настоящее сокровище.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8,
        effect: (g) => {
            const totalLuck = g.luck + g.getArtifactBonus("luck") + g.getFormationBonus("luck");
            if (_eventCheck(totalLuck, 15)) {
                if (totalLuck >= 15) {
                    const tier = g.realmIndex >= 7 ? "rare" : "uncommon";
                    const art = g.generateArtifact(tier);
                    if (art && g.addArtifact(art)) {
                        return `Ваш взор безошибочен. ${art.name}! Торговец побледнел.`;
                    }
                }
                const stones = 8 + Math.floor(Math.random() * 8);
                g.stones += stones;
                return `Позолота сошла под ногтем. Торговец заплатил, чтобы вы не показывали это остальным. ${formatCountedReward(stones, "stones")}`;
            }
            return "Камень. Просто камень. Торговец рассмеялся. «В следующий раз повезёт!»";
        }
    },

    // --- 17. Печь девяти трансформаций (рефайн пилюль) ---
    {
        id: "nine_transformations_furnace",
        text: "В заброшенном гроте — древняя алхимическая печь. Небесное пламя тлеет внутри. Его жар способен очистить пилюли, превращая обычные в нечто более мощное.",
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
            return `Печь взорвалась. ${formatCountedReward(-lost, "pills")}, +1 дух`;
        }
    },

    // --- 18. Странствующий оружейник Грид ---
    {
        id: "wandering_blacksmith_grid",
        text: "Кузнец Грид поставил посреди тропы наковальню. «Всё равно ведь мимо пойдёшь. Покажешь, что носишь?»",
        type: "event",
        condition: (g) => {
            if (g.realmIndex > 9 || g.stones < 10) return false;
            return ["weapon", "armor", "accessory", "treasure"].some(s => g.equippedArtifacts[s] != null);
        },
        effect: (g) => {
            // Выбрать случайный экипированный артефакт
            const slots = ["weapon", "armor", "accessory", "treasure"].filter(s => g.equippedArtifacts[s] != null);
            if (slots.length === 0) {
                g.artifactDust += 15;
                return "Грид осмотрел вас и хмыкнул: «Ни одной вещи на теле? Держи хоть пыль.» +15 пыли";
            }
            const slot = slots[Math.floor(Math.random() * slots.length)];
            const art = g.equippedArtifacts[slot];

            // Слияние нельзя улучшить молотом. Старые сохранения могут помнить просьбу об ученичестве.
            if (art && (art.transcend || 0) >= 1) {
                const familiar = g.flags.grid_studied_seam || g.flags.grid_wants_apprentice;
                g.flags.grid_studied_seam = true;
                return familiar
                    ? `«Помнишь тот шов? Я теперь и с закрытыми глазами найду». Грид провёл пальцем по краю и нахмурился. «Почти». Вы забрали артефакт «${art.name}» без изменений.`
                    : `Грид долго разглядывал артефакт «${art.name}» на просвет. «Две вещи стали одной, а шва нет. Дай хоть запомню, как ложится свет». Молот так и остался на земле.`;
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
                return `Грид ударил один раз. Пока звон не стих, успел убрать молот и пересчитать плату. −10 камней. ${art.name} теперь +${art.enhance}.`;
            }

            g.artifactDust += 15;
            return "Грид покрутил головой и вздохнул: «Нечего тут точить.» Оставил горсть пыли и ушёл. +15 пыли";
        }
    },

    // --- 19. Демон в обличье монаха ---
    {
        id: "demon_monk_disguise",
        text: "Странствующий монах в золотых одеждах предложил «благословение». Улыбка безмятежна, но что-то не так. Интуиция кричит — глаза мертвеца за маской святости.",
        type: "danger",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9,
        effect: (g) => {
            const totalSpirit = g.spirit + g.getArtifactBonus("spirit");
            const threshold = 12 + g.realmIndex * 8;
            if (_eventCheck(totalSpirit, threshold)) {
                g.spirit += 1;
                const stones = 10 + Math.floor(Math.random() * 11);
                g.stones += stones;
                return `«Ты не монах.» Духовный взор пробил маскировку. Демон зашипел и бежал, бросив награбленное. +1 дух, ${formatCountedReward(stones, "stones")}`;
            }
            const loss = Math.floor(g.qi * 0.20);
            g.qi = Math.max(0, g.qi - loss);
            return `«Благословение» оказалось проклятьем. Демоническая ци ударила по меридианам. -${loss} ци`;
        }
    },

    // --- 20. Благословение умирающего старейшины ---
    {
        id: "dying_elder_blessing",
        text: "Умирающий старейшина неизвестной секты сидел под сосной, кашляя кровью. «Мой путь окончен. Но знания не должны умереть со мной. Подойди...» Он коснулся вашего лба.",
        type: "reward",
        condition: (g) => g.realmIndex >= 6 && g.realmIndex <= 9 && Math.random() < 0.4,
        effect: (g) => {
            g.spirit += 2;
            g.strength += 1;
            const qiGain = eventQiBonus(g,0.15);
            g.qi = Math.min(g.qi + qiGain, g.qiNeeded());
            const essence = 10 + Math.floor(Math.random() * 11);
            g.daoEssence += essence;
            return `Поток чужих воспоминаний хлынул в разум. Целая жизнь за мгновение. +2 дух, +1 сила, +${qiGain} ци, +${essence} эссенции`;
        }
    }
);
