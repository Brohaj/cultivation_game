// ============================================================
// SECTS/MISSIONS.JS — Шаблоны заданий секты
// ============================================================

// Шаблоны заданий секты (по id)
// 28 определений, 18 входят в текущие пулы SECTS.missions.
// Остальные сохранены как резерв/legacy: старый сейв может содержать такое задание.
// Артефакт — памятная награда за первое выполнение; затем редкий подарок.
const SECT_MISSION_REPEAT_ARTIFACT_CHANCE = 0.05;
const SECT_MISSION_REPEAT_ARTIFACT_MAX_TIER = "rare";

// Стражи, реликвия и совет проверяют те же характеристики во всех школах.
// Причину видит глава до испытания, исход попадает в хронику даже при сдаче учеником.
const SECT_COUNCIL_STORIES = {
    jade_purity: {
        hall_master_treasury: {
            text: "Колодцы в долине мелеют. За стражами сокровищницы хранится чаша, в которую собирали весенние дожди.",
            outcome: "Стражи расступились. Старейшины вылили из чаши по капле в каждый колодец. К утру за водой уже ходили с коромыслами.",
        },
        hall_master_artifact: {
            text: "Подводное течение подмыло опоры моста. Нужно поднять со дна старую печать усмирения вод.",
            outcome: "Печать встала в паз на средней опоре. Через мост снова потянулись телеги. Возница первой даже не придержал коня.",
        },
        hall_master_wisdom: {
            text: "Две деревни спорят о воде. На совете каждому дали высказаться, кроме тех, кто носит воду.",
            outcome: "По вашей просьбе совет выслушал водоносов. До заката обе деревни успели расчистить заросший рукав реки.",
        },
    },
    crimson_flame: {
        hall_master_treasury: {
            text: "Новобранцам нечем держать перевал. Старые копья заперты за спинами каменных стражей.",
            outcome: "Стражи опустили клинки. К вечеру у каждого дозорного было копьё. Начальник дозора взял самое щербатое. «Моё ещё с первой охоты!»",
        },
        hall_master_artifact: {
            text: "Охотники пропадают в тумане. Из логова зверя надо вернуть рог, который слышно за тремя хребтами.",
            outcome: "Рог заревел над логовом. Из тумана донёсся ответный свист, потом ещё один. До самой ночи Орден встречал своих.",
        },
        hall_master_wisdom: {
            text: "Кого поставить во главе охоты? Старейшины наперебой считают добытые шкуры.",
            outcome: "Вы спросили, кто последним возвращается с охоты. «Тот, кто несёт раненых». На этом спор о новом вожаке кончился.",
        },
    },
    moon_lake: {
        hall_master_treasury: {
            text: "В лекарской кончилась закваска для зимних отваров. Последний кувшин стерегут каменные журавли.",
            outcome: "Журавли сложили крылья. Едва лекарка приоткрыла кувшин, по двору поплыл забытый запах кислых слив.",
        },
        hall_master_artifact: {
            text: "В руинах блеснула чаша старинных весов. Такие точные весы нужны лекарям для приготовления противоядия.",
            outcome: "Чаша вернулась на коромысло весов. Мастер сняла с неё одну крупинку. «Вот теперь в самый раз».",
        },
        hall_master_wisdom: {
            text: "Три мастера сварили три разных отвара по одной записи. Совет просит вас найти ошибку.",
            outcome: "Вы поднесли свиток к окну. Под лунным светом проступило время сбора трав. Мастера молча сверили свои календари.",
        },
    },
    abyss_cult: {
        hall_master_treasury: {
            text: "Стражи сокровищницы забыли лица тех, кто отдал им часть своей ци. Пора взыскать долг.",
            outcome: "Последний страж разжал кулак. Искры разлетелись по кельям и одна за другой погасли в ладонях прежних хозяев.",
        },
        hall_master_artifact: {
            text: "Из разлома доносится голос пропавшего адепта. За поясом у него было зеркало, способное удержать душу.",
            outcome: "Зеркало удалось вынести из разлома. Из-под стекла донёсся хриплый смешок. «А я уже начал с ним торговаться».",
        },
        hall_master_wisdom: {
            text: "Бездна предлагает избавить совет от страха. Старейшины просят вас выслушать цену до конца.",
            outcome: "Вы дали Бездне договорить. Заодно со страхом она забрала бы осторожность. Первым от алтаря отошёл самый храбрый.",
        },
    },
    hidden_hermit: {
        hall_master_treasury: {
            text: "Каменные стражи заперли дверь в сокровищницу. Сквозняк за дверью стих. Где-то там осталась ласточка.",
            outcome: "Стражи уступили дорогу. Ласточка вылетела из сокровищницы. Следом за ней ещё три.",
        },
        hall_master_artifact: {
            text: "В горах звонит колокольчик странника. В долине его ждут уже три поколения.",
            outcome: "Колокольчик принесли с перевала. Старуха у ворот провела пальцем по вышитой ленте. «Так шила моя бабушка».",
        },
        hall_master_wisdom: {
            text: "Старейшины хотят записать единственное обязательное правило Пути Свободы. Вас просят выбрать слова.",
            outcome: "Вы вернули кисть писцу. Он долго сушил на ветру чистый лист, потом бережно подшил его к уставу.",
        },
    },
};

const SECT_MISSION_TEMPLATES = {
    // === Общие ===
    gather_stones: {
        id: "gather_stones",
        text: "Соберите духовные камни для казны.",
        outcome: "Казначей принял камни и поставил на расписке печать секты.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((15 + r * 8 + r * r * 2) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} духовных камней`,
                cost: { stones: amount },
                reward: { contribution: Math.floor((15 + r * 4) * diff.missionRewardMult) }
            };
        }
    },
    slay_beast: {
        id: "slay_beast",
        text: "У пограничных столбов козы рвутся с привязи. Охотники нашли в кустах лёжку демонического зверя.",
        outcome: "Зверь повержен. У пограничных столбов снова пасутся козы.",
        type: "combat",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const hunt = g.sect?.id === "crimson_flame";
            const powerNeeded = Math.floor((8 + r * 5 + r * r * 0.8) * diff.missionCostMult);
            return {
                text: hunt ? "Старший дозора протянул вам дощечку с одной зарубкой. «Вторую сделаете сами, когда вернётесь с победой»." : undefined,
                description: hunt ? "Успешно завершить поход в опасное царство после получения поручения" : `Боевая мощь ${powerNeeded}+ для победы`,
                check: hunt ? { combatExpeditions: 1 } : { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((20 + r * 5) * diff.missionRewardMult),
                    stones: Math.floor((5 + r * 3) * diff.missionRewardMult)
                }
            };
        }
    },
    meditate_count: {
        id: "meditate_count",
        text: "Старейшины зовут на общую медитацию. У дверей новички всё время сбиваются со счёта.",
        outcome: "К концу медитации весь зал дышал в лад. Даже у самых дверей, где сидят новички.",
        type: "meditation",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const years = Math.floor((5 + r * 2 + Math.floor(r / 3) * 3) * diff.missionCostMult);
            return {
                description: `Медитировать ${years} ${_plural(years, "год", "года", "лет")}`,
                check: { meditationYears: years },
                reward: { contribution: Math.floor((12 + r * 3) * diff.missionRewardMult) }
            };
        }
    },
    donate_stones_alchemy: {
        id: "donate_stones_alchemy",
        text: "Алхимический зал нуждается в духовных камнях для экспериментов.",
        outcome: "Ваши камни уже тлеют под первым котлом.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((20 + r * 12 + r * r * 3) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} духовных камней`,
                cost: { stones: amount },
                reward: { contribution: Math.floor((18 + r * 4) * diff.missionRewardMult) }
            };
        }
    },

    // === Секта Нефритовой Чистоты (easy) ===
    purify_qi: {
        id: "purify_qi",
        text: "У Священного истока легче заметить, где мутнеет поток вашей ци.",
        outcome: "Ци очистилась. На дне Священного истока снова видно каждую песчинку.",
        type: "cultivation",
        generate: (g, diff) => {
            const r = g.realmIndex;
            // На вершине пути и у непреодолимого в этой жизни барьера оставляем доступное поручение.
            const canAdvance = r < REALMS.length - 1 && (g.subLevel < SUB_LEVELS || g.meetsRealmRequirement(r + 1));
            const years = Math.floor((4 + r + Math.floor(r / 3) * 2) * diff.missionCostMult);
            return {
                description: canAdvance ? "Совершить один успешный прорыв после получения поручения"
                    : `Медитировать ${years} ${_plural(years, "год", "года", "лет")} для очищения`,
                check: canAdvance ? { breakthroughs: 1 } : { meditationYears: years },
                reward: {
                    contribution: Math.floor((10 + r * 2) * diff.missionRewardMult),
                    stones: Math.floor((3 + r) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Орден Алого Пламени (medium) ===
    arena_challenge: {
        id: "arena_challenge",
        text: "На Арене Тысячи Клинков подняли два знамени. К концу поединка останется одно.",
        outcome: "На Арене Тысячи Клинков судья опустил знамя соперника. Победа за вами!",
        type: "combat",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((12 + r * 6 + r * r * 1.2) * diff.missionCostMult);
            return {
                description: `Боевая мощь ${powerNeeded}+ для победы на арене`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((25 + r * 6) * diff.missionRewardMult),
                    stones: Math.floor((8 + r * 4) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Секта Лунного Озера (medium) ===
    brew_elixir: {
        id: "brew_elixir",
        text: "Алхимическая Печь раскалена — Лунное Озеро варит партию эликсиров. Мастера ждут камни и усердие.",
        outcome: "Эликсир разлили по склянкам и запечатали тёплым воском.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const stones = Math.floor((25 + r * 10 + r * r * 2) * diff.missionCostMult);
            return {
                description: `Сдать ${stones} камней для варки эликсиров`,
                cost: { stones: stones },
                reward: {
                    contribution: Math.floor((20 + r * 5) * diff.missionRewardMult),
                    stones: Math.floor((5 + r * 2) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Культ Бездны (hard) ===
    devour_essence: {
        id: "devour_essence",
        text: "У разлома бьётся в сетях демонический зверь. Поглотите его силу, пока она не ушла в Бездну.",
        outcome: "Последний удар сердца зверя отозвался в вашей груди. У разлома стало тихо.",
        type: "combat",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((15 + r * 8 + r * r * 1.5) * diff.missionCostMult);
            return {
                description: `Боевая мощь ${powerNeeded}+ — поглотить зверя`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((30 + r * 7) * diff.missionRewardMult),
                    stones: Math.floor((10 + r * 5) * diff.missionRewardMult)
                }
            };
        }
    },
    dark_ritual: {
        id: "dark_ritual",
        text: "У Алтаря Поглощения начертаны руны нового ритуала. Камни — плата за знание, которое Бездна готова открыть.",
        outcome: "Камни раскрошились. Последнюю руну ритуала вы уже могли начертить по памяти.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((30 + r * 15 + r * r * 4) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} камней для ритуала`,
                cost: { stones: amount },
                reward: {
                    contribution: Math.floor((35 + r * 6) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Ресурсные (пыль / эссенция) — minRank: 2 (Ядровой+) ===
    donate_dust: {
        id: "donate_dust",
        text: "Мастера артефактов нуждаются в пыли для исследований.",
        outcome: "Мастера просеяли пыль и отложили для изучения несколько блестящих крупинок.",
        type: "resource",
        minRank: 2,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((3 + r * 2 + r * r * 0.3) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} пыли артефактов`,
                cost: { dust: amount },
                reward: { contribution: Math.floor((18 + r * 4) * diff.missionRewardMult) }
            };
        }
    },
    donate_essence: {
        id: "donate_essence",
        text: "Секта изучает сущность Дао. Пожертвуйте эссенцию для исследований.",
        outcome: "Хранитель унёс сосуд с эссенцией в зал для опытов.",
        type: "resource",
        minRank: 2,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((8 + r * 5 + r * r * 1.5) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} эссенции Дао`,
                cost: { essence: amount },
                reward: {
                    contribution: Math.floor((22 + r * 5) * diff.missionRewardMult),
                    daoScroll: 1
                }
            };
        }
    },

    // === Общие новые ===
    gather_pills: {
        id: "gather_pills",
        text: "Лекарственная палата нуждается в пилюлях.",
        outcome: "Запас пилюль в лекарственной палате пополнен.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.max(1, Math.floor((1 + r * 0.8) * diff.missionCostMult));
            return {
                description: `Сдать ${amount} ${_plural(amount, "пилюлю", "пилюли", "пилюль")}`,
                cost: { pills: amount },
                reward: {
                    contribution: Math.floor((20 + r * 5) * diff.missionRewardMult),
                    stones: Math.floor((8 + r * 3) * diff.missionRewardMult)
                }
            };
        }
    },
    prove_strength: {
        id: "prove_strength",
        text: "У входа в зал лежит гладкий валун. Старейшины просят показать, что на нём написано снизу.",
        outcome: "На нижней стороне валуна вы прочли угловатую надпись. «Опускать медленно».",
        type: "combat",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const needed = Math.floor((5 + r * 4 + r * r * 0.3) * diff.missionCostMult);
            return {
                description: `Сила ${needed}+ для прохождения испытания`,
                check: { strength: needed },
                reward: { contribution: Math.floor((15 + r * 4) * diff.missionRewardMult) }
            };
        }
    },
    prove_spirit: {
        id: "prove_spirit",
        text: "Над ладонью горит огонёк ци. Старейшины ждут, удастся ли вам удержать пламя ровным.",
        outcome: "У самого уха ударили в гонг. Пламя над ладонью даже не дрогнуло.",
        type: "meditation",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const needed = Math.floor((5 + r * 4 + r * r * 0.3) * diff.missionCostMult);
            return {
                description: `Дух ${needed}+ для прохождения`,
                check: { spirit: needed },
                reward: { contribution: Math.floor((15 + r * 4) * diff.missionRewardMult) }
            };
        }
    },
    perform_breakthroughs: {
        id: "perform_breakthroughs",
        text: "Хранитель летописи ждёт вестей о вашем следующем прорыве. В книге секты уже заложена страница.",
        outcome: "В летописи секты появилась запись о прорыве. На полях хранитель мелко вывел имена тех, кому вы теперь можете помочь.",
        type: "cultivation",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const count = 1;
            return {
                description: `Совершить ${count} ${_plural(count, "прорыв", "прорыва", "прорывов")}`,
                check: { breakthroughs: count },
                reward: { contribution: Math.floor((25 + r * 6) * diff.missionRewardMult) }
            };
        }
    },

    // === Задания за артефакты (Внутренний+) ===
    relic_hunt: {
        id: "relic_hunt",
        text: "Разведчики принесли карту тайного царства. На тропе к реликвии каждый поворот помечен красным.",
        outcome: "Реликвию доставили в секту. На карте осталась одна красная метка. «Осторожно, здесь скользко».",
        type: "combat",
        minRank: 1,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((12 + r * 6 + r * r * 0.8) * diff.missionCostMult);
            const tier = r >= 5 ? "uncommon" : "common";
            return {
                description: `Боевая мощь ${powerNeeded}+ — добыть реликт`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((15 + r * 4) * diff.missionRewardMult),
                    artifact: tier
                }
            };
        }
    },
    treasure_expedition: {
        id: "treasure_expedition",
        text: "Каменная дверь тайного хранилища всё ещё запечатана. Изнутри тянет горелым маслом.",
        outcome: "Печати рассыпались. За дверью хранилища засветились ряды бронзовых ламп.",
        type: "combat",
        minRank: 1,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((18 + r * 8 + r * r * 1.2) * diff.missionCostMult);
            const tier = r >= 6 ? "rare" : r >= 3 ? "uncommon" : "common";
            return {
                description: `Боевая мощь ${powerNeeded}+ — вскрыть хранилище`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((20 + r * 5) * diff.missionRewardMult),
                    artifact: tier
                }
            };
        }
    },
    sect_armory: {
        id: "sect_armory",
        text: "За выдающийся вклад секта открывает доступ к оружейной. Выберите награду.",
        outcome: "Перед вами распахнулись двери оружейной.",
        type: "resource",
        minRank: 2,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const stones = Math.floor((40 + r * 15 + r * r * 4) * diff.missionCostMult);
            const tier = r >= 5 ? "rare" : "uncommon";
            return {
                description: `Сдать ${stones} камней за доступ в оружейную`,
                cost: { stones: stones },
                reward: {
                    contribution: Math.floor((25 + r * 6) * diff.missionRewardMult),
                    artifact: tier
                }
            };
        }
    },

    // === Ветеранские задания (Старейшина+) — награда: Свитки Воли Дао ===
    elder_trial_strength: {
        id: "elder_trial_strength",
        text: "Старшие стражи секты встали поперёк лестницы. Испытание начнётся, как только вы сделаете шаг.",
        outcome: "Старший страж первым опустил оружие и поклонился вам.",
        type: "combat",
        minRank: 3,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((30 + r * 12 + r * r * 2) * diff.missionCostMult);
            return {
                description: `Боевая мощь ${powerNeeded}+ для испытания`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((40 + r * 10) * diff.missionRewardMult),
                    daoScroll: 1
                }
            };
        }
    },
    elder_trial_spirit: {
        id: "elder_trial_spirit",
        text: "На столе у старейшины два свитка. В одном вопросы о Дао, в другом ответы.",
        outcome: "На последнем вопросе старейшина отложил свиток с ответами и стал записывать ваши слова.",
        type: "meditation",
        minRank: 3,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const needed = Math.floor((12 + r * 6 + r * r * 0.5) * diff.missionCostMult);
            return {
                description: `Дух ${needed}+ для прохождения`,
                check: { spirit: needed },
                reward: {
                    contribution: Math.floor((35 + r * 8) * diff.missionRewardMult),
                    daoScroll: 1
                }
            };
        }
    },
    elder_offering: {
        id: "elder_offering",
        text: "Великое подношение: секта просит значительный вклад ресурсами в обмен на древний свиток.",
        outcome: "Хранитель принял подношение и снял печать с древнего свитка.",
        type: "resource",
        minRank: 3,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const stones = Math.floor((60 + r * 25 + r * r * 6) * diff.missionCostMult);
            return {
                description: `Сдать ${stones} духовных камней`,
                cost: { stones: stones },
                reward: {
                    contribution: Math.floor((50 + r * 12) * diff.missionRewardMult),
                    daoScroll: 1
                }
            };
        }
    },

    // === Задания Главы Секты (minRank: 4) — чистые награды, без сдачи ресурсов ===
    hall_master_treasury: {
        id: "hall_master_treasury",
        text: "Совет старейшин просит вас открыть тайную сокровищницу секты.",
        type: "combat",
        minRank: 4,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((40 + r * 15 + r * r * 2.5) * diff.missionCostMult);
            return {
                description: `Боевая мощь ${powerNeeded}+ — пройти стражей сокровищницы`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((60 + r * 15) * diff.missionRewardMult),
                    stones: Math.floor((30 + r * 12) * diff.missionRewardMult),
                    daoScroll: 1
                }
            };
        }
    },
    hall_master_artifact: {
        id: "hall_master_artifact",
        text: "Совет старейшин просит вас возглавить экспедицию за древним артефактом.",
        type: "combat",
        minRank: 4,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const powerNeeded = Math.floor((50 + r * 18 + r * r * 3) * diff.missionCostMult);
            const tier = r >= 8 ? "epic" : r >= 5 ? "rare" : "uncommon";
            return {
                description: `Боевая мощь ${powerNeeded}+ — добыть древний артефакт`,
                check: { combatPower: powerNeeded },
                reward: {
                    contribution: Math.floor((50 + r * 12) * diff.missionRewardMult),
                    artifact: tier
                }
            };
        }
    },
    hall_master_wisdom: {
        id: "hall_master_wisdom",
        text: "Как глава секты, вы проводите закрытое духовное испытание для совета старейшин.",
        type: "meditation",
        minRank: 4,
        generate: (g, diff) => {
            const r = g.realmIndex;
            const needed = Math.floor((18 + r * 8 + r * r * 0.8) * diff.missionCostMult);
            return {
                description: `Дух ${needed}+ для прохождения совета`,
                check: { spirit: needed },
                reward: {
                    contribution: Math.floor((55 + r * 14) * diff.missionRewardMult),
                    daoScroll: 2,
                    stones: Math.floor((20 + r * 8) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Скрытая Секта (very_hard) ===
    deep_meditation: {
        id: "deep_meditation",
        text: "Отшельники отвели для медитации поляну под соснами. «Возвращайтесь, когда к вам привыкнут».",
        outcome: "Медитация окончена. В складке рукава полевая мышь успела свить гнездо.",
        type: "meditation",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const years = Math.floor((6 + r * 1.5 + Math.floor(r / 3) * 2) * diff.missionCostMult);
            return {
                description: `Медитировать ${years} ${_plural(years, "год", "года", "лет")}`,
                check: { meditationYears: years },
                reward: {
                    contribution: Math.floor((25 + r * 6) * diff.missionRewardMult),
                    stones: Math.floor((15 + r * 4) * diff.missionRewardMult)
                }
            };
        }
    },
    dao_comprehension: {
        id: "dao_comprehension",
        text: "Постичь фрагмент Великого Дао. Требует духовных камней и мудрости.",
        outcome: "Последний камень погас. Найденный фрагмент Великого Дао остался в памяти.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.floor((40 + r * 18 + r * r * 5) * diff.missionCostMult);
            return {
                description: `Сдать ${amount} камней для постижения`,
                cost: { stones: amount },
                reward: {
                    contribution: Math.floor((40 + r * 8) * diff.missionRewardMult)
                }
            };
        }
    },

    // === Алхимические задания (Лунное Озеро) ===
    gather_herbs: {
        id: "gather_herbs",
        text: "Лекари Лунного Озера просят найти горькую мяту. У нужного сорта серебрится изнанка листа.",
        outcome: "Лекари разложили травы на просушку. Весь двор пахнет горькой мятой.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const needed = Math.floor((3 + r * 2) * diff.missionCostMult);
            return {
                description: `Удача ${needed}+ для поиска трав`,
                check: { luck: needed },
                reward: {
                    contribution: Math.floor((18 + r * 4) * diff.missionRewardMult),
                    pills: Math.max(1, Math.floor((1 + r * 0.5) * diff.missionRewardMult))
                }
            };
        }
    },
    donate_pills_sect: {
        id: "donate_pills_sect",
        text: "В лекарской готовят обоз для дальних деревень. Без запаса пилюль отправляться нельзя.",
        outcome: "В лекарской перевязали свёртки с пилюлями. У каждого узла две петли и один короткий конец.",
        type: "resource",
        generate: (g, diff) => {
            const r = g.realmIndex;
            const amount = Math.max(2, Math.floor((2 + r * 1.5) * diff.missionCostMult));
            return {
                description: `Пожертвовать ${amount} ${_plural(amount, "пилюлю", "пилюли", "пилюль")} секте`,
                check: { pillsDonated: amount },
                reward: {
                    contribution: Math.floor((25 + r * 6) * diff.missionRewardMult),
                    stones: Math.floor((10 + r * 3) * diff.missionRewardMult)
                }
            };
        }
    },
};
