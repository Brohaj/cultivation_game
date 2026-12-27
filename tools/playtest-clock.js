// Время в VM измеряем в игровых миллисекундах. Ускорение меняет только
// реальное время ожидания. Границу года и порядок тиков определяет сама игра.
function createPlaytestClock(ctx, history) {
    const g = ctx.run('game');
    const intervals = g._getTimerIntervals(1);
    g._getTimerIntervals = () => intervals;
    const clock = ctx.run('playtestClock');
    function sync() {
        clock.now = (g.years + g.getYearTimerProgress()) * intervals.yearMs;
    }
    sync();

    // Событие может наступить между тиками. Разделяем прирост от практики,
    // возвращения из похода и встречи в порядке их фактического выполнения.
    let gains, tracker, beforePractice;
    function recordPractice() {
        gains.meditation += g.qi - beforePractice;
        if (g.equippedTechniques.length) history.record('training');
    }

    const passYear = g.passYear;
    g.passYear = function() {
        recordPractice();
        const trip = g.expedition, before = g.qi;
        passYear.call(g);
        if (trip) gains.expeditions += Math.max(0, g.qi - before);
        beforePractice = g.qi;
    };
    const triggerEvent = g.triggerEvent;
    g.triggerEvent = function() {
        recordPractice();
        tracker.observe();
        const before = g.qi;
        triggerEvent.call(g);
        gains.events += Math.max(0, g.qi - before);
        beforePractice = g.qi;
    };

    function advanceTo(time, qiGains, progress) {
        gains = qiGains;
        tracker = progress;
        beforePractice = g.qi;
        clock.now = time;
        g._advanceClock(false);
    }
    function advanceYear(qiGains, progress) {
        const year = g.years;
        advanceTo((year + 1) * intervals.yearMs, qiGains, progress);
        if (g.years !== year + 1) throw new Error('Сбой игровых часов в году ' + year);
    }
    function advanceSecond(qiGains, progress) {
        advanceTo(clock.now + 1000, qiGains, progress);
        // Между кликами бывают только тики. Их доход нужно зафиксировать
        // до следующей команды, даже если граница года ещё не наступила.
        recordPractice();
        progress.observe();
    }
    return { advanceYear, advanceSecond, sync };
}

module.exports = { createPlaytestClock };
