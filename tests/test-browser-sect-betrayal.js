// Изолированный профиль. Уход проверяем кнопками, в том числе через reload.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(10000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const click = async el => {
            await el.click();
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
        };
        const leave = page.locator('#btn-leave-sect');
        const panel = page.locator('#leave-sect-confirm');
        const yes = panel.locator('[onclick="confirmLeaveSect()"]');
        const jade = page.locator('.sect-card[data-sect-id="jade_purity"]');
        const lake = page.locator('.sect-card[data-sect-id="moon_lake"]');
        const spring = page.locator('#lore-personal .willow-notes');
        async function openNotes() {
            await click(page.locator('#btn-findings'));
            await click(page.locator('#lore-book [data-region="personal"]'));
            await spring.waitFor();
        }
        await page.evaluate(() => {
            game.reset();
            game.selectSpiritualRoot('common');
            game.stop();
            document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
            game.realmIndex = 1;
            game.joinSect('jade_purity');
            switchTab('sect');
            updateUI();
        });
        assert.equal(await leave.innerText(), 'Предать секту');
        assert.equal(await leave.isDisabled(), true);
        assert.match(await page.locator('.sect-leave').innerText(), /ни одна другая школа/);
        assert.doesNotMatch(await page.locator('.sect-leave').innerText(), /Золотого Ядра/);
        await page.evaluate(() => {
            game.realmIndex = 4;
            game.milestones.push('ten_breakthroughs');
            game.flags.sect_crisis_step = 1;
            game.flags.sect_crisis_sect = game.sect.id;
            renderSects();
        });
        await click(leave);
        assert.ok(await panel.evaluate(el => el.matches('dialog:modal')));
        assert.match(await panel.innerText(), /раз за жизнь.*Вернуться до перерождения нельзя/);
        assert.equal(await panel.locator(':focus').innerText(), 'Отмена');
        assert.equal(await panel.locator('.pavilion-link').getAttribute('href'), 'wiki.html#sects/leave');
        assert.doesNotMatch(await panel.innerText(), /Некоторые поступки|Секта Нефритовой Чистоты»/);
        await page.keyboard.press('Escape');
        await panel.waitFor({state:'hidden'});
        assert.equal(await page.evaluate(() => game.sect.id), 'jade_purity');
        await click(leave);
        assert.match(await panel.innerText(), /Расследование/);
        assert.doesNotMatch(await panel.innerText(), /Весн|Крестьянин|Лю/);
        await click(panel.getByRole('button', { name: 'Отмена' }));
        assert.equal(await panel.isVisible(), false);
        await click(leave);
        await page.evaluate(() => { game.realmIndex = 1; confirmLeaveSect(); });
        assert.equal(await page.evaluate(() => game.sect.id), 'jade_purity');
        assert.equal(await leave.isDisabled(), true);
        console.log('PASS Нет тупика без второй школы. Подтверждение проверяет условия повторно и не выдаёт будущие открытия');

        await page.evaluate(() => {
            game.realmIndex = 7;
            game.prestige.totalRebirths = 1;
            game.years = 350;
            game.birthYear = 150;
            game.flags.met_elder_liu = true;
            game.flags.sect_crisis_step = 2;
            game.prestige.spring = { marks: { seed: { year: 80, life: 1 } }, interval: { end: 100, birth: 150 } };
            for (const key of ['home', 'lake', 'gift', 'herd', 'memory', 'open']) game._markSpring(key);
            renderSects();
        });
        await click(leave);
        assert.match(await panel.innerText(), /Погоня за Лю/);
        assert.match(await panel.innerText(), /Новые дары Вечной Весны закрыты до перерождения. Полученные останутся/);
        await click(yes);
        assert.match(await jade.innerText(), /предали эту секту/);
        assert.equal(await jade.getByRole('button').count(), 0);
        await page.reload();
        await page.evaluate(() => { game.stop(); switchTab('sect'); });
        assert.match(await jade.innerText(), /только после перерождения/);
        await click(lake.getByRole('button', { name: 'Вступить' }));
        assert.match(await page.locator('.sect-active-header .sect-betrayal-note').innerText(), /Предательство.*Нефрит.*Вторую школу нельзя покинуть/);
        assert.equal(await leave.count(), 0);
        console.log('PASS Предательство видно после загрузки на карточке первой школы и в заголовке второй. Повторного выхода нет');

        await page.evaluate(() => {
            game._markSpring('breath');
            switchTab('adventures');
            updateUI();
            saveGame();
        });
        await openNotes();
        assert.match(await spring.innerText(), /Весна III.*Новые ступени закрыты/);
        assert.match(await spring.innerText(), /дверь узнице или медитируйте в Бездне/);
        assert.doesNotMatch(await spring.innerText(), /Из журнала караула/);
        await page.reload();
        await page.evaluate(() => {
            game.stop();
            if (!game.rebirth('peasant')) throw Error('Перерождение недоступно');
            game.selectSpiritualRoot('common');
            game.stop();
            document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
            switchTab('adventures');
            updateUI();
        });
        await openNotes();
        assert.match(await spring.innerText(), /Повторите испытание/);
        assert.doesNotMatch(await spring.innerText(), /Вы предали секту/);
        await page.evaluate(() => {
            game.recordSpringTrial({ id: 'ascend2_forgotten_ruins', flags: { opened: true } });
            updateUI();
        });
        assert.match(await spring.innerText(), /IV · Воздух/);
        await click(page.locator('#lore-close'));
        await page.evaluate(() => {
            game.realmIndex = 4;
            game.joinSect('jade_purity');
            switchTab('sect');
            updateUI();
        });
        await click(leave);
        assert.doesNotMatch(await panel.innerText(), /Вечн[а-я]+ Весн/);
        await click(yes);
        assert.equal(await page.evaluate(() => game.getSpringLevel(true)), 4);
        console.log('PASS Отметки Воздуха сохраняются. Повтор в следующей жизни даёт IV, последующее предательство её не отнимает');

        // Отметки можно собрать до первого возвращения в Рощу. Тогда один
        // поход может завершить сразу четыре ступени, включая ещё скрытую I.
        await page.evaluate(() => {
            game.reset();
            game.selectSpiritualRoot('common');
            game.stop();
            document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
            Object.assign(game, { realmIndex: 7, birthYear: 150, years: 350, stones: 500 });
            game.prestige.totalRebirths = 1;
            game.prestige.spring = { marks: { seed: { year: 80, life: 1 } }, interval: { end: 100, birth: 150 } };
            for (const key of ['lake', 'gift', 'herd', 'memory', 'open', 'breath']) game._markSpring(key);
            game.milestones.push('ten_breakthroughs');
            game.joinSect('jade_purity');
            switchTab('sect');
            updateUI();
        });
        await click(leave);
        assert.match(await panel.innerText(), /В этой жизни ива/);
        assert.doesNotMatch(await panel.innerText(), /Весн|Крестьянин|Огонь|Воздух/);
        await click(yes);
        const forest = () => page.evaluate(() => {
            game.realmIndex = 5;
            game.stones = 500;
            if (!game.startExpedition('spirit_forest')) throw Error('Поход в Лес недоступен');
            game.years += game.getAdjustedExpeditionDuration();
            game.tickExpedition();
            switchTab('adventures');
            updateUI();
        });
        await forest();
        const grove = page.locator('#adventures-list section.spring-card');
        const retries = () => page.locator('#adventures-list [data-spring-retry], #lore-book[open] [data-spring-retry]').evaluateAll(
            rows => rows.map(row => Number(row.dataset.springRetry)));
        assert.match(await grove.innerText(), /Роща Ожидания/);
        assert.match(await grove.innerText(), /Сажать семя заново не нужно/);
        assert.doesNotMatch(await grove.innerText(), /Весн|Крестьянин|Огонь|Воздух/);
        assert.deepEqual(await retries(), [1, 2, 3, 4]);
        await page.evaluate(() => saveGame());
        await page.reload();
        await page.evaluate(() => {
            game.stop();
            if (!game.rebirth('peasant')) throw Error('Не удалось начать следующую жизнь');
            game.selectSpiritualRoot('common');
            game.stop();
            document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
            switchTab('adventures');
            updateUI();
        });
        assert.match(await grove.innerText(), /с добычей из Леса Духовных Трав/);
        assert.equal(await grove.getByRole('button').count(), 0);
        await forest();
        await openNotes();
        assert.deepEqual(await retries(), [2, 3, 4]);
        assert.match(await spring.innerText(), /Весна I · Земля/);
        assert.match(await spring.innerText(), /Поделитесь ци с озером или оставьте Праотцу подношение/);
        assert.match(await spring.innerText(), /водопоя или соберите кристаллы памяти/);
        console.log('PASS Возвращение к иве после предательства не открывает тело. Следующий успешный поход даёт Землю без повторной посадки');

        const repeat = (id, flag) => page.evaluate(({ id, flag }) => {
            game.recordSpringTrial({ id, flags: { [flag]: true } });
            updateUI();
        }, { id, flag });
        await repeat('ascend_forgotten_ruins', 'ascended_practical');
        assert.deepEqual(await retries(), [2, 4]);
        assert.match(await spring.innerText(), /Весна I · Земля/);
        await repeat('ascend2_spirit_forest', 'gifted_qi');
        assert.deepEqual(await retries(), [4]);
        assert.match(await spring.innerText(), /Весна III · Вода/);
        await repeat('ascend_demon_abyss', 'meditated');
        assert.deepEqual(await retries(), []);
        assert.match(await spring.innerText(), /Весна IV · Воздух/);
        assert.doesNotMatch(await spring.innerText(), /Повторите испытание|предали секту/);
        console.log('PASS II–IV подтверждаются раздельно в любом порядке. В карточке остаются только нужные повторы');
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
