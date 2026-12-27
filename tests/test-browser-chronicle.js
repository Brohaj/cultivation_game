// Изолированная страница, настоящие лента, книга и сохранение в localStorage.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        await page.locator('#btn-accept-root').click();
        const open = page.locator('#btn-findings');
        const close = page.locator('#lore-close');
        const chapter = name => page.locator('#lore-book [data-region="' + name + '"]');
        const card = name => page.locator('#lore-cards [data-id="' + name + '"]');
        const entry = name => page.locator('#event-log .log-lore-' + name + ' button');
        const target = () => page.locator('#lore-article .is-target').getAttribute('data-entry');
        const unread = node => node.getAttribute('data-unread');
        const world = await page.evaluate(() => {
            game.stop();
            game.years = 300;
            game.realmIndex = 5;
            game.checkMilestones();
            _restoreLogEntries([]);
            game.executeEvent(EVENTS.find(e => e.id === 'fallen_scroll_soup'));
            game.executeEvent(MANHUA_ENCOUNTERS.find(e => e.id === 'dark_lord_rumor'));
            const random = Math.random;
            Math.random = () => 0;
            game.checkWorldEvent();
            Math.random = random;
            game.executeEvent(EVENTS.find(e => e.id === 'torn_scroll'));
            const row = WORLD_EVENTS.find(w => w.id === game.worldEvent.id);
            saveGame();
            return { name: row.name, description: row.description, duration: row.duration };
        });
        await page.reload();
        await page.locator('[data-log-filter="important"]').click();
        const visible = page.locator('#event-log .log-entry:visible');
        const notices = await visible.allInnerTexts();
        assert.ok(notices.some(s => s.includes(world.name) && s.includes(world.description) && s.includes(String(world.duration))));
        assert.deepEqual(await page.evaluate(() => _getLogEntries().slice(0, 7).map(e => e.important)),
            [false, false, false, false, true, true, true]);
        assert.equal(await page.locator('#event-log .log-entry[data-important="0"]:visible').count(), 0);
        assert.doesNotMatch(notices.join(' '), /рецепт супа|вслух/);
        await page.locator('[data-log-filter="all"]').click();
        assert.match((await visible.allInnerTexts()).join(' '), /рецепт супа[\s\S]*вслух/);
        console.log('PASS Важность сохраняется для обеих частей встречи и мирового события со сроком');

        await page.evaluate(() => {
            game.logPersonal('letter', 'Письмо от ученика. <b>Текст</b>.');
            updateUI();
        });
        await open.click();
        assert.ok(await page.locator('#lore-personal').isVisible());
        assert.equal(await chapter('forest').isVisible(), false);
        await close.click();
        await page.evaluate(() => {
            for (let i = 0; i < 9; i++) {
                game.years += 10;
                game.recordExpeditionLore('spirit_forest', 0, 'regular');
            }
            game.recordExpeditionLore('forgotten_ruins', 0, 'regular');
            updateUI();
            saveGame();
        });
        await page.reload();
        const n = Number(await unread(open));
        assert.ok(n > 4);
        await entry('forest-hat_work').click();
        assert.equal(await target(), 'hat_work');
        assert.equal(await unread(open), String(n - 1));
        assert.equal(await unread(chapter('forest')), String(n - 2));
        assert.equal(await unread(chapter('ruins')), '1');
        assert.equal(await unread(card('hat')), '2');
        await page.evaluate(() => {
            game.years += 20;
            game.recordExpeditionLore('spirit_forest', 0, 'regular');
            updateUI();
            saveGame();
        });
        assert.equal(await target(), 'hat_work');
        assert.equal(await unread(card('hat')), '3');
        await close.click();
        await page.reload();
        await open.click();
        assert.equal(await target(), 'hat_legacy');
        assert.equal(await unread(card('hat')), '2');
        await card('hat').click();
        assert.equal(await target(), 'hat_fit');
        await card('hat').click();
        assert.equal(await target(), 'hat');
        assert.equal(await unread(card('hat')), null);
        await close.click();
        console.log('PASS Точное открытие из ленты, независимые отметки и новая запись во время чтения');

        await page.evaluate(() => {
            game.recordLoreEntry('forest', 'seed');
            game.flags.ancient_tree_seed = true;
            game.recordLoreEntry('forest', 'seed_held');
            updateUI();
        });
        await entry('forest-seed').click();
        assert.ok(await page.locator('#lore-plant').evaluate(b => {
            const r = b.getBoundingClientRect();
            return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b;
        }));
        await page.locator('#lore-plant').click();
        assert.equal(await target(), 'entrusted');
        await close.click();
        console.log('PASS Посадка видна без прокрутки на 1920×1080 при чтении ранней записи');

        await page.evaluate(() => {
            for (const book of [RUINS_LORE, ABYSS_LORE, PALACE_LORE]) {
                const depth = LOCATION_ASCENDED_2[book.locationId] ? 2 : 1;
                for (let i = 0; i < 25; i++) game.recordExpeditionLore(book.locationId, depth, 'regular');
            }
            game.recordAdventureLore({ id: 'ascend_immortal_palace', flags: { throne: true } });
            updateUI();
        });
        const lamp = entry('palace-wait');
        const art = 'assets/art/lore-findings/palace/palace_lamp.png';
        assert.equal(await lamp.locator('img').getAttribute('src'), art);
        await lamp.click();
        assert.equal(await target(), 'wait');
        assert.equal(await card('lamp').locator('img').getAttribute('src'), art);
        assert.equal(await page.locator('#lore-article img').getAttribute('src'), art);
        await close.click();
        await page.evaluate(() => {
            for (let i = 0; i < 55; i++) addLog(String(i));
            updateUI();
            saveGame();
        });
        await page.reload();
        await page.setViewportSize({ width: 390, height: 844 });
        await open.click();
        for (const region of ['ruins', 'abyss', 'palace']) {
            await chapter(region).click();
            assert.equal(await page.locator('#lore-cards button:enabled').count(), 7);
            const icons = page.locator('#lore-cards img');
            assert.equal(await icons.count(), 7);
            const paths = await icons.evaluateAll(images => Promise.all(images.map(async img => {
                await img.decode();
                if (img.naturalWidth !== 256 || img.naturalHeight !== 256) throw Error(img.src);
                return img.getAttribute('src');
            })));
            assert.equal(new Set(paths).size, 7);
            assert.ok(paths.every(src => src.startsWith('assets/art/lore-findings/' + region + '/')));
            assert.ok(await page.locator('#lore-book').evaluate(b => b.scrollWidth <= b.clientWidth + 1));
            await page.locator('#lore-banner').evaluate(async b => {
                const img = new Image();
                img.src = getComputedStyle(b).backgroundImage.match(/url\("([^"]+)"\)/)[1];
                await img.decode();
            });
        }
        await chapter('personal').click();
        assert.match(await page.locator('#lore-personal').innerText(), /Рощ|семя/i);
        assert.doesNotMatch(await page.locator('#lore-personal').innerText(), /Вечная Весна/);
        assert.match(await page.locator('#lore-personal').innerText(), /Жизнь 1[\s\S]*Год 300 · Письмо[\s\S]*<b>Текст<\/b>/);
        assert.equal(await page.locator('#lore-personal b').count(), 0);
        assert.deepEqual(errors, []);
        console.log('PASS Иконка дополнения, 21 рисунок, баннеры и личная история после вытеснения из ленты на 390×844');
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
