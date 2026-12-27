const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch({headless: true});
    try {
        const page = await browser.newPage({viewport: {width: 1500, height: 1100}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.join(PROJECT_ROOT, 'index.html')).href);
        await page.evaluate(() => {
            game.reset(); game.stop();
            document.querySelectorAll('.modal-overlay.active').forEach(el => el.classList.remove('active'));
            game.selectSpiritualRoot('common'); game.learnTechnique('basic_breathing');
            game.realmIndex = 7; game.subLevel = 2; game.strength = game.spirit = 1000;
            game.stones = 10000; game.years = 2000; game.birthYear = 1000; game.qi = 0;
            game.joinSect('jade_purity'); game.sect.contribution = 8000; game.sect.rank = game.getSectRankIndex();
            game.prestige.expeditionsCompleted = 49;
            game.worldEvent = null; Math.random = () => .5;
            switchTab('expeditions'); updateUI();
        });
        let passed = 0;
        async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
        async function click(control) {
            await control.click();
            // Обновление карточек отложено до завершения обработки pointerup.
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
        }
        const tab = id => page.evaluate(id => { switchTab(id); updateUI(); }, id);
        const checkExpeditionText = async () => {
            const list = page.locator('#expeditions-list');
            assert.equal(await list.locator('.v2-section-intro,.expedition-ascend-progress,.expedition-locked').count(), 0);
            assert.doesNotMatch(await list.innerText(), /Опытный странник|автопрактик|успешных походов|расписание|вручную|в пути —|\d+\/50|откроется на ступени|\?{3}/i);
        };
        const forest = page.locator('.expedition-card[data-location="spirit_forest"]').getByRole('button', {name: /Отправиться/});
        const traveler = page.locator('#milestones-list .mile-item').filter({hasText: 'Опытный странник'});
        await check('При 49/50 медитация в пути приостановлена, тренировку можно выбрать вручную', async () => {
            await checkExpeditionText();
            await tab('milestones');
            assert.match(await traveler.innerText(), /49\/50/);
            assert.match(await traveler.getAttribute('class'), /\blocked\b/);
            await tab('expeditions');
            await click(forest);
            await page.evaluate(() => saveGame());
            await page.reload();
            await tab('cultivation');
            assert.deepEqual(await page.evaluate(() => [game.currentActivity, game.expedition.autoPractice]), ['meditation', false]);
            assert.equal(await page.locator('#v2-activity-help').count(), 0);
            assert.equal(await page.locator('#activity-info-meditation').innerText(), 'Приостановлена');
            assert.doesNotMatch(await page.locator('#activity-info-meditation').getAttribute('title') || '', /Опытный странник|автопрактик|49\/50/i);
            assert.equal(await page.locator('#qi-rate').innerText(), '0');
            await click(page.locator('.activity-row[data-activity="body"]'));
            assert.equal(await page.evaluate(() => game.currentActivity), 'body');
            await page.evaluate(() => game._failExpedition());
            assert.equal(await page.evaluate(() => game.prestige.expeditionsCompleted), 49);
        });
        await check('Купленное расписание самостоятельно выбирает занятие и до открытия награды', async () => {
            await page.evaluate(() => { game.prestige.karmaUpgrades.practiceSchedule = 1; updateUI(); });
            await click(page.locator('#practice-plan-start'));
            assert.equal(await page.evaluate(() => game.currentActivity), 'meditation');
            await tab('expeditions');
            await click(forest);
            await checkExpeditionText();
            assert.deepEqual(await page.evaluate(() => [game.currentActivity, game.expedition.autoPractice]), ['dao', false]);
            await page.evaluate(() => game._failExpedition());
            await tab('cultivation');
            await click(page.locator('#practice-plan-stop'));
            await tab('expeditions');
            await checkExpeditionText();
        });
        await check('Пятидесятая победа открывает «Опытного странника» на вкладке достижений и сохраняет фильтр', async () => {
            await click(forest);
            assert.deepEqual(await page.evaluate(() => [game.currentActivity, game.expedition.autoPractice]), ['meditation', false]);
            await tab('milestones');
            await click(page.getByRole('button', {name: /Золотые/}));
            assert.match(await traveler.innerText(), /49\/50/);
            await page.evaluate(() => {
                Math.random = () => .5;
                game.years += game.getAdjustedExpeditionDuration(); game.tickExpedition();
            });
            assert.deepEqual(await page.evaluate(() => [game.prestige.expeditionsCompleted, game.hasExpeditionPractice(),
                game.prestige.permanentMilestones.includes('seasoned_traveler')]), [50, true, true]);
            assert.equal(await page.locator('.mile-filter.active').getAttribute('data-tier'), 'gold');
            assert.equal(await page.locator('.mile-item:not([data-tier="gold"]):visible').count(), 0);
            assert.ok(await traveler.isVisible());
            assert.match(await traveler.innerText(), /50\/50/);
            assert.match(await traveler.getAttribute('class'), /\bachieved\b/);
            await tab('expeditions');
            await checkExpeditionText();
        });
        const palace = () => page.locator('.expedition-card').filter({has: page.locator('.expedition-name', {hasText: 'Дворец Павшего Бессмертного'})});
        const beforePalace = await page.evaluate(() => ({qi: game.qi, stones: game.stones}));
        const preview = await page.evaluate(() => game.getExpeditionCultivationReward(LOCATIONS.find(l => l.id === 'immortal_palace')));

        await check('Дворец показывает ци, 60 лет, постижение без пояснения формулы', async () => {
            const text = await palace().innerText();
            await checkExpeditionText();
            const formatted = await page.evaluate(qi => qi.toLocaleString('ru-RU'), preview.qi);
            assert.ok(text.includes(formatted)); assert.ok(text.includes('60 лет'));
            assert.ok(text.includes('Дао:')); assert.doesNotMatch(text,/% медитации/);
            assert.equal(await palace().locator('.v2-resource-qi').innerText(), `До ${formatted} ци`);
            assert.ok(text.includes('небесный'));
        });
        await check('Один настоящий клик отправляет и сохраняет обещанные ци/Дао', async () => {
            await click(palace().getByRole('button', {name: /Отправиться/}));
            const actual = await page.evaluate(() => ({id: game.expedition?.locationId, reward: game.expedition?.cultivationReward, stones: game.stones}));
            assert.equal(actual.id, 'immortal_palace'); assert.deepEqual(actual.reward, preview);
            assert.equal(actual.stones, beforePalace.stones - 100);
            assert.equal(await page.evaluate(() => game.currentActivity), 'dao');
            await page.evaluate(() => saveGame());
        });
        await check('Перезагрузка сохраняет обещание; текущие бонусы не подменяют его', async () => {
            await page.reload();
            await page.evaluate(() => {
                game.stop(); game.spirit *= 2;
                game.worldEvent = {...WORLD_EVENTS.find(e => e.id === 'secret_realm'), startYear: game.years};
                switchTab('expeditions'); updateUI();
            });
            assert.deepEqual(await page.evaluate(() => game.expedition.cultivationReward), preview);
            assert.deepEqual(await page.evaluate(() => [game.prestige.expeditionsCompleted, game.hasExpeditionPractice(), game.currentActivity]), [50, true, 'dao']);
            assert.equal(await page.evaluate(() => game.expedition.autoPractice), true);
            assert.ok((await palace().innerText()).includes(await page.evaluate(qi => qi.toLocaleString('ru-RU'), preview.qi)));
        });
        await check('Возвращение выдаёт обещанную ци один раз и показывает фактическую награду', async () => {
            const actual = await page.evaluate(() => {
                game.years += game.getAdjustedExpeditionDuration(); game.tickExpedition();
                const first = game.qi; game.tickExpedition();
                return {first, second: game.qi, needed: game.qiNeeded(), expedition: game.expedition, rewards: game.lastExpeditionReward.rewards};
            });
            assert.equal(actual.first, Math.min(beforePalace.qi + preview.qi, actual.needed)); assert.equal(actual.second, actual.first);
            assert.ok(actual.first <= actual.needed); assert.equal(actual.expedition, null);
            assert.equal(await page.evaluate(() => game.currentActivity), 'meditation');
            assert.ok(actual.rewards.some(reward => reward.endsWith(' ци')));
            assert.ok((await page.locator('.expedition-last-items').innerText()).includes('ци'));
        });
        await check('В походе можно закрепить уже выбранную тренировку одним кликом, даже после загрузки', async () => {
            await click(palace().getByRole('button', {name: /Отправиться/}));
            await page.evaluate(() => { switchTab('cultivation'); updateUI(); });
            const spirit = page.locator('.activity-row[data-activity="dao"]');
            assert.equal(await page.evaluate(() => game.expedition.autoPractice), true);
            assert.equal(await spirit.getAttribute('aria-pressed'), 'true');
            await click(spirit);
            assert.equal(await page.evaluate(() => game.expedition.autoPractice), false);
            await page.reload();
            await page.evaluate(() => { game.stop(); game._failExpedition(); switchTab('cultivation'); updateUI(); });
            assert.equal(await page.evaluate(() => game.currentActivity), 'dao');
            assert.equal(await spirit.getAttribute('aria-pressed'), 'true');
        });
        await check('В следующей жизни автопрактика доступна с первого похода без секты', async () => {
            await page.evaluate(() => showRebirthModal(false));
            await click(page.locator('.btn-rebirth-go'));
            await click(page.locator('.root-card[onclick="selectRootUI(\'common\')"]'));
            await click(page.locator('#btn-accept-root'));
            await page.evaluate(() => { game.stop(); game.stones = 100; });
            await tab('expeditions');
            assert.deepEqual(await page.evaluate(() => [game.prestige.expeditionsCompleted, game.sect, game.currentActivity]),
                [51, null, 'meditation']);
            await checkExpeditionText();
            await click(forest);
            assert.deepEqual(await page.evaluate(() => [game.expedition.autoPractice, game.currentActivity]), [true, 'body']);
        });
        assert.deepEqual(errors, []);
        console.log(`${passed} passed, 0 failed; pageerrors=0`);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
