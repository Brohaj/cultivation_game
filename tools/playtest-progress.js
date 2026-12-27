// Один экземпляр на жизнь. Время считаем в годах мира без промежутка между жизнями.
function createProgressTracker(g, eligible) {
    const stages = {};
    const recoveries = [];
    // После отката на пути назад можно провалиться и на более ранних ступенях.
    // На каждой ступени новый бросок завершает предыдущее наблюдение за ней.
    const pending = new Map();

    function stage(key) {
        return stages[key] ??= {
            years: 0, waitingQi: 0, waitingDao: 0,
            waitingQiOnly: 0, waitingDaoOnly: 0, waitingBoth: 0, waitingNeither: 0,
            attempts: 0, setbacks: 0, realmsLost: 0
        };
    }

    function observe() {
        if (!pending.size) return;
        const recovery = pending.get(g.realmIndex + '.' + g.subLevel);
        if (recovery?.yearsToReady === null && eligible()) {
            recovery.yearsToReady = g.years - recovery.year;
        }
    }

    function year() {
        const current = stage(g.realmIndex + '.' + g.subLevel);
        const qi = g.qi < g.qiNeeded();
        const dao = g.daoLevel < g.getRequiredDaoLevel();
        current.years++;
        if (qi) current.waitingQi++;
        if (dao) current.waitingDao++;
        // Здесь считаются только шкалы. Даже при двух полных шкалах возможен Барьер.
        if (qi && dao) current.waitingBoth++;
        else if (qi) current.waitingQiOnly++;
        else if (dao) current.waitingDaoOnly++;
        else current.waitingNeither++;
    }

    function attempt(realm, sub, outcome) {
        if (outcome === 'none' || outcome === 'blocked') return;
        const key = realm + '.' + sub;
        const current = stage(key);
        current.attempts++;
        const previous = pending.get(key);
        if (previous) {
            const elapsed = g.years - previous.year;
            // Пилюля и бросок могут произойти в одном действии, до следующего observe().
            previous.yearsToReady ??= elapsed;
            previous.yearsToRetry = elapsed;
            previous.observedYears = elapsed;
            pending.delete(key);
        }
        if (outcome !== 'fail' && outcome !== 'demon' && outcome !== 'abyssChoice') return;
        const realmsLost = outcome === 'demon' ? realm - g.realmIndex : 0;
        if (outcome === 'demon') {
            current.setbacks++;
            current.realmsLost += realmsLost;
        }
        const recovery = {
            stage: key, year: g.years, outcome, realmsLost,
            yearsToReady: null, yearsToRetry: null, observedYears: null, interruptedBy: null
        };
        recoveries.push(recovery);
        pending.set(key, recovery);
    }

    // У отказа бросок уже записан как abyssChoice. Сам откат происходит при ответе.
    function suppress(realm, sub) {
        const key = realm + '.' + sub;
        const recovery = pending.get(key);
        if (recovery?.outcome !== 'abyssChoice') return;
        recovery.outcome = 'demon';
        recovery.realmsLost = realm - g.realmIndex;
        stage(key).setbacks++;
        stage(key).realmsLost += recovery.realmsLost;
    }

    function finish(reason) {
        observe();
        for (const recovery of pending.values()) {
            recovery.observedYears = g.years - recovery.year;
            recovery.interruptedBy = reason;
        }
        return { stages, recoveries };
    }

    return { observe, year, attempt, suppress, finish };
}

module.exports = { createProgressTracker };
