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
        const card = page.locator('#expeditions-list .spring-card');
        assert.match(await card.innerText(), /Семя посажено/);
        assert.equal(await card.getByRole('button').count(),0);
        const rings = await page.evaluate(() => {
            const end = game.years;
            game.rebirth('peasant');
            game.selectSpiritualRoot('common');
            game.stones=500;
            game.realmIndex=5;
            game.startExpedition('spirit_forest');
            game.years+=game.getAdjustedExpeditionDuration();
            game.tickExpedition();
            switchTab('expeditions');
            updateUI();
            return game.birthYear-end;
        });
        await card.locator('summary').click();
        await page.evaluate(() => updateUI());
        assert.match(await card.innerText(), new RegExp('Число колец — '+rings));
        assert.match(await card.innerText(), /Озеро под корнями/);
        assert.doesNotMatch(await card.innerText(), /Сердце Бездны|кристалл памяти/);
        assert.match(await page.locator('#body-name').textContent(), /★ Вечная Весна I/);
        await page.locator('#btn-findings').click();
        await page.locator('#lore-book [data-region="personal"]').click();
        assert.match(await page.locator('#lore-personal').innerText(), /· Вечная Весна/);
        await page.locator('#lore-close').click();
        await page.evaluate(() => {
            for (const [id, [,flag]] of Object.entries(SPRING_TRIALS)) {
                game.recordSpringTrial({id,flags:{[flag]:true}});
            }
            updateUI();
            saveGame();
        });
        await card.getByText(/IV · Воздух/).first().waitFor();
        assert.match(await card.innerText(), /IV · Воздух/);
        assert.match(await page.locator('#v2-breakthrough-risk').textContent(), /опыт Дао сохранится/);
        await page.reload();
        await page.evaluate(() => {game.stop();showRebirthModal(false)});
        const peasant = page.locator('.body-card').filter({hasText:'Обычный Крестьянин'});
        assert.match(await peasant.innerText(), /★ Вечная Весна IV/);
        assert.match(await peasant.innerText(), /35% потерянной ци/);
        assert.deepEqual(errors,[]);
        console.log('PASS Посадка, перезагрузка, личная ива, подсказка и карточка Крестьянина IV');
    } finally {
        await browser.close();
    }
})().catch(err => {console.error(err); process.exitCode = 1;});
