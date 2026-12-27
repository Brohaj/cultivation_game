// Из запаса и каждой составляющей дохода можно открыть свою статью в новой вкладке.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const file = name => pathToFileURL(path.resolve(__dirname, '..', name)).href;

(async () => {
    const browser = await chromium.launch();
    try {
        const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
        context.setDefaultTimeout(5000);
        const errors = [];
        context.on('page', tab => tab.on('pageerror', err => errors.push(err.message)));
        const page = await context.newPage();
        const time = new Date('2026-01-01T00:00:00Z');
        await page.clock.install({ time });
        await page.clock.pauseAt(time);
        await page.goto(file('index.html'));
        await page.locator('#btn-accept-root').click();
        await page.clock.runFor(1);
        await page.evaluate(() => {
            game.stop();
            Object.assign(game, { pills: 3, daoEssence: 7, artifactDust: 12, daoScrolls: 2,
                refinedPills: 2, spiritualPills: 1, heavenlyPills: 1 });
            updateUI();
        });
        const tip = page.locator('#v2-floating-tooltip');
        async function checkArticle(row, key, heading) {
            await page.mouse.move(2, 2);
            assert.ok(await row.isVisible(), heading);
            await row.hover();
            await page.clock.runFor(750);
            const hash = '#resources/' + key;
            const link = tip.locator('a[href="wiki.html' + hash + '"]');
            await link.waitFor({ state: 'visible' });
            assert.ok((await link.innerText()).includes(heading), heading);
            assert.equal(await link.getAttribute('target'), '_blank');
            assert.match(await link.getAttribute('rel'), /\bnoopener\b/);
            const [article] = await Promise.all([page.waitForEvent('popup'), link.click()]);
            await article.waitForURL(file('wiki.html') + hash);
            assert.equal(await article.locator('#reading h1').innerText(), heading);
            assert.equal(await article.evaluate(() => window.opener), null);
            await article.close();
            await page.bringToFront();
            await page.keyboard.press('Escape');
            assert.equal(await tip.isVisible(), false);
        }

        for (const [key, name] of [
            ['pills', 'Пилюли'], ['essence', 'Эссенция'],
            ['dust', 'Пыль артефактов'], ['scrolls', 'Свитки заточки']
        ]) {
            await checkArticle(page.locator('#' + key + '-row'), key, name);
        }
        console.log('PASS Четыре строки запасов открывают статьи о соответствующих ресурсах');
        for (const [key, name] of [
            ['refined', 'Очищенные пилюли'], ['spiritual', 'Духовные пилюли'], ['heavenly', 'Небесные пилюли']
        ]) await checkArticle(page.locator('#v2-' + key + '-stock-row'), key, name);

        const stones = page.locator('.stat-with-tip:has(#tip-stones)');
        for (const [key, name] of [
            ['realm-0', 'Смертный'], ['meditation', 'Медитация'], ['income', 'Личный доход']
        ]) {
            await checkArticle(stones, key, name);
        }
        await page.evaluate(() => {
            game.realmIndex = 3;
            game.joinSect('jade_purity');
            game.currentActivity = 'dao';
            updateUI();
        });
        for (const [key, name] of [
            ['realm-3', 'Золотое Ядро'], ['spirit', 'Развитие духа'], ['stipend', 'Стипендия секты']
        ]) await checkArticle(stones, key, name);
        await page.evaluate(() => {
            game.prestige.totalRebirths = 1;
            game.checkMilestones();
            switchTab('milestones');
        });
        const reborn = page.locator('.mile-item.achieved').filter({ hasText: 'Перерождённый' });
        assert.equal(await reborn.locator('.mile-icon').innerText(), '★');
        assert.deepEqual(errors, []);
        console.log('PASS Доход от ступени, медитации и общий личный доход ведут к разным статьям');
    } finally {
        await browser.close();
    }
})().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
