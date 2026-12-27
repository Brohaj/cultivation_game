// Летопись в локальной игре. Двигаем календарь до конца пути, а выдачу,
// перерождение, клики и загрузку выполняют штатные обработчики.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const open = page.locator('#btn-findings');
        const book = page.locator('#lore-book');
        const cards = book.locator('#lore-cards');
        const article = book.locator('#lore-article');
        const close = book.locator('#lore-close');
        const log = page.locator('#event-log');
        const entry = id => log.locator('.log-lore-' + id + ' .lore-log-button');
        const item = id => cards.locator('[data-id="' + id + '"]');

        // Относительный путь фоновой иллюстрации разрешает CSS, а не тег script.
        async function expectBanner(file) {
            const src = await book.locator('#lore-banner').evaluate(banner =>
                getComputedStyle(banner).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]);
            assert.ok(src?.endsWith('/' + file), src);
            assert.ok(await page.evaluate(async url => {
                const image = new Image();
                image.src = url;
                await image.decode();
                return image.naturalWidth;
            }, src), src);
        }

        async function begin() {
            await page.locator('#btn-accept-root').click();
            await page.evaluate(() => {
                game.stop();
                Object.assign(game, { realmIndex: 5, strength: 500, spirit: 500, stones: 4000, daoEssence: 500, artifactDust: 500 });
                switchTab('expeditions');
                updateUI();
            });
        }

        async function finishTrips(count = 1) {
            await page.evaluate(n => {
                for (let i = 0; i < n; i++) {
                    if (!game.expedition && !game.startExpedition('spirit_forest')) throw Error('Поход недоступен');
                    game.years += game.getAdjustedExpeditionDuration();
                    game.tickExpedition();
                }
            }, count);
        }

        async function takeSeed() {
            await page.evaluate(() => {
                game.syncEarnedDepths();
                game.acceptAdventure('ascend_spirit_forest');
                game.chooseAdventureOption(0, 0);
                game.chooseAdventureOption(0, 1);
                game.years += 24;
                game.tickAdventures();
                saveGame();
            });
            await page.reload();
            assert.equal(await page.evaluate(() => !!game.prestige.lore.forest.additions.seed_held), false);
            await page.evaluate(() => { game.years++; game.tickAdventures(); updateUI(); });
            assert.equal(await log.locator('.log-entry').filter({ hasText: 'слышен третий' }).count(), 1);
            await entry('forest-seed_held').click();
            assert.doesNotMatch(await article.innerText(), /путник развязал|смотрительница попросила/i);
            await book.locator('#lore-plant').click();
            await book.locator('#lore-plant').waitFor({ state: 'hidden' });
            assert.match(await article.innerText(), /двое с таким именем/);
            await close.click();
            await page.reload();
            assert.equal(await entry('forest-entrusted').count(), 1);
        }

        async function returnHome(knewLan) {
            const rings = await page.evaluate(() => {
                const end = game.years;
                game.rebirth('peasant');
                game.selectSpiritualRoot('common');
                game.stones = 500;
                updateUI();
                return game.birthYear - end;
            });
            assert.ok(await open.isVisible());
            await finishTrips();
            await entry('forest-home').click();
            const home = await article.innerText();
            assert.ok(home.includes('Колец на срезе — ' + rings));
            assert.equal(home.includes('Надеюсь, там тебя любят'), knewLan);
            assert.equal(home.includes('одну порцию оставили для путника'), !knewLan);
            assert.doesNotMatch(home, /похоронили лодочника/);
            await close.click();
        }

        await begin();
        await open.waitFor({ state: 'hidden' });
        await page.locator('.expedition-card[data-location="spirit_forest"]').getByRole('button', { name: /Отправиться/ }).click();
        assert.equal(await page.evaluate(() => game.expedition.locationId), 'spirit_forest');
        await finishTrips();
        assert.ok(await open.isVisible());
        assert.equal(await book.isVisible(), false);
        const leaf = entry('forest-leaf');
        assert.equal(await leaf.count(), 1);
        await leaf.press('Enter');
        assert.match(await article.innerText(), /Капля росы/);
        await expectBanner('spirit_forest-0.webp');
        const firstYear = await page.evaluate(() => game.years);
        assert.ok((await article.innerText()).includes('Год ' + firstYear + ' · Жизнь 1'));
        assert.equal(await cards.getByRole('button').count(), 7);
        assert.deepEqual(await cards.locator('button:disabled').allInnerTexts(), Array(6).fill('?'));
        assert.equal(await cards.locator('button:disabled :is(img,[title]),button:disabled[data-id]').count(), 0);
        assert.doesNotMatch(await book.innerText(), /Соломенная шляпа|Семя Жизни|Лодочниковой/);
        assert.ok(await book.evaluate(async dialog => {
            const icons = [...dialog.querySelectorAll('img')];
            await Promise.all(icons.map(img => img.decode()));
            return icons.length >= 2 && icons.every(img => img.naturalWidth);
        }));
        const left = await cards.boundingBox(), right = await article.boundingBox();
        assert.ok(left.x + left.width <= right.x + 1);
        await page.keyboard.press('Escape');
        await book.waitFor({ state: 'hidden' });
        assert.ok(await leaf.evaluate(b => b === document.activeElement));
        await page.evaluate(() => saveGame());
        await page.reload();
        await page.locator('#btn-log-time-toggle').click();
        assert.match(await log.locator('.log-lore-forest-leaf').innerText(), /л\./);
        await leaf.press('Space');
        assert.match(await article.innerText(), /Капля росы/);
        assert.ok((await article.innerText()).includes('Год ' + firstYear + ' · Жизнь 1'));
        await close.click();
        console.log('PASS Лес, разворот на ПК, скрытые места, Enter и пробел из хроники после загрузки и смены времени');

        await finishTrips(5);
        const observation = log.locator('.log-lore-observation');
        assert.equal(await observation.count(), 1);
        await page.locator('[data-log-filter="important"]').click();
        assert.equal(await observation.isVisible(), false);
        await entry('forest-hat_work').click();
        assert.match(await article.innerText(), /два ведра воды[\s\S]*учит ребят носить воду/);
        assert.doesNotMatch(await article.innerText(), /Седая А-Лань/);
        assert.ok(await article.evaluate(el => {
            const start = el.querySelector('[data-entry="hat_work"]').getBoundingClientRect().top;
            const bounds = el.getBoundingClientRect();
            return start >= bounds.top && start < bounds.bottom;
        }));
        await book.locator('[data-mode="observations"]').click();
        assert.ok((await book.innerText()).includes(await observation.getAttribute('data-text')));
        await close.click();
        await page.locator('[data-log-filter="all"]').click();
        await finishTrips(4);
        await open.click();
        await book.locator('[data-mode="findings"]').click();
        await item('thread').click();
        assert.match(await article.innerText(), /Мерная нить/);
        await item('thread').press('ArrowRight');
        assert.equal(await item('hat').getAttribute('aria-pressed'), 'true');
        assert.match(await article.innerText(), /Седая А-Лань/);
        await close.click();
        await takeSeed();
        await returnHome(true);
        const familySave = await page.evaluate(() => JSON.stringify(getSaveableState()));
        console.log('PASS Важное, наблюдения, возраст А-Лань, посадка в книге, своя ива и конверт после перерождения');

        await page.evaluate(() => {
            game.prestige.lastBody = 'wandering_warrior';
            game.prestige.bodyAscensions.wandering_warrior = 3;
            game.strength = 500;
            game._autoExpeditionEnabled = true;
            game.startExpedition('beast_cave');
        });
        await finishTrips(3);
        assert.deepEqual(await page.evaluate(() => [game.prestige.lore.cave.visits, game.expedition.locationId, !!game._paused]), [3, 'beast_cave', false]);
        assert.equal(await book.isVisible(), false);
        await page.setViewportSize({ width: 390, height: 844 });
        await entry('cave-tally').click();
        assert.match(await article.innerText(), /одну зарубку/);
        await expectBanner('beast_cave-0.webp');
        assert.ok(await book.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1));
        await book.locator('[data-region="forest"]').click();
        await item('tablet').click();
        assert.match(await article.innerText(), /Надеюсь, там тебя любят/);
        await close.click();
        await page.evaluate(() => {
            for (let i = 0; i < 55; i++) addLog('Запись номер ' + i);
            saveGame();
        });
        await page.reload();
        assert.equal(await log.locator('.lore-log-button').count(), 0);
        await open.click();
        await book.locator('[data-region="cave"]').click();
        await item('tally').click();
        assert.match(await article.innerText(), /одну зарубку/);
        await close.click();
        console.log('PASS Автоповтор Пещеры, чтение на узком экране и доступ после вытеснения из ленты');

        page.once('dialog', dialog => dialog.accept());
        await page.evaluate(() => onNewGameClick());
        await begin();
        await open.waitFor({ state: 'hidden' });
        await page.evaluate(() => { game.expeditionCompletions.spirit_forest = 10; });
        await takeSeed();
        await returnHome(false);
        assert.ok(await page.evaluate(data => {
            const imported = importSave(data);
            game.stop();
            return imported;
        }, familySave));
        await entry('forest-home').click();
        assert.match(await article.innerText(), /Надеюсь, там тебя любят/);
        assert.doesNotMatch(await article.innerText(), /одну порцию оставили для путника/);
        await close.click();
        await itemGallery();
        assert.deepEqual(errors, []);
        console.log('PASS Новая игра без встречи с девочкой, запись деревни и возврат письма при импорте');

        async function itemGallery() {
            await page.setViewportSize({ width: 1280, height: 720 });
            await page.evaluate(() => {
                for (let i = 0; i < 20; i++) {
                    game.years += 10;
                    game.recordExpeditionLore('spirit_forest', 2, 'regular');
                    game.recordExpeditionLore('beast_cave', 2, 'regular');
                }
                updateUI();
            });
            await entry('forest-hat_legacy').click();
            await article.evaluate(node => { node.scrollTop = 90; });
            const position = await article.evaluate(node => node.scrollTop);
            assert.ok(position > 0);
            await page.evaluate(() => {
                for (let i = 0; i < 3; i++) game.recordExpeditionLore('beast_cave', 2, 'regular');
                updateUI();
            });
            assert.equal(await article.evaluate(node => node.scrollTop), position);
            assert.match(await article.innerText(), /вёдер|вёдра|ведра/);
            for (const region of ['forest', 'cave']) {
                await book.locator('[data-region="' + region + '"]').click();
                assert.equal(await cards.locator('button:enabled').count(), 7);
                assert.equal(await cards.locator('img').count(), 7);
                await cards.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
                await cards.locator('button').first().focus();
                await page.keyboard.press('ArrowRight');
                assert.equal(await cards.locator('button').nth(1).getAttribute('aria-pressed'), 'true');
                for (const button of await cards.locator('button').all()) {
                    await button.click();
                    assert.equal(await article.locator('h4').innerText(), await button.innerText());
                    assert.equal(await article.locator('img').getAttribute('src'), await button.locator('img').getAttribute('src'));
                }
            }
            await expectBanner('beast_cave-2.webp');
            await close.click();
            console.log('PASS Два полных разворота, стрелки и сохранение позиции при новых находках');
        }
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
