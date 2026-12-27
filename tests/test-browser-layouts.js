// Переключение оформления на одном герое и в одном документе.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fixture = require('../test-fixtures/player-report-v14.json');

const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const saveKey = 'cultivation_game_prototype_save';
const desktop = [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 }
];
const mobile = { width: 390, height: 844 };

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: desktop[0] });
        const errors = [];
        page.setDefaultTimeout(12000);
        page.setDefaultNavigationTimeout(30000);
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(({ key, save }) => {
            if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
        }, { key: saveKey, save: fixture });

        const header = page.locator('.v2-header #layout-switch');
        const setting = page.locator('#tab-options #layout-setting');
        const important = page.locator('[data-log-filter="important"]');
        const alert = page.locator('#event-log [data-text="Проверка важной записи"]');
        const ordinary = page.locator('#event-log [data-text="Проверка обычной записи"]');
        const hero = () => page.evaluate(() => ({
            name: game.name, realm: game.realmIndex, level: game.subLevel, sect: game.sect?.id,
            years: game.years, qi: game.qi, stones: game.stones, inventory: game.artifacts,
            paused: game._paused, timer: game.yearTimer
        }));
        const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);

        async function widthFits(label) {
            const { width, content } = await page.evaluate(() => ({
                width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth
            }));
            assert.ok(content <= width + 1, `${label}: ширина страницы ${content} при окне ${width}`);
        }
        async function layout(expected) {
            const variant = expected !== 'classic';
            const onDesktop = page.viewportSize().width >= 1024;
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.equal(await page.locator('body').getAttribute('data-layout'), variant ? expected : null);
            assert.equal(await header.isVisible(), onDesktop, 'Переключатель в шапке доступен на ПК во всех видах');
            if (onDesktop) {
                assert.equal(await header.inputValue(), expected);
                assert.equal(await setting.inputValue(), expected);
            }
            if (variant) {
                const log = await page.locator('#event-log').boundingBox();
                assert.ok(log && log.width > 0 && log.height > 0 && log.y < page.viewportSize().height && log.y + log.height > 0,
                    `${expected}: хроники должны оставаться в поле зрения`);
            }
            await widthFits(expected);
        }
        async function openTab(id, checkDefaultCounts = true) {
            await page.locator(`.tab-btn[data-tab="${id}"]`).click();
            // Дождаться обработки отложенных рендеров после pointerup.
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
            assert.equal(await page.locator('.tab-content.active').getAttribute('id'), 'tab-' + id);
            assert.ok(await page.locator('#tab-' + id).isVisible());
            await widthFits(id);
            if (id === 'expeditions') {
                const list = page.locator('#expeditions-list');
                assert.doesNotMatch(await list.innerText(), /\?{3}|откроется на ступени|успешных походов|автопрактик|Опытный странник|в пути тренировку/i);
                assert.equal(await list.locator('.expedition-locked,.expedition-ascend-progress,.v2-section-intro').count(), 0);
            }
            if (await page.locator('body').getAttribute('data-layout')) {
                const pane = page.locator('#tab-' + id);
                assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1), id + ' шире панели');
                const controls = {
                    cultivation: ['.v2-formation-button', 2],
                    sect: ['.sect-mission-action button', 3],
                    expeditions: ['.v2-expedition-footer .btn', 4]
                };
                if (checkDefaultCounts && controls[id] && page.viewportSize().width === 1280) {
                    const [selector, count] = controls[id];
                    await pane.locator(selector).nth(count - 1).waitFor();
                    const visible = await pane.evaluate((el, selector) => {
                        const area = el.getBoundingClientRect();
                        return [...el.querySelectorAll(selector)].filter(control => {
                            const rect = control.getBoundingClientRect();
                            return rect.width && rect.top >= area.top && rect.bottom <= area.bottom;
                        }).length;
                    }, selector);
                    assert.ok(visible >= count, id + ' без прокрутки видно лишь ' + visible + ' из ' + count);
                }
            }
        }

        await page.goto(index);
        await page.locator('#btn-pause').click();
        await layout('classic');
        const before = await hero();
        assert.equal(before.realm, fixture.realmIndex);
        assert.equal(before.sect, fixture.sect.id);
        assert.equal(before.paused, true);
        assert.equal(before.timer, null);
        await page.evaluate(() => {
            window.layoutTestHero = game;
            addLog('Проверка важной записи', 'danger');
            addLog('Проверка обычной записи', 'system');
        });
        await important.click();
        await openTab('options');
        await page.locator('#btn-save').click();
        const profile = await saved();
        assert.equal(profile.paused, true);
        assert.ok(profile.logEntries.some(entry => entry.text === 'Проверка важной записи'));

        async function switchLayout(select, target) {
            const active = await page.locator('.tab-content.active').getAttribute('id');
            const link = await page.locator('#pavilion').getAttribute('href');
            await select.selectOption(target);
            await layout(target);
            assert.ok(await page.evaluate(() => window.layoutTestHero === game), 'Смена без перезапуска игры');
            assert.deepEqual(await hero(), before);
            assert.equal(await page.locator('.tab-content.active').getAttribute('id'), active);
            assert.equal(await page.locator('#pavilion').getAttribute('href'), link);
            assert.equal(await important.getAttribute('aria-pressed'), 'true');
            assert.ok(await alert.isVisible());
            assert.equal(await ordinary.count(), 1);
            assert.equal(await ordinary.isVisible(), false);
            assert.equal(await setting.inputValue(), target);
            const current = await saved();
            for (const key of ['name', 'realmIndex', 'years', 'stones', 'artifacts', 'paused']) {
                assert.deepEqual(current[key], profile[key], 'Сохранение героя, поле ' + key);
            }
        }

        await openTab('techniques');
        for (const target of ['jade', 'moon', 'classic']) {
            await switchLayout(header, target);
        }
        console.log('PASS Из шапки на вкладке техник — классика → нефрит → луна → классика');

        for (const viewport of desktop) {
            await page.setViewportSize(viewport);
            for (const style of ['jade', 'moon']) {
                if (await header.inputValue() !== style) await switchLayout(header, style);
                await layout(style);
                for (const tab of ['cultivation', 'sect', 'expeditions', 'adventures', 'artifacts', 'techniques']) {
                    const box = await page.locator(`.tabs .tab-btn[data-tab="${tab}"]`).boundingBox();
                    assert.ok(box && box.x >= 0 && box.x + box.width / 2 < viewport.width / 2,
                        `${style} ${viewport.width}: кнопка ${tab} должна быть слева`);
                    await openTab(tab);
                }
                console.log(`PASS ${style} ${viewport.width}×${viewport.height} — навигация и хроники`);
            }
        }

        await switchLayout(header, 'classic');
        await openTab('options');
        await switchLayout(setting, 'jade');
        await switchLayout(setting, 'moon');
        await page.locator('[data-log-filter="all"]').click();
        assert.ok(await ordinary.isVisible());
        await page.goto(index);
        await layout('moon');
        assert.deepEqual(await hero(), before);
        assert.ok(await alert.isVisible());
        console.log('PASS Смена оформления сохраняет героя, вкладку, паузу, события и фильтр');

        // URL временно меняет вид, не перезаписывая сохранённый выбор «Луна».
        await page.goto(index + '?layout=jade');
        await layout('jade');
        await page.goto(index);
        await layout('moon');
        await page.setViewportSize(mobile);
        await layout('classic');
        await page.goto(index + '?layout=moon');
        await layout('classic');
        await openTab('options');
        await page.setViewportSize(desktop[0]);
        await layout('moon');
        await setting.selectOption('classic');
        await layout('classic');
        await page.goto(index);
        await layout('classic');
        assert.deepEqual(await hero(), before);
        await page.goto(index + '?layout=moon');
        await layout('moon');
        await page.setViewportSize(desktop[0]);
        await page.evaluate(() => {
            game.activeAdventures = [{
                id: 'crane_peak', currentStep: 0, flags: {}, awaitingChoice: true,
                completedSteps: [], stepStartYear: game.years, stepDuration: 0
            }];
            updateUI();
            for (let i = 0; i < 50; i++) addLog('Запись ' + i);
        });
        const log = page.locator('#event-log');
        for (const style of ['moon', 'jade']) {
            await header.selectOption(style);
            await layout(style);
            await openTab('cultivation');
            assert.equal(await page.locator('#tab-btn-cultivation').getAttribute('aria-current'), 'page');
            await page.locator('#demon-chance').hover();
            await page.locator('.v2-floating-tooltip.is-locked').waitFor();
            await page.keyboard.press('Escape');
            await page.locator('#v2-event-attention button').click();
            // Перерисовка приключения откладывается до отпускания кнопки.
            await page.locator('#tab-adventures.active .adventure-choice-btn').first().waitFor();
            assert.ok((await page.locator('#pavilion').getAttribute('href')).endsWith('#adventures'));
            await log.evaluate(el => { el.scrollTop = 0; });
            await page.evaluate(() => addLog('Новая запись', 'danger'));
            await page.locator('#v2-log-latest').waitFor();
            assert.equal(await log.evaluate(el => el.scrollTop), 0);
            await page.locator('#v2-log-latest').click();
            await page.waitForFunction(() => {
                const el = document.getElementById('event-log');
                return el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
            });
        }
        console.log('PASS Чтение Хроник, новые события, фиксация подсказки и переход к выбору');
        await page.evaluate(() => {
            game.spiritualPills = 12;
            game.heavenlyPills = 36;
            game.prestige.karmaUpgrades.practiceSchedule = 1;
            updateUI();
        });
        await openTab('cultivation', false);
        for (const width of [1150, 1280]) {
            await page.setViewportSize({ width, height: 720 });
            for (const style of ['jade', 'moon']) {
                await header.selectOption(style);
                await layout(style);
                const blocks = await page.locator('#tab-cultivation > :visible').evaluateAll(nodes =>
                    nodes.map(node => node.getBoundingClientRect().toJSON()));
                assert.ok(blocks.length >= 5);
                for (const [i, a] of blocks.entries()) {
                    for (const b of blocks.slice(i + 1)) {
                        assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
                            style + ' — наложение блоков практики при ' + width);
                    }
                }
            }
        }
        console.log('PASS Практика, пилюли и формации при открытом расписании');
        const tripBadge = page.locator('#tab-btn-expeditions #expedition-badge');
        await page.evaluate(() => {
            game.activeAdventures = [];
            game.stones = 5000;
            game._autoExpeditionEnabled = false;
            updateUI();
        });
        assert.equal(await tripBadge.innerText(), '!');
        assert.ok(await page.evaluate(() => game.startExpedition('spirit_forest')));
        assert.ok(await tripBadge.isVisible());
        assert.equal(await tripBadge.innerText(), '0%');
        const halfway = await page.evaluate(() => {
            game.years += Math.floor(game.getAdjustedExpeditionDuration() / 2);
            updateTickUI();
            return (game.getExpeditionProgress() * 100).toFixed(0) + '%';
        });
        assert.notEqual(halfway, '0%');
        assert.equal(await tripBadge.innerText(), halfway);
        for (const style of ['classic', 'jade', 'moon']) {
            await header.selectOption(style);
            await layout(style);
            assert.equal(await tripBadge.isVisible(), style !== 'classic');
            if (style !== 'classic') {
                assert.equal(await tripBadge.innerText(), halfway);
                assert.ok(await tripBadge.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth));
            }
        }
        await openTab('expeditions', false);
        assert.ok((await page.locator('.expedition-bar-text').innerText()).startsWith(halfway));
        await page.evaluate(() => {
            game.years = game.expedition.startYear + game.getAdjustedExpeditionDuration();
            game._paused = false;
            game.tickExpedition();
        });
        assert.equal(await tripBadge.innerText(), '!');
        console.log('PASS Процент похода виден в Нефрите и Луне до возвращения героя');
        const adventureProgress = page.locator('#tab-btn-adventures #adventure-progress-badge');
        const adventureCount = page.locator('#tab-btn-adventures #adv-badge');
        await page.evaluate(() => {
            game.stop();
            game.completedAdventures = game.completedAdventures.filter(id => id !== 'crane_peak');
            game.adventureRumors = [{ id: 'crane_peak', appearedYear: game.years }];
            game.activeAdventures = [{
                id: 'root_eater', currentStep: 0, flags: {}, awaitingChoice: true,
                completedSteps: [], stepStartYear: game.years, stepDuration: 0
            }];
            updateUI();
        });
        assert.equal(await adventureCount.innerText(), '2');
        assert.equal(await adventureProgress.isVisible(), false);
        assert.ok(await page.evaluate(() => game.chooseAdventureOption(0, 2)));
        assert.equal(await adventureProgress.innerText(), '0%');
        assert.equal(await adventureCount.isVisible(), false);
        await page.evaluate(() => { game.years += 4; updateTickUI(); });
        for (const style of ['classic', 'jade', 'moon']) {
            await header.selectOption(style);
            await layout(style);
            assert.equal(await adventureCount.isVisible(), style === 'classic');
            assert.equal(await adventureProgress.isVisible(), style !== 'classic');
            const badge = style === 'classic' ? adventureCount : adventureProgress;
            assert.equal(await badge.innerText(), style === 'classic' ? '1' : '40%');
            assert.match(await badge.getAttribute('title'), /Слухи: 1/);
            assert.ok(await badge.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth));
        }
        await openTab('adventures', false);
        const progressText = page.locator('.adventure-progress-text');
        assert.match(await progressText.innerText(), /^40%/);
        await page.evaluate(() => { game.years += 5; updateTickUI(); });
        assert.equal(await adventureProgress.innerText(), '90%');
        assert.match(await progressText.innerText(), /^90%/);
        await page.evaluate(() => { game.years++; game.tickAdventures(); });
        assert.equal(await adventureProgress.isVisible(), false);
        assert.equal(await adventureCount.isVisible(), true);
        assert.equal(await adventureCount.innerText(), '2');
        assert.match(await page.locator('#v2-event-attention-text').innerText(), /Ожидают решения: 1/);
        console.log('PASS Процент ожидания в приключении совпадает со шкалой и сменяется уведомлением о выборе');
        await header.selectOption('classic');
        await page.goto(index);
        await layout('classic');
        assert.deepEqual(errors, [], 'Ошибки страницы');
        console.log('PASS Выбор в настройках, приоритет URL и узкий экран 390 px');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
