// Передача управления от бота игроку в отдельном временном профиле Chromium.
const assert = require('node:assert/strict');
const { runPlaytest } = require('../tools/playtest');
const { openPlaytest } = require('../tools/open-playtest');

(async () => {
    const { result, snapshot } = runPlaytest({ target: '3.1', ready: true });
    assert.equal(result.reached, true);
    const { browser, page } = await openPlaytest(snapshot, { headless: true });
    try {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(5000);
        const pause = page.locator('#btn-pause');
        const attempt = page.locator('#btn-breakthrough');
        const progress = () => page.evaluate(() => ({
            paused: game._paused,
            running: !!(game.tickTimer || game.yearTimer || game.eventTimer),
            realm: game.realmIndex, sub: game.subLevel, wins: game.totalBreakthroughs,
            years: game.years, qi: game.qi, dao: game.daoLevel, activityXP: game.activityXP
        }));

        const initial = await progress();
        assert.deepEqual(initial, {
            paused: true, running: false, realm: 3, sub: 1, wins: snapshot.totalBreakthroughs,
            years: snapshot.years, qi: snapshot.qi, dao: snapshot.daoLevel, activityXP: snapshot.activityXP
        });
        assert.match(await pause.innerText(), /Продолжить/);
        assert.equal(await attempt.isEnabled(), true);
        const now = Date.now();
        await page.clock.install({ time: now });
        await page.clock.pauseAt(now + 1000);
        await page.clock.runFor(6000);
        assert.deepEqual(await progress(), initial);
        console.log('PASS Бот передаёт готовый прорыв на паузе, годы и опыт не идут');

        // Фиксируем только исход броска. Продолжение и прорыв выполняются кнопками игры.
        await page.evaluate(() => { Math.random = () => .001; });
        await pause.click();
        await attempt.click();
        await page.clock.runFor(1000);
        const active = await progress();
        assert.equal(active.paused, false);
        assert.equal(active.running, true);
        assert.equal(active.sub, 2);
        assert.equal(active.wins, initial.wins + 1);
        assert.notDeepEqual(active.activityXP, initial.activityXP);
        console.log('PASS После продолжения идёт тренировка и доступен ручной прорыв');

        await pause.click();
        const saved = await progress();
        assert.equal(saved.paused, true);
        assert.equal(saved.running, false);
        await page.reload();
        await page.clock.runFor(6000);
        assert.deepEqual(await progress(), saved);
        assert.match(await pause.innerText(), /Продолжить/);
        assert.deepEqual(errors, []);
        console.log('PASS После F5 сохраняются пауза и прорыв игрока, исходная точка бота не подставляется повторно');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
