// ============================================================
// EVENTS/ARTIFACT_FIND.JS — Артефакты для новой жизни
// Если у игрока нет экипированных артефактов (realm 1+, первые 200 лет)
// Один эвент на слот, разный флейвор
// ============================================================

EVENTS.push(
    {
        id: "find_weapon",
        text: "В расщелине скалы что-то блеснуло. Вы протянули руку и нащупали старое оружие. Камень вокруг обледенел, а ладони стало тепло.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.characterAge() <= 200 && !g.equippedArtifacts.weapon && !g.flags.found_weapon && g.hasArtifactSpace(),
        effect: (g) => {
            const art = g.generateArtifact(null, "weapon");
            if (art && g.addArtifact(art)) {
                g.flags.found_weapon = true;
                g.equipArtifact(art.id);
                return "Вам почти не пришлось менять хват.";
            }
            return "Стоило потянуть, и оружие раскрошилось в пальцах.";
        }
    },
    {
        id: "find_armor",
        text: "Корни мёртвого дерева обвили дорожный сундук. Под истлевшей крышкой лежала броня. Внутри ещё держался запах камфоры.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.characterAge() <= 200 && !g.equippedArtifacts.armor && !g.flags.found_armor && g.hasArtifactSpace(),
        effect: (g) => {
            const art = g.generateArtifact(null, "armor");
            if (art && g.addArtifact(art)) {
                g.flags.found_armor = true;
                g.equipArtifact(art.id);
                return "В плечах сперва было тесно. С первым вдохом броня села по мерке.";
            }
            return "На воздухе находка рассыпалась в пыль.";
        }
    },
    {
        id: "find_accessory",
        text: "В ручье между двумя камнями застряло украшение. Каждый раз, когда билось ваше сердце, вода над ним расходилась кругами.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.characterAge() <= 200 && !g.equippedArtifacts.accessory && !g.flags.found_accessory && g.hasArtifactSpace(),
        effect: (g) => {
            const art = g.generateArtifact(null, "accessory");
            if (art && g.addArtifact(art)) {
                g.flags.found_accessory = true;
                g.equipArtifact(art.id);
                return "Вы пошли дальше. Круги ещё долго бежали по воде.";
            }
            return "Течение унесло находку.";
        }
    },
    {
        id: "find_treasure",
        text: "Под корнями старого дуба что-то тихонько гудело. Вы разгребли землю и достали свёрток. Через ветхий шёлк пробивался свет.",
        type: "reward",
        condition: (g) => g.realmIndex >= 1 && g.characterAge() <= 200 && !g.equippedArtifacts.treasure && !g.flags.found_treasure && g.hasArtifactSpace(),
        effect: (g) => {
            const art = g.generateArtifact(null, "treasure");
            if (art && g.addArtifact(art)) {
                g.flags.found_treasure = true;
                g.equipArtifact(art.id);
                return "На одном из лоскутов уцелел вышитый наказ. «Передай тому, кто услышит».";
            }
            return "Гул умолк. На ладонях осталась горстка пыли.";
        }
    }
);
