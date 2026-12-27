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

        async function beginLife() {
            await accept.click();
            assert.equal(await page.locator('.modal-overlay.active').count(), 0);
            assert.equal(await page.evaluate(() => Boolean(game.spiritualRoot && game.tickTimer && game.yearTimer && !game._paused)), true);
            await page.evaluate(() => game.stop());
        }

        await beginLife();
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
        await beginLife();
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

        await page.evaluate(() => {
            game.reset(); game.stop(); game.selectSpiritualRoot('common');
            game.realmIndex = 5; game.years = 200; game.strength = 1; game.stones = 50;
            game.joinSect('jade_purity');
            game.flags.ancient_step = 3; game.flags.sect_crisis_step = 2;
            game.addAdventureRumor('crane_peak'); game.addAdventureRumor('elder_betrayal');
            switchTab('adventures'); updateUI();
        });
        const peak = page.locator('#adventure-card-crane_peak');
        const trail = page.locator('#adventure-card-elder_betrayal');
        assert.doesNotMatch(await peak.innerText(), /голем|тоннел|страж|мощь|босс/i);
        assert.doesNotMatch(await trail.innerText(), /\sЛю(?:\s|[.,])|предател|ущелье|мощь|босс/i);
        await page.evaluate(() => {
            EVENT_CHAINS.find(e => e.chainId === 'ancient' && e.step === 4).effect(game);
            EVENT_CHAINS.find(e => e.chainId === 'sect_crisis' && e.step === 3).effect(game);
            renderAdventures();
        });
        assert.match(await peak.innerText(), /голем/i);
        assert.match(await trail.innerText(), /старейшина Лю/i);
        for (const card of [peak, trail]) {
            assert.doesNotMatch(await card.innerText(), /мощь|босс|тоннел|подношен|награда|алтарь/i);
        }
        await peak.locator('button').click();
        await peak.locator('.adventure-choice-reqs').first().waitFor();
        assert.match(await peak.innerText(), /Боевая мощь: нужно \d+/);
        assert.match(await peak.innerText(), /Цена: 50 камней/);
        assert.deepEqual(errors, []);
        console.log('PASS Слухи помнят встречу, проверка и цена видны на этапе выбора');

        await page.evaluate(() => {
            game.expeditionCompletions.spirit_forest = 10;
            game.addAdventureRumor('ascend_spirit_forest');
            renderAdventures();
        });
        const rumors = page.locator('.adventure-rumor');
        assert.ok(await rumors.count() >= 2);
        assert.equal(await rumors.locator('button').count(), 0);
        assert.equal(await page.getByText('Сначала завершите текущее приключение', { exact: true }).count(), 1);
        assert.match(await page.locator('#adventure-card-ascend_spirit_forest').innerText(), /300 камней, 50 эссенции, 50 пыли/);
        assert.doesNotMatch((await rumors.allInnerTexts()).join(' '), /путь секты|Дао уже на пределе/);
        await page.evaluate(() => {
            game.daoLevel = game.getDaoLevelCap();
            game.daoProgress = game.daoNeeded() - 1;
            renderAdventures();
        });
        assert.doesNotMatch((await rumors.allInnerTexts()).join(' '), /путь секты|Дао уже на пределе/);
        assert.deepEqual(errors, []);
        console.log('PASS У слухов одна общая подсказка о занятом герое, цены остаются на карточках');

        await page.evaluate(() => {
            game.reset(); game.stop(); game.selectSpiritualRoot('common');
            game.realmIndex=3; game.years=370; game.spirit=20;
            game.addAdventureRumor('abandoned_temple'); game.acceptAdventure('abandoned_temple');
            game.chooseAdventureOption(0,1); game.chooseAdventureOption(0,2);
            switchTab('adventures'); updateUI();
        });
        await page.getByRole('button',{name:/Поклониться и уйти/}).click();
        assert.match(await page.locator('.adventure-last-ending').innerText(),/девять лет/);
        await page.evaluate(() => {game.years+=9; game.tickAdventures(); updateUI();});
        await page.locator('#adventure-card-ninth_lantern button').click();
        await page.getByRole('button',{name:/Поселиться в девятом доме/}).click();
        assert.equal(await page.evaluate(()=>game.hasTechnique('ninth_flame')),false);
        await page.evaluate(() => {game.years+=3; game.tickAdventures(); updateUI();});
        assert.match(await page.locator('.adventure-last-items').innerText(),/Девятый огонь/);
        await page.evaluate(() => switchTab('techniques'));
        const flame = await page.locator('#tech-card-ninth_flame').innerText();
        assert.match(flame,/Дао/);
        assert.match(flame,/Сохранение ци/);
        assert.deepEqual(errors, []);
        console.log('PASS Поклон открывает Девятый фонарь. После трёх зим доступна техника хранителей');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
