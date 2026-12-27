// Истории не меняют награды и не делают дополнительных бросков случайности.
// Нить одной жизни хранится только до следующего перерождения.
const LIFE_TRACES = {
    prisoner: "Вам снится дверь. Три удара, пауза. На этот раз стучат снаружи.",
    lotus: "Вам снится, что вы держите на ладони семечко. Сквозь тонкую кожицу светятся ветви Древа Дао.",
    true_name: "Ночью вы произнесли во сне чужое имя. Под окном тихо тявкнул лис.",
    gift: "Во сне вы снова оставляете камни на мокром уступе. Из-за водопада тянется рыжая лапа.",
    fight: "Во сне на вас бросаются сразу девять лисов. Рука помнит, у которого из них была тень.",
    escaped: "За шумом воды слышен скрип колёс. На этот раз вы замечаете лисьи следы у самого выхода.",
    waited: "Двенадцать лет у водопада уместились в одну ночь. Утром вам всё ещё слышен грохот воды.",
    letter: "Во сне кто-то старательно выводит кистью первое слово письма. «Наставник».",
    golem: "Вам снится треснувший нефрит на горной тропе. Из трещины уже тянется тонкий корень.",
    merchant: "Пахнет лекарственными травами. Пальцы сами вяжут на бечёвке две петли, один конец короче другого.",
    quiet: "Вам снится, что вы развязываете красную нить на старом свитке. Утром пальцы ещё помнят узел.",
};

function lifeTrace(flags) {
    if (flags.council_prisoner_freed) return "prisoner";
    if (flags.dao_tree_seed) return "lotus";
    if (flags.discipleLetterAuthorId) return "letter";
    if (["true_name", "gift", "fight", "escaped", "waited"].includes(flags.fox_caravan_outcome)) {
        return flags.fox_caravan_outcome;
    }
    if (flags.crane_passage === "destroyed") return "golem";
    if (flags.mortal_funeral_year != null) return "merchant";
    return "quiet";
}

function lifeOpeningLines(g) {
    if (!g.prestige.totalRebirths) return INTRO_LINES;
    const body = REBIRTH_BODIES.find(b => b.id === g.prestige.lastBody) || REBIRTH_BODIES[0];
    const previous = g.prestige.previousLife;
    const gap = previous && g.birthYear - previous.year;
    const lines = [gap > 0
        ? `Между жизнями — ${countedResource(gap, "years")}. ${g.getCurrentEra().name}. ${body.name}.`
        : `${g.getCurrentEra().name}. Новая жизнь · ${body.name}.`];
    lines.push(`Перед первым вдохом вам на миг открывается собственная судьба. ${body.opening}`);
    if (previous && Object.hasOwn(LIFE_TRACES, previous.trace)) lines.push(LIFE_TRACES[previous.trace]);
    if (g.realmIndex > 0) lines.push(`В этой жизни путь начинается со ступени «${REALMS[g.realmIndex].name}».`);
    return lines;
}

// Сохраняем именно увиденную строку. Ученик может уйти, а герой — сменить секту.
function ascensionKeepsake(g) {
    const name = g.flags.discipleLetterAuthorName;
    if (name) return `За пазухой шуршит старое письмо. «Наставник, поручение выполнено». Подпись — ${name}. Небо раскололось надвое, а клякса под последним знаком уцелела.`;
    if (g.flags.council_prisoner_freed) return "Три удара. Пауза. Три удара. Вы узнаёте стук из Запретного Архива. Теперь, когда дверь открыта, это всего лишь стук вашего сердца.";
    if (g.flags.fox_caravan_outcome === "true_name") return "Внизу, у Серебряного водопада, лис поднял морду к небу. Когда-то вы узнали его имя. Ветер приносит снизу ваше.";
    const details = {
        jade_purity: "Вода в чаше ещё хранит ваше отражение. Подул ветер. На миг вы снова увидели в ряби своё лицо и вспомнили имя.",
        crimson_flame: "Внизу звенят учебные клинки Ордена. По звуку вы узнаёте ошибку в третьем ударе и машинально поправляете хват.",
        moon_lake: "Снизу тянется тонкая струйка дыма. В печах Лунного Озера меняют травы. Вы по старой привычке считаете удары мехов.",
        abyss_cult: "В Культе вас учили класть ладонь на камень и ждать первого удара. Вы касаетесь скалы у дороги. Под пальцами бьётся только ваш пульс.",
        hidden_hermit: "Позади осталась чайная. За столиком у окна ещё колышется занавеска. Никто из гостей так и не заметил, в какой миг вы ушли.",
    };
    return details[g.sect?.id] || "На миг вспоминается утро в горах. Красная нить от старого свитка туго обмотана вокруг пальца.";
}

function recordBreakthroughScene(g) {
    const scene = window.v2GetBreakthroughLore(g.realmIndex, g.subLevel);
    if (!scene) return;
    if (scene.kind === "ascension") {
        if (g.prestige.firstAscension) {
            addLog("По ту сторону неба уже слышен знакомый счёт. Кто-то учит другого дышать.", "breakthrough");
            return;
        }
        g.prestige.firstAscension = {
            year: g.years, life: g.prestige.totalRebirths + 1, keepsake: ascensionKeepsake(g)
        };
        g.recordPersonalEvent("ascension", g.prestige.firstAscension.keepsake);
        addLog(`«${scene.title}». История первого вознесения сохранена в хронике.`, "breakthrough");
        return;
    }
    addLog(`${scene.title}. ${scene.text}`, "breakthrough");
}
