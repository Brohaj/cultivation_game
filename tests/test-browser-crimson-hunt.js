const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({viewport:{width:1280,height:720}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const cave = page.locator('.expedition-card[data-location="beast_cave"]');
        const regular = cave.locator('[data-mode="regular"]');
        const hunt = cave.locator('[data-mode="hunt"]');
        const active = page.locator('.expedition-active');
        const stock = page.locator('#expedition-name');
        let passed = 0;
        async function check(name, run) {
            await run();
            console.log('PASS ' + name);
            passed++;
        }
        async function click(button) {
            await button.click({timeout:4000});
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
        }
        async function prepare({join=true, free=40, body='peasant', depth=0}={}) {
            await page.evaluate(({join,free,body,depth}) => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                game.realmIndex=3; game.stones=100; game.years=100; game.birthYear=16;
                game.strength=10; game.spirit=10; game.milestones.push('win_combat');
                Math.random=()=>.75;
                game.prestige.lastBody=body;
                if (body!=='peasant') game.prestige.bodyAscensions[body]=3;
                if (join) game.joinSect('crimson_flame');
                game.ascendedLocations.beast_cave=depth;
                game.artifacts=Array.from({length:ARTIFACT_MAX_INVENTORY-free},()=>game.generateArtifact('common','armor'));
                switchTab('expeditions'); updateUI();
            },{join,free,body,depth});
        }
        async function finish() {
            await page.evaluate(()=>{
                Math.random=()=>.99;
                game.years+=game.getExpeditionTimeLeft();game.tickExpedition();updateUI();
            });
        }
        await check('Без Ордена Пещера открыта только для обычного похода',async()=>{
            await prepare({join:false});
            assert.equal(await hunt.count(),0);
            assert.equal(await cave.getByRole('button',{name:'Отправиться'}).count(),1);
        });
        await check('Два маршрута с разными сроками и единым риском за год видны на 320, 390, 1280 пикселях',async()=>{
            await prepare();
            for(const width of [1280,390,320]) {
                await page.setViewportSize({width,height:800});
                assert.equal(await cave.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
                assert.equal(await regular.locator('button').isVisible(),true);
                assert.equal(await hunt.locator('button').isVisible(),true);
            }
            assert.match(await regular.innerText(),/Поход · 12 лет/);
            assert.match(await hunt.innerText(),/Охота · 16 лет/);
            assert.match(await hunt.innerText(),/Артефакт · 100%/);
            assert.equal(await cave.locator('.v2-cave-note').count(),0);
            assert.equal(await cave.locator('.v2-resource-qi').count(),1);
            assert.equal(await cave.locator('.v2-resource-dao').count(),1);
            const preview=await page.evaluate(()=>{
                const loc=LOCATIONS.find(l=>l.id==='beast_cave');
                const format=v=>(v*100).toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
                return [format(game.getExpeditionArtifactReward(loc).firstChance),format(game.getExpeditionFailChance(loc))];
            });
            assert.notEqual(preview[1],'0%');
            assert.ok((await regular.innerText()).includes(preview[0]));
            assert.equal(await cave.locator('.expedition-danger').innerText(),`Риск ${preview[1]} в год`);
            assert.match(await cave.locator('.expedition-danger').getAttribute('title'),/теряете добычу и плату за вход/);
            assert.doesNotMatch(await page.locator('#expeditions-list .v2-section-intro').innerText(),/риск|при провале/i);
        });
        await check('Один клик на телефоне сохраняет выбранную охоту, оплату и резерв слота',async()=>{
            await click(hunt.locator('button'));
            assert.match(await active.innerText(),/Охота · Пещера Древнего Зверя/);
            assert.match(await active.innerText(),/осталось 16 лет/);
            const annual = await page.evaluate(() => (game.getExpeditionFailChance()*100).toLocaleString('ru-RU',{maximumFractionDigits:1}));
            assert.equal(await active.locator('.expedition-danger').innerText(),`Риск ${annual}% в год`);
            assert.equal(await cave.locator('.expedition-danger').count(),0);
            assert.match(await stock.textContent(),/Охота/);
            assert.match(await cave.innerText(),/Место для трофея зарезервировано/);
            assert.match(await cave.innerText(),/30% медитации/);
            assert.equal(await hunt.count(),0);
            const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem(SAVE_KEY)));
            assert.deepEqual([saved.expedition.mode,saved.expedition.travelDuration,saved.stones],['hunt',16,85]);
        });
        await check('Пауза и перезагрузка сохраняют срок и награду. Более поздние Врата влияют на следующую охоту',async()=>{
            await page.setViewportSize({width:1280,height:720});
            await page.evaluate(()=>{
                game.pause(); game.formations.realmGate=20; game.selectedFormations=['realmGate'];saveGame();
            });
            await page.reload();
            await page.evaluate(()=>{switchTab('expeditions'); updateUI();});
            assert.deepEqual(await page.evaluate(()=>[game._paused,game.expedition.mode,game.getExpeditionTimeLeft(),game.stones]),[true,'hunt',16,85]);
            assert.match(await active.innerText(),/Охота · Пещера/);
            await click(page.locator('#btn-pause'));
            await page.evaluate(()=>game.stop());
            await finish();
            assert.deepEqual(await page.evaluate(()=>[game.artifacts.length,game.prestige.expeditionsCompleted,game.expedition]),[1,1,null]);
            assert.match(await page.locator('.expedition-last-reward').innerText(),/Охота · Пещера/);
            assert.match(await hunt.innerText(),/Охота · 11 лет/);
            assert.match(await regular.innerText(),/Поход · 10 лет/);
        });
        await check('Полный инвентарь блокирует охоту. Обычный маршрут остаётся доступен',async()=>{
            await prepare({free:0});
            assert.equal(await hunt.locator('button').isDisabled(),true);
            assert.match(await hunt.innerText(),/Освободите место/);
            await click(regular.locator('button'));
            assert.deepEqual(await page.evaluate(()=>[game.expedition.mode,game.getExpeditionTimeLeft(),game.stones]),['regular',12,85]);
        });
        await check('На второй глубине с Дитя Небес предупреждение о втором месте появляется до и после оплаты',async()=>{
            await prepare({body:'heavens_child',depth:2,free:1});
            assert.match(await cave.innerText(),/Для второго предмета/);
            assert.match(await cave.innerText(),/мистический/);
            await click(hunt.locator('button'));
            assert.equal(await page.evaluate(()=>game.stones),55);
            assert.match(await cave.innerText(),/ещё одно место/);
            await finish();
            assert.deepEqual(await page.evaluate(()=>[game.artifacts.length,game.artifacts.at(-1).tier]),[40,'rare']);
            assert.match(await page.locator('.expedition-last-items').innerText(),/нет места для дополнительного/);
        });
        await check('Воин повторяет охоту. Уход из Ордена завершает серию после возвращения',async()=>{
            await prepare({body:'wandering_warrior'});
            await click(hunt.locator('button'));
            await finish();
            assert.equal(await page.evaluate(()=>game.expedition.mode),'hunt');
            await page.evaluate(()=>{game.leaveSect();game.joinSect('jade_purity');updateUI()});
            assert.match(await active.innerText(),/Охота/);
            assert.match(await cave.innerText(),/Дао недоступно после смены секты/);
            await finish();
            assert.deepEqual(await page.evaluate(()=>[game.expedition,game.daoProgress,game.artifacts.length]),[null,0,2]);
            assert.equal(await hunt.count(),0);
        });
        assert.deepEqual(errors,[]);
        console.log(`${passed} hunt scenarios passed, 0 page errors`);
    } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
