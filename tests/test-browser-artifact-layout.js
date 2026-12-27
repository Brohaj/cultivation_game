// Центры проверяем по видимому тексту, а не только по ширине его ячейки.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const save = require('../test-fixtures/player-report-v14.json');
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function checkInventory(page) {
    const report = await page.evaluate(() => {
        const all = selector => [...document.querySelectorAll('#artifacts-list ' + selector)];
        const mid = rect => (rect.left + rect.right) / 2;
        const offset = (text, parent) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return Math.abs(mid(range.getBoundingClientRect()) - mid(parent.getBoundingClientRect()));
        };
        const rows = all('.artifact-row');
        const panel = document.querySelector('.v2-artifact-forge');
        const clipped = all('.artifact-row, .artifact-name, .artrow-name, .artrow-effects, .artrow-meta, .forge-top, .v2-artifact-forge, .currency-row')
            .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
        const columns = ['.artrow-name', '.artrow-tier', '.artrow-state'].map(selector =>
            all(selector).filter(el => el.clientWidth).map(el => el.getBoundingClientRect().left));
        return {
            clipped, columns,
            bonuses: rows.map(row => offset(row.querySelector('.artrow-effects'), row)),
            selected: all('.forge-effect').map(el => offset(el, panel)),
            pageOverflow: document.documentElement.scrollWidth - innerWidth
        };
    });
    assert.deepEqual(report.clipped, []);
    assert.ok(report.pageOverflow <= 1);
    for (const column of report.columns) assert.ok(Math.max(...column) - Math.min(...column) <= 1, column.join(', '));
    for (const x of [...report.bonuses, ...report.selected]) assert.ok(x <= 1.5, 'Бонус смещён на ' + x + 'px');
}

async function checkLayout(browser, layout) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(data => localStorage.setItem('cultivation_game_prototype_save', JSON.stringify(data)), save);
    await page.goto(index + '?layout=' + layout);
    await page.evaluate(() => {
        game.stop();
        document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
        switchTab('artifacts');
        updateUI();
    });
    assert.equal(await page.locator('body').getAttribute('data-layout'), layout === 'classic' ? null : layout);
    const rows = page.locator('.artifact-row');
    assert.equal(await rows.count(), save.artifacts.length);
    const positions = () => page.evaluate(() =>
        ['.forge-tier', '.forge-actions', '.enhance-chance', '.btn-enhance'].map(selector =>
            document.querySelector(selector).getBoundingClientRect().top));
    const baseline = await positions();
    const stable = async () => (await positions()).forEach((value, i) =>
        assert.ok(Math.abs(value - baseline[i]) <= 1, layout + ' — смещение ' + (value - baseline[i]) + 'px'));
    await checkInventory(page);
    const scrollButton = page.locator('.v2-artifact-currencies .btn-scroll');
    const original = await scrollButton.boundingBox();
    await page.evaluate(() => {
        game.enhanceFailstacks = 5;
        game.scrollFailstacksApplied = 2;
        const item = game.generateArtifact('divine', 'armor');
        Object.assign(item, { id: 'long_armor', enhance: 9, name: 'Трансцендентный Нагрудник Изгнания',
            effects: { demonReduction: 31.2, qiRetention: 1.6 } });
        game.artifacts.push(item);
        renderArtifacts();
    });
    assert.deepEqual(await scrollButton.boundingBox(), original);
    for (const index of [1, 4, save.artifacts.length]) {
        const target = rows.nth(index);
        await target.hover();
        await stable();
        await target.click();
        await page.waitForFunction(i => document.querySelectorAll('.artifact-row')[i].getAttribute('aria-pressed') === 'true', index);
        await stable();
        await checkInventory(page);
    }
    assert.equal(await page.locator('.forge-effect').count(), 2);
    await page.evaluate(() => {
        while (game.artifacts.length < 35) game.artifacts.push(game.generateArtifact('uncommon', 'weapon'));
        renderArtifacts();
    });
    const list = page.locator('.artifact-inv-list');
    const top = await list.evaluate(el => { el.scrollTop = 320; return el.scrollTop; });
    assert.ok(top > 0, 'Длинная сумка прокручивается');
    await page.evaluate(() => updateUI());
    assert.equal(await list.evaluate(el => el.scrollTop), top);
    await stable();
    await page.evaluate(() => {
        game.daoScrolls = game.scrollFailstacksApplied = game.enhanceFailstacks = 0;
        renderArtifacts();
    });
    const withoutScroll = await positions();
    await page.evaluate(() => { game.enhanceFailstacks = 1; renderArtifacts(); });
    assert.ok(await page.locator('#v2-artifact-fail-bonus').isVisible());
    assert.deepEqual(await positions(), withoutScroll);

    for (const [width, height] of [[1920, 1080], [1024, 720], [390, 844], [320, 640]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await checkInventory(page);
        if (width < 400) {
            const forge = page.locator('.v2-artifact-forge');
            await forge.evaluate(el => { el.scrollTop = el.scrollHeight; });
            const target = page.locator('.artifact-row[aria-pressed="false"]').last();
            const id = await target.getAttribute('id');
            await target.click();
            await page.waitForFunction(id => document.getElementById(id)?.getAttribute('aria-pressed') === 'true', id);
            assert.equal(await forge.evaluate(el => el.scrollTop), 0);
            await checkInventory(page);
        }
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS ' + layout + ' — центр бонусов, колонки, выбор предмета, прокрутка и узкие экраны');
}

(async () => {
    const browser = await chromium.launch();
    try {
        for (const layout of ['jade', 'moon', 'classic']) await checkLayout(browser, layout);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
