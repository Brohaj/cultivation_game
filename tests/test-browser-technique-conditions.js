// Выбор на Ядре, повторное открытие сохранения и условия в карточках техник.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const panel = page.locator('#core-technique-offer');
        const learn = id => panel.locator(`[data-core-technique="${id}"]`);
        const card = id => page.locator('#tech-card-' + id);
        const status = id => card(id).locator('.tech-condition-status').innerText();
        const equipped = () => page.evaluate(() => game.equippedTechniques);
        async function reload() {
            await page.reload();
            await page.evaluate(() => { game.stop(); switchTab('techniques'); });
        }
        async function prepare() {
            await page.evaluate(() => {
                game.reset();
                game.selectSpiritualRoot('common');
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                game.realmIndex = 2;
                game.subLevel = SUB_LEVELS;
                game.years = 90;
                game.learnTechnique('basic_breathing');
                game.joinSect('jade_purity');
                switchTab('techniques');
                updateUI();
            });
        }

        await prepare();
        assert.equal(await panel.isVisible(), false);
        assert.equal(await card('basic_breathing').locator('.tech-condition').count(), 0);
        assert.doesNotMatch(await card('basic_breathing').innerText(), /С Золотого Ядра|Откроется на ступени/);
        const initial = await equipped();
        assert.deepEqual(initial, ['basic_breathing', 'jade_meditation']);
        const price = await page.evaluate(() => {
            game.addQi(game.qiNeeded());
            game.breakthrough();
            game.daoEssence = 0;
            updateUI();
            return game.getCoreTechniqueOffer().price;
        });
        assert.equal(await panel.isVisible(), true);
        assert.ok(await card('basic_breathing').locator('.tech-condition').isVisible());
        assert.match(await page.locator('#tech-count').innerText(), /выбор/);
        assert.equal(await panel.locator('button:enabled').count(), 2);
        assert.match(await panel.innerText(), /Все места заняты/);
        assert.match(await panel.innerText(), /\+50%.*Дао/);
        assert.match(await panel.innerText(), /⅓/);
        assert.ok((await panel.innerText()).includes(price + ' эссенции'));
        assert.match(await status('basic_breathing'), /действует/);
        for (const width of [320, 390, 1280]) {
            await page.setViewportSize({ width, height: 840 });
            assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        }

        await learn('stone_meditation').click();
        await card('stone_meditation').waitFor();
        assert.deepEqual(await equipped(), initial);
        assert.doesNotMatch(await page.locator('#tech-count').innerText(), /выбор/);
        assert.equal(await learn('iron_body').isDisabled(), true);
        assert.equal(await learn('stone_meditation').count(), 0);
        await reload();
        assert.equal(await learn('iron_body').isDisabled(), true);
        assert.match(await learn('iron_body').innerText(), new RegExp(price + ' эссенции'));
        await page.evaluate(n => { game.daoEssence = n - 1; updateTickUI(); }, price);
        assert.match(await panel.innerText(), /Не хватает 1 эссенции/);
        assert.doesNotMatch(await panel.innerText(), /Лес Духовных Трав|Пещеру Древнего Зверя/);
        await page.evaluate(() => { game.daoEssence += 1; updateTickUI(); });
        assert.doesNotMatch(await panel.innerText(), /Пещеру Древнего Зверя/);
        assert.equal(await learn('iron_body').isEnabled(), true);
        await learn('iron_body').click();
        await card('iron_body').waitFor();
        assert.equal(await panel.isVisible(), false);
        await reload();
        assert.equal(await panel.isVisible(), false);
        assert.deepEqual(await equipped(), initial);
        assert.equal(await page.evaluate(() => game.daoEssence), 0);
        console.log('PASS Выбор на Ядре, цена второй техники и сохранение активной сборки');

        await card('basic_breathing').locator('.btn-unequip').click();
        await card('iron_body').locator('.btn-equip').click();
        await card('iron_body').locator('.btn-unequip').waitFor();
        await page.evaluate(() => { game.addQi(game.qiNeeded() / 2); updateTickUI(); });
        assert.match(await status('iron_body'), /50%.*16,7%/);
        await card('iron_body').locator('.btn-unequip').click();
        await card('iron_body').locator('.btn-equip').waitFor();
        assert.equal(await status('iron_body'), 'Заряд 50%');
        await card('stone_meditation').locator('.btn-equip').click();
        await card('stone_meditation').locator('.btn-unequip').waitFor();
        assert.match(await status('stone_meditation'), /Ци ещё не полна/);
        await page.evaluate(() => { game.addQi(game.qiNeeded()); updateTickUI(); });
        assert.match(await status('stone_meditation'), /действует/);
        await card('stone_meditation').locator('.tech-condition').focus();
        assert.match(await page.locator('#v2-floating-tooltip').innerText(), /Развитие духа/);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { game.daoLevel = game.getRequiredDaoLevel(); updateTickUI(); });
        assert.match(await status('stone_meditation'), /Дао уже достаточно/);
        const outcome = await page.evaluate(() => {
            const random = Math.random;
            try {
                Math.random = () => .99999;
                return game.breakthrough().result;
            } finally { Math.random = random; }
        });
        assert.equal(outcome, 'fail');
        assert.match(await status('basic_breathing'), /Попытка уже была/);
        console.log('PASS Заряд, профильная практика и первая попытка на подуровне');

        await prepare();
        await page.evaluate(() => {
            game.unequipTechnique('jade_meditation');
            game.learnTechnique('iron_body');
            game.unequipTechnique('iron_body');
            game.bodyLegacy = { familiarId: 'stone_meditation' };
            game.realmIndex = 3;
            game.subLevel = 2;
            updateUI();
        });
        assert.equal(await panel.locator('button').count(), 1);
        assert.match(await learn('stone_meditation').innerText(), /бесплатно/);
        const preview = await panel.locator('.core-technique-bonus').innerText();
        await learn('stone_meditation').click();
        await panel.waitFor({ state: 'hidden' });
        assert.deepEqual(await equipped(), ['basic_breathing', 'stone_meditation']);
        assert.equal(await card('stone_meditation').locator('.tech-effects-inline').innerText(), preview);
        await prepare();
        await page.evaluate(() => {
            game.realmIndex = 3;
            game.subLevel = 1;
            updateUI();
        });
        await learn('iron_body').click();
        await card('iron_body').waitFor();
        assert.equal(await learn('stone_meditation').isDisabled(), true);
        await page.evaluate(() => { game.learnTechnique('stone_meditation'); updateTickUI(); });
        assert.equal(await panel.isVisible(), false);
        assert.equal(await card('stone_meditation').isVisible(), true);
        assert.deepEqual(await equipped(), initial);
        assert.deepEqual(errors, []);
        console.log('PASS Изучение из других источников до и после выбора, заполнение свободного места');

        await prepare();
        const breathing = card('basic_breathing');
        const turnOff = breathing.locator('.btn-unequip');
        const xp = breathing.locator('.tech-xp-nums');
        async function checkTurnOff() {
            assert.equal(await turnOff.textContent(), '−');
            assert.match(await turnOff.getAttribute('aria-label'), /Отключить/);
            assert.equal(await turnOff.getAttribute('title'), null);
            assert.equal(await page.locator('#techniques-list .tech-xp-loss').count(), 0);
            assert.doesNotMatch(await page.locator('#techniques-list').innerHTML(), /опыт[^<>]*сгорит|уровень и качество сохранятся/i);
        }
        await checkTurnOff();
        const rect = await turnOff.boundingBox();
        await turnOff.focus();
        await page.evaluate(() => {game.tick(.1); updateTickUI();});
        await checkTurnOff();
        assert.match(await xp.innerText(), /^<1\//);
        assert.ok(await turnOff.evaluate(el => document.activeElement === el));
        assert.deepEqual(await turnOff.boundingBox(), rect);
        await page.evaluate(() => {
            game.techLevels.basic_breathing = 2;
            game.techXP.basic_breathing = 78.9;
            game.techXP.jade_meditation = 15;
            updateTickUI();
            saveGame();
        });
        assert.match(await xp.innerText(), /^78\//);
        await checkTurnOff();
        assert.equal(await card('jade_meditation').locator('.btn-unequip').textContent(), '−');
        await turnOff.click();
        await breathing.locator('.btn-equip').waitFor();
        await reload();
        assert.deepEqual(await equipped(), ['jade_meditation']);
        assert.match(await xp.innerText(), /^0\//);
        assert.equal(await page.evaluate(() => game.techXP.basic_breathing), 0);
        assert.match(await breathing.locator('.tech-level').innerText(), /Уровень 2\//);
        assert.equal(await page.evaluate(() => game.techXP.jade_meditation), 15);
        await breathing.locator('.btn-equip').click();
        await turnOff.waitFor();
        await reload();
        assert.ok((await equipped()).includes('basic_breathing'));
        await checkTurnOff();
        await page.evaluate(() => {
            game.techXP.basic_breathing = game.techXpNeeded('basic_breathing') - 1;
            updateTickUI();
        });
        await checkTurnOff();
        await page.evaluate(() => {
            // Последний тик может оставить излишек опыта после достижения максимума.
            game.techXP.basic_breathing = 0.1;
            game.techLevels.basic_breathing = TECHNIQUES.find(t => t.id === 'basic_breathing').maxLevel;
            updateTickUI();
        });
        await checkTurnOff();
        assert.deepEqual(errors, []);
        console.log('PASS Снятие через «−» сбрасывает только опыт снятой техники, уровень и выбор сохраняются');

        await prepare();
        const lore = id => card(id).locator('.v2-tech-lore').textContent();
        const initialLore = await lore('basic_breathing');
        const stories = await page.evaluate(() => {
            game.realmIndex = 5;
            game.subLevel = 1;
            game.daoEssence = 1000;
            game.unequipTechnique('jade_meditation');
            const expected = {};
            for (const id of ['basic_breathing', 'stone_meditation', 'iron_body']) {
                if (!game.hasTechnique(id)) game.learnTechnique(id);
                if (!game.isTechEquipped(id)) game.equipTechnique(id);
                const tech = TECHNIQUES.find(t => t.id === id);
                game.techLevels[id] = tech.maxLevel;
                if (!game.ascendTechnique(id)) throw new Error('Не удалось вознести ' + id);
                expected[id] = tech.ascendDescriptions[tech.tier];
                game.unequipTechnique(id);
            }
            updateUI();
            saveGame();
            return expected;
        });
        assert.notEqual(stories.basic_breathing, initialLore);
        for (const [id, text] of Object.entries(stories)) assert.equal(await lore(id), text);
        await reload();
        for (const [id, text] of Object.entries(stories)) assert.equal(await lore(id), text);
        await prepare();
        assert.equal(await lore('basic_breathing'), initialLore);
        assert.deepEqual(errors, []);
        console.log('PASS У трёх техник меняется предание по качеству. Загрузка и новая игра показывают верный текст');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
