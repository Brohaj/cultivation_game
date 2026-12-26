// Проверка распределения встреч на одном заданном маршруте. Экономику проверяет simulate-balance.
const { createContext } = require('../tests/test-support');

function simulateMeetings(seed, baseline = false) {
    const ctx = createContext();
    const g = ctx.run('game');
    const events = ctx.run('EVENTS');
    const adventures = ctx.run('ADVENTURES');
    const math = ctx.run('Math');
    math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    if (baseline) {
        // У каждой встречи был единичный вес, а первая встреча ждала 100-го мирового года.
        for (const e of events) {
            if (['zhou_wei_caravan', 'merchant_caravan_news', 'fox_demon_echo'].includes(e.id)) delete e.weight;
            if (e.id === 'zhou_wei_caravan') {
                const available = e.condition;
                e.condition = game => game.years >= 100 && available(game);
            }
        }
    }

    const { yearMs, eventMs } = g._getTimerIntervals(1);
    const interval = eventMs / yearMs;
    const result = { earlyZhou: false, fox150: false, zhou150: false, recipe: false };
    let caravanYear;
    // Расписание прорывов фиксировано. Слухи, выбор встреч, цепочки и их эффекты берём из игры.
    g.selectSpiritualRoot('common');
    const route = [16, 25, 40, 85, 155, 230, 315, 405, 525, 615, 705];
    while (g.years < route.at(-1)) {
        g.passYear();
        if (g.gameOver) throw new Error('Герой не дожил до следующей встречи');
        const year = g.years;
        if (route.includes(year)) {
            g.realmIndex = route.indexOf(year);
            g.strength = g.spirit = 10 * g.realmIndex;
            if (g.realmIndex === 3) {
                g.milestones.push('ten_breakthroughs');
                if (!g.joinSect('moon_lake')) throw new Error('Вступить в секту не удалось');
            }
            if (g.sect) g.daoLevel = Math.max(g.daoLevel, 4 * (g.realmIndex - 3));
        }
        if (g.realmIndex === 10) break;
        const rumor = g.adventureRumors.find(r => !r.id.startsWith('ascend'));
        if (rumor) g.acceptAdventure(rumor.id);
        const adventure = g.activeAdventures[0];
        if (adventure?.awaitingChoice) {
            const step = adventures.find(a => a.id === adventure.id).steps[adventure.currentStep];
            step.choices.some((_, i) => g.chooseAdventureOption(0, i));
        }
        if (!caravanYear && g.completedAdventures.includes('lost_caravan')) caravanYear = year;
        if (year % interval === 0) g.triggerEvent();
        if (year < 100 && g.flags.zhou_wei_seen) result.earlyZhou = true;
        if (caravanYear && year - caravanYear <= 150) {
            if (g.flags.fox_echo) result.fox150 = true;
            if (g.flags.zhou_wei_returned) result.zhou150 = true;
        }
        if (g.daoLevel < 20 && Number.isFinite(g.flags._cd_fallen_scroll_soup)) result.recipe = true;
    }
    result.caravan = !!caravanYear;
    result.fox = !!g.flags.fox_echo;
    result.zhou = !!g.flags.zhou_wei_returned;
    result.both = result.fox && result.zhou;
    result.knot = !!g.flags.apothecary_knot;
    result.funeral = g.flags.mortal_funeral_year != null;
    result.descendant = !!g.flags.apothecary_returned;
    result.sunsAvailable = events.find(e => e.id === 'celestial_phenomenon').condition(g);

    g.rebirth('peasant', false);
    g.selectSpiritualRoot('common');
    for (let elapsed = 1; elapsed <= 150; elapsed++) {
        g.realmIndex = elapsed < 30 ? 1 : elapsed < 90 ? 2 : 3;
        g.passYear();
        if (g.gameOver) throw new Error('Вторая жизнь оборвалась раньше 150 лет');
        if (elapsed % interval === 0) g.triggerEvent();
    }
    result.tree = !!g.flags.rebirth_dejavu;
    return result;
}

function compare(count) {
    const totals = [true, false].map(baseline => {
        const sums = {};
        for (let i = 0; i < count; i++) {
            const result = simulateMeetings(Math.imul(i + 1, 0x9e3779b1) >>> 0, baseline);
            for (const [k, v] of Object.entries(result)) sums[k] = (sums[k] || 0) + Number(v);
        }
        return sums;
    });
    const [before, after] = totals;
    const rows = {};
    for (const key of Object.keys(before)) {
        const ratio = values => {
            const base = ['fox150', 'zhou150', 'fox', 'zhou', 'both'].includes(key) ? values.caravan : count;
            return base ? values[key] + '/' + base + ' (' + (100 * values[key] / base).toFixed(1) + '%)' : '—';
        };
        rows[key] = { 'До': ratio(before), 'После': ratio(after) };
    }
    console.table(rows);
}

if (require.main === module) {
    const count = Number(process.argv[2] || 128);
    if (!Number.isSafeInteger(count) || count < 1) throw new Error('Нужно целое число прогонов больше нуля');
    compare(count);
}
