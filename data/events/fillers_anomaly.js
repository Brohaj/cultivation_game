// ============================================================
// EVENTS/FILLERS_ANOMALY.JS — Аномальные филлеры (реалм 5-10)
// Повторяемые, кулдаун 50 лет. Сюр, лёгкий хоррор, атмосфера
// ============================================================

EVENTS.push(
    // --- 21. Эхо без источника ---
    {
        id: "echo_without_source",
        text: "Вы услышали шаги позади. Остановились — шаги тоже. Повернулись — никого. Пошли дальше. Теперь шаги звучали впереди.",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 10 && g.years - (g.flags._cd_echo || 0) >= 50,
        effect: (g) => {
            g.flags._cd_echo = g.years;
            return "Вы ускорили шаг. Шаги впереди тоже.";
        }
    },

    // --- 22. Человек, который вас помнит ---
    {
        id: "man_who_remembers_you",
        text: "Незнакомец на улице окликнул вас по имени. Обнял как родного. «А я всё думал, кто из нас первым вернётся».",
        type: "event",
        condition: (g) => g.realmIndex >= 6 && g.realmIndex <= 10 && g.prestige.totalRebirths >= 1 && g.years - (g.flags._cd_remembers_you || 0) >= 50,
        effect: (g) => {
            g.flags._cd_remembers_you = g.years;
            return "Пока вы подбирали ответ, он затерялся в толпе.";
        }
    },

    // --- 23. Река течёт вверх ---
    {
        id: "river_flows_upstream",
        text: "Вода в реке потекла вверх по склону. Перевозчик спокойно налёг на шест.",
        type: "event",
        condition: (g) => g.realmIndex >= 7 && g.realmIndex <= 10 && g.years - (g.flags._cd_river_upstream || 0) >= 50,
        effect: (g) => {
            g.flags._cd_river_upstream = g.years;
            const qiGain = grantEventQi(g, 0.03);
            return `«К истоку, почтенный? По течению дешевле». ${formatQiGain(qiGain)}`;
        }
    },

    // --- 24. Тень отстаёт ---
    {
        id: "shadow_lagging",
        text: "Вы остановились. Тень сделала ещё шаг и только потом замерла.",
        type: "event",
        condition: (g) => g.realmIndex >= 6 && g.realmIndex <= 9 && g.years - (g.flags._cd_shadow || 0) >= 50,
        effect: (g) => {
            g.flags._cd_shadow = g.years;
            if (g.sect?.id === "abyss_cult" && g.daoLevel >= 16) {
                return "Вы заметили меч в руке вернувшейся тени. Ваша ладонь была пуста.";
            }
            return "На обратном пути вы старались ступать в ногу с ней.";
        }
    },

    // --- 25. Незаконченная мысль ---
    {
        id: "unfinished_sentence",
        text: "«Если всё это правда, тогда…» Вы потянулись за кистью. Пока растирали тушь, мысль ускользнула.",
        type: "event",
        condition: (g) => g.realmIndex >= 5 && g.realmIndex <= 9 && g.years - (g.flags._cd_unfinished || 0) >= 50,
        effect: (g) => {
            g.flags._cd_unfinished = g.years;
            return "На столе сохли несколько листов. На каждом — начало той же фразы.";
        }
    },

    // --- 26. Дверь в никуда ---
    {
        id: "door_in_nowhere",
        text: "Посреди пустого поля стояла приоткрытая дверь. Вы обошли её кругом. С обеих сторон был виден один и тот же тёмный коридор.",
        type: "event",
        condition: (g) => g.realmIndex >= 7 && g.realmIndex <= 10 && g.years - (g.flags._cd_door || 0) >= 50,
        effect: (g) => {
            g.flags._cd_door = g.years;
            return "Когда вы отошли, с той стороны задвинули засов.";
        }
    },

    // --- 27. Голос вашим голосом ---
    {
        id: "voice_with_your_voice",
        text: "Вы услышали собственный голос. Он считал ваши вдохи. На четвёртом вы задержали дыхание.",
        type: "event",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 10 && g.years - (g.flags._cd_voice || 0) >= 50,
        effect: (g) => {
            g.flags._cd_voice = g.years;
            const qiGain = grantEventQi(g, 0.02);
            return `«Пять». ${formatQiGain(qiGain)}`;
        }
    },

    // --- 28. Люди, которые вас не видят ---
    {
        id: "people_who_dont_see_you",
        text: "На шумной улице вы остановились прямо перед носильщиком. Он прошёл сквозь вас. Следом проплыли носилки.",
        type: "event",
        condition: (g) => g.realmIndex >= 6 && g.realmIndex <= 10 && g.years - (g.flags._cd_invisible || 0) >= 50,
        effect: (g) => {
            g.flags._cd_invisible = g.years;
            return "Из-за полога высунулась девочка. Она видела вас и помахала рукой.";
        }
    },

    // --- 29. Небо слишком близко ---
    {
        id: "sky_too_close",
        text: "Небо опустилось так низко, что вы невольно пригнули голову. По дороге навстречу шёл старик с хворостом.",
        type: "event",
        condition: (g) => g.realmIndex >= 7 && g.realmIndex <= 10 && g.years - (g.flags._cd_sky_close || 0) >= 50,
        effect: (g) => {
            g.flags._cd_sky_close = g.years;
            return "На концах верхних веток зацепилось облако.";
        }
    },

    // --- 30. Чужая память ---
    {
        id: "memory_that_isnt_yours",
        text: "Вы помните дом, в котором никогда не бывали. Помните, как жарко там летом и куда нужно нажать, чтобы открылась калитка.",
        type: "event",
        condition: (g) => g.realmIndex >= 8 && g.realmIndex <= 10 && g.prestige.totalRebirths >= 1 && g.years - (g.flags._cd_false_memory || 0) >= 50,
        effect: (g) => {
            g.flags._cd_false_memory = g.years;
            return "Больше всего вам хочется узнать, кто же остался за калиткой.";
        }
    }
);
