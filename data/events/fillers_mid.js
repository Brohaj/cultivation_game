// ============================================================
// EVENTS/FILLERS_MID.JS — Атмосферные филлеры (реалм 4-9)
// Повторяемые, кулдаун 50 лет. Ноль статов, максимум ци/дао 2-3%
// ============================================================

EVENTS.push(
    // --- 13. Гроза над горами ---
    {
        id: "mountain_storm",
        text: "Молнии били в горные пики одна за другой. Воздух звенел, волосы встали дыбом. Страшно. Но до чего же красиво.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.years - (g.flags._cd_mountain_storm || 0) >= 50,
        effect: (g) => {
            g.flags._cd_mountain_storm = g.years;
            const qiGain = grantEventQi(g, 0.03);
            return formatQiGain(qiGain);
        }
    },

    // --- 14. Древний обелиск ---
    {
        id: "ancient_obelisk",
        text: "Письмена на обелиске давно стёрлись. Вы провели пальцем по гладкому камню. На каждом повороте кисть сама меняла нажим.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 9 && g.years - (g.flags._cd_ancient_obelisk || 0) >= 50,
        effect: (g) => {
            g.flags._cd_ancient_obelisk = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "Один знак вы так и не смогли закончить. Рука всякий раз останавливалась.";
        }
    },

    // --- 15. Храпящий старейшина ---
    {
        id: "snoring_elder",
        text: "Старейшина заснул посреди лекции о Неколебимой Воле. Ученики замерли. С задней скамьи донёсся смешок.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 7 && g.sect && g.years - (g.flags._cd_snoring_elder || 0) >= 50,
        effect: (g) => {
            g.flags._cd_snoring_elder = g.years;
            return "«А вот у тебя, — сказал старейшина, не открывая глаз, — пока колеблется».";
        }
    },

    // --- 16. Лепестки с неба ---
    {
        id: "petals_from_sky",
        text: "Посреди голой равнины с неба посыпались белые лепестки. Вы подставили ладони. Лепестки таяли ещё в воздухе.",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9 && g.years - (g.flags._cd_petals || 0) >= 50,
        effect: (g) => {
            g.flags._cd_petals = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "За воротом всё же нашёлся один.";
        }
    },

    // --- 17. Колокол в тумане ---
    {
        id: "bell_in_fog",
        text: "Из тумана донёсся удар колокола. Вы остановились в ожидании второго.",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9 && g.years - (g.flags._cd_bell_fog || 0) >= 50,
        effect: (g) => {
            g.flags._cd_bell_fog = g.years;
            return "К вечеру туман рассеялся. По обе стороны тропы до самого горизонта тянулись рисовые поля.";
        }
    },

    // --- 18. Отражение в озере ---
    {
        id: "lake_reflection",
        text: "Вы наклонились над озером. В отражении у вас на висках серебрилась седина. Вы коснулись волос.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.years - (g.flags._cd_lake_reflection || 0) >= 50,
        effect: (g) => {
            g.flags._cd_lake_reflection = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.03);
                return `Рука в воде не поднялась. ${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "Рука в воде не поднялась.";
        }
    },

    // --- 19. Упавший свиток ---
    {
        id: "fallen_scroll_soup",
        text: "Свиток упал с неба и развернулся у ваших ног. Золотой тушью, на тончайшем шёлке — рецепт супа из лотосовых корней.",
        type: "event",
        condition: (g) => g.realmIndex >= 4 && g.realmIndex <= 8 && g.years - (g.flags._cd_fallen_scroll_soup || 0) >= 50,
        effect: (g) => {
            const known = Number.isFinite(g.flags._cd_fallen_scroll_soup);
            g.flags._cd_fallen_scroll_soup = g.years;
            if (g.sect?.id === "moon_lake" && g.daoLevel >= 20) {
                return "Пока суп варился, под окном собралась очередь. Пришлось поверить на слово, что пахнет восхитительно.";
            }
            if (known) return "В этот раз на полях приписано мелким почерком «Солить в самом конце». Вы так и сделали. Стало лучше.";
            return "К вечеру вы выскребли котелок до блеска. На свитке расплылась тушь. Но этот суп вы запомните.";
        }
    },

    // --- 20. Два облака ---
    {
        id: "two_clouds",
        text: "Пастушок задрал голову. «Если два облака сойдутся, какое из них потом пойдёт дальше?»",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9 && g.years - (g.flags._cd_two_clouds || 0) >= 50,
        effect: (g) => {
            g.flags._cd_two_clouds = g.years;
            if (g.realmIndex >= 3 && g.sect) {
                const bonus = Math.floor(g.daoNeeded() * 0.02);
                return `За спором вы оба промокли до нитки. ${g.formatDaoGain(g.addDaoProgress(bonus))}`;
            }
            return "За спором вы оба промокли до нитки.";
        }
    }
);
