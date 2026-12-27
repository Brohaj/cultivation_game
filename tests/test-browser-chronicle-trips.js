// Хроники сохраняют каждое событие. Объединение возвращений существует только в фильтре.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        await page.locator('#btn-accept-root').click();
        const log = page.locator('#event-log');
        const visible = log.locator('.log-entry:not([hidden])');
        const filter = name => page.locator('[data-log-filter="' + name + '"]').click();
        const stored = () => page.evaluate(() => _getLogEntries());

        await page.evaluate(() => {
            game.stop();
            Object.assign(game, { realmIndex: 5, strength: 500, spirit: 500, luck: 0, years: 100, birthYear: 70, stones: 4000 });
            game.checkMilestones();
            _restoreLogEntries([]);
            // Первые четыре броска определяют камни, эссенцию, пыль и пилюли.
            function travel(id) {
                if (!game.startExpedition(id)) throw Error(id);
                const stones = id === 'forgotten_ruins' ? (31.5 / game.expedition.rewardMultipliers.stones - 20) / 40 : .9;
                const rolls = [stones, .9, .9, .1];
                Math.random = () => rolls.shift() ?? .99;
                game.years += game.getAdjustedExpeditionDuration();
                game.tickExpedition();
            }
            travel('forgotten_ruins');
            travel('spirit_forest');
            travel('spirit_forest');
            game.startExpedition('beast_cave');
            game.years++;
            game._failExpedition();
        });
        const original = await stored();
        assert.match(await log.innerText(), /\+31 камень/);
        assert.match(await log.innerText(), /\+1 пилюля/);
        assert.match(await log.innerText(), /в Пещеру Древнего Зверя/);
        await filter('important');
        assert.equal(await visible.filter({ hasText: 'Вы отправились' }).count(), 0);
        assert.equal(await log.locator('[data-trip="spirit_forest"]:visible').count(), 2, 'Находка разделяет походы');
        assert.equal(await log.locator('.log-lore-forest-leaf').isVisible(), true);
        assert.match(await log.innerText(), /из Пещеры Древнего Зверя ни с чем/);
        assert.deepEqual(await stored(), original);
        console.log('PASS Падежи добычи и мест, находка, провал и полные записи независимо от фильтра');

        await page.evaluate(() => {
            _restoreLogEntries([]);
            addLog('Вы прочитали свиток вслух.', 'event');
            addLog('Без пометки', 'danger');
            addLog('Несрочная запись', 'breakthrough', { important: false });
            addLog('Письмо', 'system', { important: true });
            window.returnHome = (tripName = 'Лес Духовных Трав') => {
                game.years++;
                addLog('Начало', 'breakthrough', { important: false });
                addLog('Возвращение из похода.', 'breakthrough', { important: true, trip: 'spirit_forest', tripName });
                addLog('+2 пилюли', 'reward', { important: false });
            };
            for (let i = 0; i < 4; i++) returnHome();
        });
        const entries = await stored();
        const last = entries.at(-2);
        assert.equal(await visible.count(), 3);
        assert.deepEqual(await visible.allInnerTexts(), [
            `[${entries[1].worldYear} г.] Без пометки`, `[${entries[3].worldYear} г.] Письмо`,
            `[${last.worldYear} г.] Лес Духовных Трав · 4 возвращения`
        ]);
        await page.locator('#btn-log-time-toggle').click();
        assert.equal(await visible.last().innerText(), `[${last.charAge} л.] Лес Духовных Трав · 4 возвращения`);
        await page.evaluate(() => _restoreLogEntries(_getLogEntries()));
        assert.equal(await visible.count(), 3);
        await filter('all');
        assert.equal(await visible.count(), entries.length);
        assert.equal(await visible.filter({ hasText: 'Возвращение из похода.' }).count(), 4);
        assert.deepEqual(await stored(), entries);
        console.log('PASS Пометки важности, старые записи, дата последнего возвращения и возврат ко всем подробностям');

        await filter('important');
        await page.evaluate(() => {
            addLog('Смена маршрута', 'system', { important: false, breakTrip: true });
            returnHome();
            returnHome('Сердце Древнего Леса');
            addLog('Повтор остановлен', 'system', { important: true });
            returnHome('Сердце Древнего Леса');
            returnHome('Сердце Древнего Леса');
            saveGame();
        });
        const snapshot = await stored();
        await page.reload();
        await filter('important');
        const trips = log.locator('[data-trip]:not([hidden])');
        assert.equal(await trips.count(), 4);
        assert.match(await trips.first().innerText(), /Лес Духовных Трав · 4 возвращения/);
        assert.match(await trips.last().innerText(), /Сердце Древнего Леса · 2 возвращения/);
        const after = await stored();
        assert.deepEqual(after.slice(0, snapshot.length), snapshot);
        console.log('PASS Смена глубины и остановка повтора разрывают серии до и после загрузки');

        await page.evaluate(() => {
            game.ascendedLocations.spirit_forest = 2;
            game.stones = 5000;
            Math.random = () => .99999;
            // Знакомая локация, все разовые находки уже выданы.
            for (let i = 0; i < 30; i++) {
                game.years += 10;
                game.recordExpeditionLore('spirit_forest', 2, 'regular');
            }
            game.checkMilestones();
            _restoreLogEntries([]);
            for (let i = 0; i < 3; i++) {
                if (!game.startExpedition('spirit_forest')) throw Error('Нет маршрута');
                game.years += game.getAdjustedExpeditionDuration();
                game.tickExpedition();
            }
        });
        assert.match(await log.innerText(), /Корень Мира · 3 возвращения/);
        assert.equal((await stored()).filter(e => e.text.includes('+1 свиток Воли Дао')).length, 3);
        console.log('PASS Гарантированный свиток второй глубины не прерывает серию и остаётся в подробностях');

        await page.evaluate(() => {
            _restoreLogEntries([]);
            game.prestige.lastBody = 'wandering_warrior';
            game.prestige.bodyAscensions.wandering_warrior = 3;
            game.stones = 100;
            Math.random = () => .99;
            if (!game.startExpedition('heavenly_auction')) throw Error('Торги недоступны');
            game.years += game.getAdjustedExpeditionDuration();
            game.tickExpedition();
        });
        assert.match(await log.innerText(), /с Небесного Аукциона/);
        assert.match(await log.innerText(), /Повтор похода остановлен — не хватает камней/);
        assert.deepEqual(errors, []);
        console.log('PASS Воин видит причину остановки повторных походов на Аукцион');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
