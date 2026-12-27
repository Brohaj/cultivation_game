const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({viewport:{width:1280,height:840}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        let passed = 0;
        async function check(name, run) {
            await run();
            passed++;
            console.log('PASS '+name);
        }
        async function click(selector) {
            await page.locator(selector).click();
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve,0)));
        }
        async function prepare() {
            await page.evaluate(() => {
                game.reset();game.selectSpiritualRoot('common');game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el=>el.classList.remove('active'));
                game.realmIndex=7;game.years=180;game.birthYear=0;game.spirit=100;
                game.prestige.karmaUpgrades={pastLifeBook:1,pathMemory:3};
                game.prestige.qualifiedRebirths=game.prestige.totalRebirths=4;
                game.learnTechnique('basic_breathing');
                updateUI();
            });
        }
        const book = page.locator('#inherited-technique-choice');
        const wood = book.locator('option[value="wood_rejuvenation"]');
        const card = page.locator('#tech-card-basic_breathing');
        const note = card.locator('.tech-memory');
        await check('Страница Корня Мира доступна до Золотого Ядра и открывается сразу при старте с него', async () => {
            await prepare();
            await page.evaluate(() => {
                game.prestige.permanentMilestones.push('completed_adventure_ascend2_spirit_forest');
                game.prestige.karmaUpgrades.pathMemory=2;
                game.learnTechnique('iron_body');
                showRebirthModal(false);
            });
            assert.equal(await wood.count(),1);
            assert.match(await wood.textContent(),/Золотое Ядро/);
            await book.selectOption('wood_rejuvenation');
            assert.match(await book.locator('..').innerText(),/временное Дыхание/);
            await book.selectOption('basic_breathing');
            await page.evaluate(()=>{game.prestige.karmaUpgrades.pathMemory=3;renderRebirthContent()});
            assert.equal(await wood.count(),1);
            assert.match(await wood.textContent(),/Восстановление Древесной Ци/);
            assert.equal(await book.locator('option[value="iron_body"]').count(),1);
            assert.equal(await book.inputValue(),'basic_breathing');
            await book.selectOption('wood_rejuvenation');
            await page.reload();
            assert.equal(await book.inputValue(),'wood_rejuvenation');
            await click('.btn-rebirth-go');
            await click('.root-card[onclick="selectRootUI(\'common\')"]');
            await click('#btn-accept-root');
            const state = await page.evaluate(()=>{
                game.stop();
                return [game.techniques,game.equippedTechniques,game.techLevels.wood_rejuvenation,
                    TECHNIQUES.find(t=>t.id==='wood_rejuvenation').tier];
            });
            assert.deepEqual(state,[['wood_rejuvenation'],['wood_rejuvenation'],1,'rare']);
        });
        await check('Книга II открывает улучшенную технику после загрузки на нужной ступени и убирает Дыхание', async () => {
            await prepare();
            await page.evaluate(() => {
                game.prestige.karmaUpgrades={pastLifeBook:2,pathMemory:2};
                game.learnTechnique('wood_rejuvenation');
                game.techLevels.wood_rejuvenation=10;
                game.daoEssence=1000;
                game.ascendTechnique('wood_rejuvenation');
                showRebirthModal(false);
            });
            assert.match(await wood.textContent(),/качество \+1/);
            await book.selectOption('wood_rejuvenation');
            await click('.btn-rebirth-go');
            await click('.root-card[onclick="selectRootUI(\'common\')"]');
            await click('#btn-accept-root');
            await page.reload();
            await page.evaluate(() => {game.stop();switchTab('techniques');updateUI()});
            assert.equal(await card.count(),1);
            const list=page.locator('#techniques-list');
            assert.match(await list.innerText(),/заменит временное Дыхание/);
            assert.equal(await page.evaluate(() => {
                game.subLevel=4;
                game.qi=game.qiNeeded();
                return game.breakthrough().result;
            }),'great');
            assert.equal(await card.count(),0);
            assert.equal(await page.locator('#tech-card-wood_rejuvenation').count(),1);
            assert.doesNotMatch(await list.innerText(),/заменит временное Дыхание/);
            await page.reload();
            assert.deepEqual(await page.evaluate(()=>[game.techniques,game.startingTechniqueId,
                game._getAscendedTiers().wood_rejuvenation,!!game.flags.bookPage]),
                [['wood_rejuvenation'],'wood_rejuvenation','epic',false]);
        });
        await check('Карточка школы кратко описывает путь. Практика показывает заработанную память в следующую жизнь', async () => {
            await prepare();
            await page.evaluate(()=>{switchTab('sect');updateUI()});
            const hidden = page.locator('.sect-card').filter({hasText:'Скрытая Секта'});
            assert.match(await hidden.innerText(),/Рекорды других школ/);
            assert.doesNotMatch(await hidden.innerText(),/вдвое быстрее/);
            assert.doesNotMatch(await hidden.innerText(),/Ожидание заданий|1[.,]3.*0[.,]7/);
            await page.evaluate(()=>{game.joinSect('hidden_hermit');switchTab('techniques');updateUI()});
            assert.equal(await note.isVisible(),false);
            await page.evaluate(()=>{
                const tech=TECHNIQUES.find(t=>t.id==='basic_breathing');
                game.trainEquippedTechnique(tech,game.techXpNeeded(tech.id)/game.techXpPerTick(tech.id)+0.01);
                updateTickUI();
                _updateTechXpBars();
            });
            assert.match(await note.innerText(),/В следующих жизнях · ×2 до ур. 2/);
            assert.equal(await page.evaluate(()=>game.getTechniqueMemoryMultiplier('basic_breathing')),1);
        });
        await check('Повторная практика в другой школе ускоряется. После изучения порог исчезает без перезагрузки', async () => {
            await page.evaluate(()=>{
                game.rebirth('peasant',false);
                game.selectSpiritualRoot('common');game.learnStartingTechnique();game.stop();
                game.joinSect('jade_purity');saveGame();
            });
            await page.reload();
            await page.evaluate(()=>{game.stop();switchTab('techniques');updateUI()});
            assert.match(await note.innerText(),/Память Скрытой секты · ×2 до ур. 2/);
            assert.match(await card.locator('.tech-speed-tip').textContent(),/×2 до ур. 2/);
            for (const width of [1280,390,320]) {
                await page.setViewportSize({width,height:840});
                assert.equal(await note.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
            }
            const value=await page.evaluate(()=>{
                game.techXP.basic_breathing=game.techXpNeeded('basic_breathing')-.01;
                const prev=game.techXpPerTick('basic_breathing');
                game.tick();
                _updateTechXpBars();
                return [prev,game.techXpPerTick('basic_breathing')];
            });
            assert.equal(value[0],value[1]*2);
            assert.equal(await note.isVisible(),false);
            assert.doesNotMatch(await card.locator('.tech-speed-tip').textContent(),/Память Скрытой/);
        });
        assert.deepEqual(errors,[]);
        console.log(passed+' technique memory browser checks passed, 0 page errors');
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
