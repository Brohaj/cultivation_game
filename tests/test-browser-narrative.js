// Одна биография в отдельном профиле Chromium. Пропускаем только годы накопления.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const log = page.locator('#event-log');
        const accept = page.locator('#btn-accept-root');
        const toggle = page.locator('#ascension-toggle');
        const story = page.locator('#ascension-story');
        async function expectStory(open) {
            await toggle.waitFor({ state: 'visible' });
            await story.waitFor({ state: open ? 'visible' : 'hidden' });
            assert.equal(await toggle.getAttribute('aria-expanded'), String(open));
        }

        await accept.click();
        await page.locator('#intro-modal button').click();
        await page.evaluate(() => game.stop());
        assert.match(await log.innerText(), /в дупле старого дерева[\s\S]*впервые ощутили ци[\s\S]*духовный корень[\s\S]*Изучена техника/i);
        assert.equal(await toggle.isVisible(), false);
        assert.equal(await page.locator('#read-ascension').isVisible(), false);
        console.log('PASS Первая жизнь начинается со свитка, корень и техника остаются в хронике');

        await page.evaluate(() => {
            game.realmIndex = 5; game.subLevel = 1; game._maxRealmThisLife = 5; game.years = 250;
            game.milestones.push('win_combat'); game.flags.fox_caravan_outcome = 'true_name';
            game.checkMilestones(); showRebirthModal(false);
        });
        await page.locator('.body-card[onclick*="wanderer_disciple"] .body-name').click();
        assert.equal(await page.evaluate(() => game.pendingRebirth.bodyId), 'wanderer_disciple');
        await page.locator('.btn-rebirth-go').click();
        await page.locator('.root-card[onclick*="\'common\'"]').click();
        await accept.click();
        await page.evaluate(() => game.stop());
        assert.equal(await page.locator('#intro-modal').isVisible(), false);
        const nextLife = await log.innerText();
        assert.match(nextLife, /Ученик Бродячего Мастера[\s\S]*Учитель всегда шёл[\s\S]*тявкнул лис[\s\S]*духовный корень/i);
        assert.doesNotMatch(nextLife, /в дупле старого дерева|путь без учителя|впервые ощутили ци/i);
        console.log('PASS Ученик Бродячего Мастера помнит лиса прошлой жизни');

        await page.evaluate(() => {
            game.stop(); game.realmIndex = 9; game.subLevel = 4; game.years = 999;
            game.prestige.totalRebirths = 2; game.prestige.qualifiedRebirths = 2; game.prestige.karma = 80;
            game.joinSect('jade_purity'); game.daoLevel = 28; game.qi = game.qiNeeded();
            game.flags.discipleLetterAuthorName = 'Ли Юнь'; Math.random = () => .01; updateUI();
        });
        await page.locator('#btn-breakthrough').click();
        assert.deepEqual(await page.evaluate(() => [game.realmIndex, game.subLevel]), [10, 1]);
        await expectStory(true);
        const scene = await story.innerText();
        assert.match(scene, /Год мира 999 · Жизнь 3[\s\S]*Незнакомое утро[\s\S]*Ли Юнь[\s\S]*ребёнок[\s\S]*Конец демоверсии/i);
        assert.equal(await log.locator('.log-entry').filter({ hasText: 'Небо распахнулось' }).count(), 1);
        assert.doesNotMatch(await log.innerText(), /ребёнок с вязанкой хвороста|Подпись — Ли Юнь/);
        await toggle.click();
        await expectStory(false);
        await toggle.click();
        await expectStory(true);
        console.log('PASS Первое вознесение открывает письмо ученика. Запись можно свернуть и перечитать');

        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await expectStory(false);
        await page.locator('#read-ascension').click();
        await expectStory(true);
        assert.ok(await toggle.evaluate(el => el === document.activeElement && el.getBoundingClientRect().top >= 0
            && el.getBoundingClientRect().bottom <= innerHeight));
        assert.equal(await story.innerText(), scene);
        const note = story.locator('.ascension-note');
        await note.scrollIntoViewIfNeeded();
        assert.ok(await note.evaluate(el => {
            const box = el.getBoundingClientRect();
            const panel = el.closest('#first-ascension');
            return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight + 1
                && box.bottom <= panel.getBoundingClientRect().bottom + 1
                && box.top >= document.querySelector('#ascension-toggle').getBoundingClientRect().bottom - 1
                && panel.scrollWidth <= panel.clientWidth;
        }), 'Последнюю строку видно на телефоне без горизонтальной прокрутки');
        await toggle.click();
        await expectStory(false);
        assert.deepEqual(errors, []);
        console.log('PASS После перезагрузки на ширине 390 px сохранённая сцена читается до последней строки');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
