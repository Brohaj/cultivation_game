// Справочник работает с диска в отдельной вкладке и не запускает вторую игру.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const file = name => pathToFileURL(path.resolve(__dirname, '..', name)).href;

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        context.setDefaultTimeout(5000);
        const errors = [];
        context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
        const page = await context.newPage();
        await page.goto(file('index.html'));
        const profile = () => page.evaluate(() => localStorage.getItem(SAVE_KEY));
        const openPavilion = async (link, chapter) => {
            assert.equal(await link.getAttribute('target'), '_blank');
            assert.match(await link.getAttribute('rel'), /\bnoopener\b/);
            const [wiki] = await Promise.all([page.waitForEvent('popup'), link.click()]);
            await wiki.waitForURL(file('wiki.html') + '#' + chapter);
            await wiki.locator('#reading h1').waitFor();
            assert.deepEqual(await wiki.evaluate(() => [window.opener, typeof game, typeof saveGame]),
                [null, 'undefined', 'undefined']);
            return wiki;
        };

        assert.equal(await page.locator('#intro-modal, #tab-guide').count(), 0);
        const before = await profile();
        const roots = await openPavilion(page.locator('#root-modal .pavilion-link'), 'roots');
        assert.match(await roots.locator('#reading').innerText(), /Обычный корень/);
        await roots.close();
        assert.equal(await profile(), before);
        assert.equal(await page.locator('#btn-accept-root').isVisible(), true);
        await page.locator('#btn-accept-root').click();
        assert.equal(await page.locator('.modal-overlay.active').count(), 0);
        assert.equal(await page.evaluate(() => !!game.tickTimer && !!game.spiritualRoot), true);
        await page.evaluate(() => {
            game.stop();
            game.realmIndex = 3;
            game.addAdventureRumor('crane_peak');
            updateUI();
            saveGame();
        });
        const saved = await profile();
        assert.ok(saved);
        const link = page.locator('#pavilion');
        for (const [tab, chapter] of Object.entries({
            options: 'saves', adventures: 'adventures', techniques: 'techniques', sect: 'sects'
        })) {
            await page.locator(`.tab-btn[data-tab="${tab}"]`).click();
            assert.equal(await link.getAttribute('href'), 'wiki.html#' + chapter);
            if (tab === 'adventures') assert.equal(await page.locator('#v2-adventure-help').count(), 0);
        }
        const wiki = await openPavilion(link, 'sects');
        const reading = wiki.locator('#reading');
        const heading = reading.locator('h1');
        const search = wiki.locator('#query[type="search"]');
        const spoilers = wiki.locator('#spoilers');
        const navLink = id => wiki.locator(`#chapters a[href="#${id}"]`);
        // URL меняется раньше, чем обработчик hashchange успевает сменить текст.
        const waitArticle = async id => {
            const title = await navLink(id).textContent();
            await reading.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
            assert.equal(await navLink(id).getAttribute('aria-current'), 'page');
        };
        const chapter = async id => {
            await navLink(id).click();
            await wiki.waitForURL(file('wiki.html') + '#' + id);
            await waitArticle(id);
        };
        assert.equal(await spoilers.isChecked(), false);
        const sectTitle = await heading.innerText();
        assert.match(await reading.innerText(), /Секта Нефритовой Чистоты/);
        await chapter('cultivation');
        const cultivationTitle = await heading.innerText();
        assert.notEqual(cultivationTitle, sectTitle);
        await wiki.goBack();
        await waitArticle('sects');
        assert.equal(await heading.innerText(), sectTitle);
        await wiki.goForward();
        await waitArticle('cultivation');
        assert.equal(await heading.innerText(), cultivationTitle);
        console.log('PASS Ссылки из игры открывают нужную статью, переходы назад и вперёд обновляют текст');

        const lateRealm = 'Золотой Бессмертный';
        assert.ok(!(await reading.innerText()).includes(lateRealm));
        await search.fill(lateRealm);
        assert.ok(!(await reading.innerText()).includes(lateRealm));
        assert.equal(await reading.locator('a').count(), 0);
        await search.fill('Нефритовый Столб Ци');
        await reading.locator('a[href^="#formations"]').first().click();
        await wiki.waitForURL(/#formations(?:\/.*)?$/);
        await waitArticle('formations');
        assert.equal(await search.inputValue(), '');
        assert.match(await reading.locator('.found').innerText(), /Нефритовый Столб Ци/);
        await search.fill('Где взять пыль?');
        await search.press('Enter');
        await waitArticle('resources');
        assert.match(await reading.locator('.found').innerText(), /Пыль артефактов/);
        await chapter('cultivation');
        await spoilers.check();
        assert.ok((await reading.innerText()).includes(lateRealm));
        const realmNumbers = async name => {
            const cells = await reading.locator('tbody tr').filter({hasText:name}).locator('td').allTextContents();
            return cells.slice(1).map(text => Number(text.replace(/\s/g,'')));
        };
        assert.deepEqual(await realmNumbers('Зарождающаяся Душа'), [157500, 1225]);
        assert.deepEqual(await realmNumbers('Махаяна'), [31500000, 34125]);
        await search.fill(lateRealm);
        await reading.locator('a[href^="#cultivation"]').first().click();
        await wiki.waitForURL(/#cultivation(?:\/.*)?$/);
        await waitArticle('cultivation');
        assert.ok((await reading.locator('.found').innerText()).includes(lateRealm));
        await spoilers.uncheck();
        assert.ok(!(await reading.innerText()).includes(lateRealm));
        await reading.locator('.unlock').click();
        assert.ok((await reading.locator('.found').innerText()).includes(lateRealm));
        console.log('PASS Поиск открывает нужный раздел и учитывает настройку поздних открытий');

        const catalogues = await wiki.evaluate(() => {
            const names = items => items.map(item => item.name);
            return {
                techniques: names([...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)]),
                sects: names(SECTS), origins: names(REBIRTH_BODIES),
                roots: names(SPIRITUAL_ROOTS), formations: names(CULT_FORMATIONS)
            };
        });
        for (const [id, names] of Object.entries(catalogues)) {
            await chapter(id);
            const text = await reading.innerText();
            assert.ok(names.length, id);
            for (const name of names) assert.ok(text.includes(name), `#${id} — пропущено «${name}»`);
            if (id === 'origins') {
                const fortune = reading.locator('tr').filter({ hasText: 'Дитя Фортуны' });
                assert.match(await fortune.innerText(), /−45 п\. п\..*\+8 п\. п\..*Благословение Счастливой Звезды/);
            }
        }
        await chapter('disciples');
        assert.match(await reading.innerText(), /автона[её]м/i);
        await chapter('expeditions');
        assert.match(await reading.innerText(), /охот[аыеу]/i);
        console.log('PASS Все записи пяти каталогов совпадают с данными, автонаём и Охота описаны');

        const chapters = await wiki.locator('#chapters a').evaluateAll(links => links.map(a => a.hash));
        assert.ok(await wiki.locator('#chapters').evaluate(nav => nav.scrollHeight <= nav.clientHeight));
        for (const [width, height] of [[1280, 720], [390, 844]]) {
            await wiki.setViewportSize({ width, height });
            assert.ok(await wiki.locator('.masthead').evaluate(header => header.scrollHeight <= header.clientHeight));
            for (const hash of chapters) {
                if (width === 390) await wiki.selectOption('#mobile-nav', hash.slice(1));
                else await wiki.goto(file('wiki.html') + hash);
                await waitArticle(hash.slice(1));
                await reading.locator('.panorama img').evaluate(img => img.decode());
                assert.doesNotMatch(await reading.innerText(), /\b(undefined|NaN)\b/, hash);
                const overflow = await wiki.evaluate(() => document.documentElement.scrollWidth - innerWidth);
                assert.ok(overflow <= 1, `${hash} на ${width}px — выход за край на ${overflow}px`);
            }
        }
        await wiki.close();
        assert.equal(await profile(), saved, 'Павильон не меняет сохранение игры');
        assert.equal(await page.locator('#tab-sect.active').isVisible(), true);
        assert.deepEqual(errors, []);
        console.log('PASS Статьи помещаются на 1280 и 390 px, сохранение и игровая вкладка не изменились');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
