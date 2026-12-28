// Временный профиль Chromium, включая ручную посадку и настоящую перезагрузку.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({headless:true});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:900}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(5000);
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        await page.locator('#btn-accept-root').click();
        await page.evaluate(() => {
            game.stop();
            Object.assign(game, {realmIndex:5, stones:4000, daoEssence:500, artifactDust:500});
            game.expeditionCompletions.spirit_forest = 10;
            game.syncEarnedDepths();
            game.acceptAdventure('ascend_spirit_forest');
            game.chooseAdventureOption(0,0);
            game.chooseAdventureOption(0,1);
            game.years+=25;
            game.tickAdventures();
            switchTab('adventures');
            updateUI();
        });
        const place = page.locator('#adventures-list .spring-card');
        await place.getByRole('button',{name:'Оставить семя в Роще Ожидания'}).click();
        await place.getByRole('button').waitFor({state:'detached'});
        assert.match(await place.innerText(), /Семя посажено/);
        await page.reload();
        await page.evaluate(() => {game.stop();switchTab('expeditions')});
        const layouts = await page.locator('#layout-switch option').evaluateAll(list => list.map(el => el.value));
        const checkTrips = async () => {
            for (const layout of layouts) {
                await page.selectOption('#layout-switch', layout);
                await page.evaluate(() => { switchTab('expeditions'); updateUI(); });
                assert.equal(await page.locator('#expeditions-list .spring-card').count(), 0, layout);
                assert.doesNotMatch(await page.locator('#expeditions-list').innerText(), /Вечная Весна|Семя посажено/);
            }
        };
        await checkTrips();
        await page.evaluate(() => switchTab('adventures'));
        assert.match(await place.innerText(), /Семя посажено/);
        assert.equal(await place.getByRole('button').count(),0);
        await page.evaluate(() => showRebirthModal(false));
        const names = page.locator('.body-card .body-name');
        assert.equal(await names.filter({hasText:'Обычный Крестьянин'}).count(), 1);
        assert.equal(await names.filter({hasText:'Вечная Весна'}).count(), 0);
        const end = await page.evaluate(() => game.years);
        await page.locator('.btn-rebirth-go').click();
        await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
        await page.locator('#btn-accept-root').click();
        const rings = await page.evaluate(() => {
            game.stop();
            game.stones=500;
            game.realmIndex=5;
            game.startExpedition('spirit_forest');
            game.years+=game.getAdjustedExpeditionDuration();
            game.tickExpedition();
            switchTab('expeditions');
            updateUI();
            return game.birthYear;
        }) - end;
        await checkTrips();
        await page.evaluate(() => switchTab('adventures'));
        assert.equal(await place.count(), 0);
        assert.equal(await page.locator('#body-name').textContent(), 'Обычный Крестьянин');
        await page.locator('#btn-findings').click();
        await page.locator('#lore-book [data-region="personal"]').click();
        const card = page.locator('#lore-personal .willow-notes');
        await card.waitFor();
        await page.evaluate(() => updateUI());
        assert.match(await card.innerText(), new RegExp('Число колец — '+rings));
        assert.match(await card.innerText(), /Озеро под корнями/);
        assert.doesNotMatch(await card.innerText(), /Сердце Бездны|кристалл памяти/);
        assert.match(await page.locator('#lore-personal').innerText(), /· Вечная Весна/);
        assert.match(await page.locator('#lore-personal').innerText(), /При перерождении вместо Крестьянина/);
        await page.locator('#lore-close').click();
        await page.evaluate(() => {game.pills = 2; game.milestones.push('realm_5','stones_100'); showRebirthModal(false);});
        const merchant = page.locator('.body-card').filter({hasText:'Сын Торговца'});
        const spring = page.locator('.body-card').filter({hasText:'Вечная Весна'});
        for (const layout of layouts) {
            await page.selectOption('#layout-switch', layout);
            assert.equal(await names.filter({hasText:'Обычный Крестьянин'}).count(), 0);
            assert.equal(await names.filter({hasText:'★ Вечная Весна I · Земля'}).count(), 1);
            assert.doesNotMatch(await page.locator('.bodies-section').innerText(), /II · Огонь|35% потерянной ци/);
            await merchant.locator('.body-desc').first().click();
            assert.equal(await page.evaluate(() => game.pendingRebirth.bodyId), 'merchant_son');
            await spring.locator('.body-desc').first().click();
            assert.equal(await page.evaluate(() => game.pendingRebirth.bodyId), 'peasant');
        }
        assert.match(await page.locator('#legacy-preview').innerText(), /Обычный Крестьянин → Вечная Весна I/);
        await names.filter({hasText:'Вечная Весна'}).click();
        await page.reload();
        await page.evaluate(() => game.stop());
        assert.match(await page.locator('.body-card.selected .body-name').innerText(), /★ Вечная Весна I/);
        assert.equal(await page.evaluate(() => game.getSpringLevel()), 0);
        await page.locator('.btn-rebirth-go').click();
        await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
        await page.locator('#btn-accept-root').click();
        await page.evaluate(() => {game.stop();updateUI();});
        assert.match(await page.locator('#body-name').textContent(), /★ Вечная Весна I/);
        assert.equal(await page.evaluate(() => game.getSpringLevel()), 1);
        await page.evaluate(() => {
            game.realmIndex=5;
            for (const [id, [,flag]] of Object.entries(SPRING_TRIALS)) {
                game.recordSpringTrial({id,flags:{[flag]:true}});
            }
            updateUI();
            saveGame();
        });
        await page.locator('#body-name').filter({hasText:'★ Вечная Весна IV'}).waitFor();
        assert.equal(await page.evaluate(() => game.getSpringLevel()), 4);
        assert.match(await page.locator('#v2-breakthrough-risk').textContent(), /опыт Дао сохранится/);
        await page.reload();
        await page.evaluate(() => {game.stop();showRebirthModal(false)});
        assert.equal(await spring.count(), 1);
        assert.doesNotMatch(await page.locator('.bodies-section').innerText(), /Обычный Крестьянин/);
        assert.match(await spring.innerText(), /★ Вечная Весна IV/);
        assert.match(await spring.innerText(), /35% потерянной ци/);
        await merchant.click();
        await page.locator('.btn-rebirth-go').click();
        await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
        await page.locator('#btn-accept-root').click();
        assert.deepEqual(await page.evaluate(() => [game.prestige.lastBody, game.getSpringLevel(true), game.getSpringLevel()]),
            ['merchant_son', 4, 0]);
        assert.deepEqual(errors,[]);
        console.log('PASS Ива в Летописи, выбор Весны вместо Крестьянина, загрузка между выбором и новой жизнью, дары I–IV');
    } finally {
        await browser.close();
    }
})().catch(err => {console.error(err); process.exitCode = 1;});
