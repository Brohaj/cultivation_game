const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const preview = page.locator('#legacy-preview');
        const memory = preview.locator('#legacy-technique-choice');
        const armor = preview.locator('#legacy-armor-first');
        let passed = 0;
        async function check(name, run) {
            await run();
            console.log('PASS ' + name);
            passed++;
        }
        async function prepare(body) {
            await page.evaluate(id => {
                game.reset();
                game.selectSpiritualRoot('common');
                game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                game.realmIndex = 7;
                game.years = 200;
                game.prestige.lastBody = id;
                game.prestige.qualifiedRebirths = game.prestige.totalRebirths = 5;
                game.learnTechnique('basic_breathing');
                game.learnTechnique('iron_body');
                game.techLevels.basic_breathing = 3;
                game.techLevels.iron_body = 5;
                updateUI();
            }, body);
        }
        async function startLife() {
            await page.locator('.btn-rebirth-go').click();
            await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
            await page.locator('#btn-accept-root').click();
            await page.evaluate(() => game.stop());
        }

        await check('Предпросмотр учитывает единственное место для артефакта и выбор брони на узком экране', async () => {
            await prepare('wanderer_disciple');
            await page.evaluate(() => {
                game.realmIndex = 10;
                game.prestige.qualifiedRebirths = game.prestige.totalRebirths = 10;
                game.prestige.permanentMilestones.push('age_10000');
                game.prestige.moonArmorPriority = true;
                game.prestige.karmaUpgrades.artifactMemory = 1;
                game.learnTechnique('body_masters_legacy');
                game.techLevels.body_masters_legacy = 3;
                const sword = game.generateArtifact('rare', 'weapon');
                sword.name = 'Клинок Северного Ветра';
                const armor = game.generateArtifact('common', 'armor');
                armor.name = 'Доспех Тысячи Весен';
                armor.effects = { lifespan: 4 };
                for (const item of [sword, armor]) {
                    game.addArtifact(item);
                    game.equipArtifact(item.id);
                }
                showRebirthModal(false);
            });
            assert.equal(await armor.isChecked(), false);
            assert.match(await preview.textContent(), /Клинок Северного Ветра/);
            assert.equal(await memory.locator('option[value="body_masters_legacy"]').count(), 0);
            assert.equal(await memory.inputValue(), 'iron_body');
            for (const width of [1280, 390, 320]) {
                await page.setViewportSize({ width, height: 840 });
                assert.equal(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
                assert.equal(await memory.evaluate(el => {
                    const rect = el.getBoundingClientRect();
                    return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth + 1;
                }), true);
            }
            await memory.selectOption('basic_breathing');
            await armor.click();
            assert.equal(await armor.isChecked(), true);
            assert.match(await preview.innerText(), /Базовая Техника Дыхания.*×2.*ур\. 3/);
            assert.match(await preview.textContent(), /Доспех Тысячи Весен/);
            assert.doesNotMatch(await preview.textContent(), /Клинок Северного Ветра/);
            await page.locator('.body-card[onclick="selectBody(\'golden_arhat\')"] .body-name').click();
            assert.equal(await armor.count(), 0);
            assert.match(await preview.innerText(), /2 из 2/);
            assert.match(await preview.innerText(), /Клинок Северного Ветра/);
            assert.match(await preview.innerText(), /Доспех Тысячи Весен/);
            await page.locator('.body-card[onclick="selectBody(\'peasant\')"] .body-name').click();
            assert.equal(await armor.isChecked(), true);
            assert.equal(await memory.inputValue(), 'basic_breathing');
        });

        await check('Перезагрузка сохраняет оба решения. Броня остаётся надетой, а Дыхание получает ускорение', async () => {
            await page.reload();
            assert.equal(await armor.isChecked(), true);
            assert.equal(await memory.inputValue(), 'basic_breathing');
            await startLife();
            assert.deepEqual(await page.evaluate(() => [
                game.artifacts.map(a => a.name), game.equippedArtifacts.armor?.name, game.equippedArtifacts.weapon,
                game.techniques, game.techLevels.basic_breathing, game.bodyLegacy.trainingTarget,
                game.getTechniqueMemoryMultiplier('basic_breathing'), game.getTechniqueMemoryMultiplier('iron_body')
            ]), [['Доспех Тысячи Весен'], 'Доспех Тысячи Весен', null, ['basic_breathing'], 1, 3, 2, 1]);
            await page.setViewportSize({ width: 1280, height: 840 });
        });

        await check('Отшельник и Книга прошлых жизней дают одну выбранную технику сразу второго уровня', async () => {
            await prepare('dao_hermit');
            await page.evaluate(() => {
                game.prestige.karmaUpgrades = { pathMemory: 1, pastLifeBook: 1 };
                game.techLevels.iron_body = 2;
                showRebirthModal(false);
            });
            const book = page.locator('#inherited-technique-choice');
            await memory.selectOption('iron_body');
            assert.equal(await book.inputValue(), 'basic_breathing');
            assert.match(await preview.innerText(), /предстоит получить заново/);
            await book.selectOption('iron_body');
            assert.match(await preview.innerText(), /уже выбрана для начала пути/);
            await page.reload();
            assert.equal(await book.inputValue(), 'iron_body');
            assert.equal(await memory.inputValue(), 'iron_body');
            await startLife();
            assert.deepEqual(await page.evaluate(() => [
                game.techniques, game.techLevels.iron_body, !!game.bodyLegacy?.familiarId
            ]), [['iron_body'], 2, false]);
        });

        await check('Предпросмотр Сына Торговца совпадает с выплатой и остатком в тайнике', async () => {
            await prepare('merchant_son');
            await page.evaluate(() => {
                game.stones = 786;
                showRebirthModal(false);
            });
            assert.equal(await memory.count(), 0);
            assert.equal(await armor.count(), 0);
            assert.match(await preview.innerText(), /Камни \+78\b/);
            await startLife();
            assert.deepEqual(await page.evaluate(() => [game.stones, game.prestige.lastLifeResources.stones]), [78, 708]);
        });
        assert.deepEqual(errors, []);
        console.log(passed + ' body legacy browser checks passed, 0 page errors');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
