// Один выбор при встрече. Отказ не позволяет вернуться к предложению позже в той же жизни.
function decideDemon(g, policy, accepted) {
    if (policy === 'devour') return 'devoured';
    const fatal = g.characterAge() >= g.getDemonSetback().maxAge;
    if (policy === 'always' || (policy === 'once' && !accepted) ||
        (policy === 'eight' && g.realmIndex >= 8) || (policy === 'nine' && g.realmIndex >= 9) ||
        (policy === 'lethal' && fatal) || (policy === 'adaptive' && (fatal || g.realmIndex >= 8))) {
        return g.getMirrorSect() === 'abyss_cult' ? 'devoured' : 'accepted';
    }
    if (policy === 'adaptive') {
        const preview = Object.create(g);
        preview.flags = { ...g.flags, abyssDemonChoice: 'devoured' };
        if (preview.maxAge() - g.characterAge() >= 500) return 'devoured';
    }
    return 'suppressed';
}

function createSoulPlan(g, { demonPolicy, soulPath }) {
    let accepted = g.isSoulTainted() || g.flags.abyssDemonChoice === 'accepted';
    let start, stats;
    function begin() {
        start = g.years;
        stats = { startedTainted: g.isSoulTainted(), choice: null, cleansing: null };
    }
    const moment = () => ({ year: g.years, stage: g.realmIndex + '.' + g.subLevel });
    function resolve(tracker) {
        const realm = g.realmIndex, sub = g.subLevel;
        const action = decideDemon(g, demonPolicy, accepted);
        stats.choice = { ...moment(), action };
        if (action === 'accepted') accepted = true;
        try {
            return g.resolveAbyssChoice(action);
        } finally {
            // Секунда после ответа может сразу закончить жизнь.
            if (g.flags.abyssDemonChoice === 'suppressed') tracker.suppress(realm, sub);
        }
    }
    function tryCleanse(method, action) {
        const event = { ...moment(), method };
        try {
            return action();
        } finally {
            if (!g.isSoulTainted()) stats.cleansing = event;
        }
    }
    const moon = () => soulPath === 'moon' && g.sect?.id === 'moon_lake' && g.isSoulTainted();
    function cleanse(gear) {
        if (!g.isSoulTainted() || g.isTravelBusy() || soulPath === 'ignore' || soulPath === 'altar') return;
        const options = g.getSoulCleansing();
        if ((soulPath === 'fast' || soulPath === 'karma') && options.karma.ready) {
            tryCleanse('karma', () => g.cleanseSoul('karma'));
        } else if (moon() && options.moon.ready) {
            tryCleanse('moon', () => g.cleanseSoul('moon'));
        } else if ((soulPath === 'fast' || soulPath === 'fight') && g.qi >= g.qiNeeded() &&
            gear.previewCombat().getSoulCleansing().fight.ready) {
            gear.equip('combat');
            tryCleanse('fight', () => g.cleanseSoul('fight'));
        }
    }
    function altar() {
        // Первая реплика при успехе очищает душу автоматически.
        if (soulPath !== 'fast' && soulPath !== 'altar') return g.chooseAdventureOption(0, 1);
        return tryCleanse('altar', () => g.chooseAdventureOption(0, 0));
    }
    function karmaReserve() {
        if (!g.isSoulTainted()) return 0;
        const { cost } = g.getSoulCleansing().karma;
        return soulPath === 'karma' || (soulPath === 'fast' && g.prestige.karma >= cost) ? cost : 0;
    }
    function finish(reason) {
        const closing = reason === 'death' || reason === 'retire';
        const years = stats.startedTainted ? (stats.cleansing?.year ?? g.years) - start : 0;
        return { ...stats, taintedYears: years, endsTainted: g.isSoulTainted() || (closing && g.willTaintSoul()) };
    }
    return { begin, resolve, cleanse, moon, altar, karmaReserve, finish };
}

function summarizeSoul(lives) {
    const records = lives.map(life => life.soul);
    return {
        offers: records.filter(s => s.choice).length,
        accepted: records.filter(s => s.choice?.action === 'accepted').length,
        taintedRuns: Number(records.some(s => s.startedTainted || s.endsTainted)),
        cleansed: records.filter(s => s.cleansing).length,
        taintedYears: records.reduce((sum, s) => sum + s.taintedYears, 0),
        endsTainted: Number(records.at(-1).endsTainted)
    };
}

module.exports = { createSoulPlan, decideDemon, summarizeSoul };
