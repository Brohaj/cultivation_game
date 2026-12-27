// Обычный и массовый разбор в одном настоящем профиле Chromium.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch({headless:true});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:720}});
        const errors=[];
        page.on('pageerror', e=>errors.push(e.message));
        await page.addInitScript(()=>window.addEventListener('load',()=>game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname,'..','index.html')).href);
        await page.evaluate(()=>{
            game.reset(); game.stop();
            document.querySelectorAll('.modal-overlay.active').forEach(el=>el.classList.remove('active'));
            game.selectSpiritualRoot('common'); game.realmIndex=3; game.subLevel=1; game.years=100;
            game.prestige.lastBody='alchemist_heir'; game.milestones.push('ten_breakthroughs');
            if(!game.joinSect('moon_lake')) throw Error('Секта не открылась');
            game.daoLevel=game.daoProgress=game.artifactDust=game.daoEssence=0;
            game.addArtifact(game.generateArtifact('rare','weapon'));
            switchTab('artifacts'); updateUI();
        });
        const single=page.locator('.forge-actions .btn-disassemble');
        const confirmation=page.locator('.disassemble-overlay');
        const bulk=page.locator('.v2-artifact-list-heading .btn-disassemble');
        const popup=page.locator('#bulk-disassemble-popup');
        const row=tier=>popup.locator(`.bulk-row[data-tier="${tier}"]`);
        const totals=()=>page.evaluate(()=>[game.artifactDust,game.daoEssence,game.daoLevel,game.daoProgress,game.artifacts.length]);
        const click=async locator=>{
            await locator.click({timeout:4000});
            await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
        };
        let passed=0;
        async function check(name, run) {
            await run(); console.log('PASS '+name); passed++;
        }

        await check('Подсказка, подтверждение и фактический разбор совпадают после обновления',async()=>{
            assert.match(await single.getAttribute('title'),/18 пыли.+12 эссенции.+12 опыта Дао/);
            await click(single);
            await page.evaluate(()=>updateUI());
            assert.match(await confirmation.innerText(),/\+18 пыли[\s\S]+\+12 эссенции[\s\S]+\+12 опыта Дао/);
            await click(confirmation.locator('.btn-disassemble'));
            assert.deepEqual(await totals(),[18,12,0,12,0]);
            await page.reload();
            await page.evaluate(()=>{game.stop();switchTab('artifacts');updateUI();});
            assert.deepEqual(await totals(),[18,12,0,12,0]);
        });

        await check('Частичный остаток и заполненная шкала обновляются прямо в открытом подтверждении',async()=>{
            await page.evaluate(()=>{
                game.daoLevel=game.getDaoLevelCap(); game.daoProgress=game.daoNeeded()-2.25;
                game.addArtifact(game.generateArtifact('common','armor')); switchTab('artifacts'); updateUI();
            });
            await click(single);
            assert.match(await confirmation.innerText(),/\+1,25 опыта Дао/);
            await page.evaluate(()=>{game.addDaoProgress(1.25); updateTickUI();});
            assert.match(await confirmation.innerText(),/Предел Дао/);
            assert.doesNotMatch(await confirmation.innerText(),/\+0\b/);
            assert.match(await single.getAttribute('title'),/Предел Дао/);
            await click(confirmation.locator('.btn-disassemble'));
            assert.deepEqual(await totals(),[21,13,5,629,0]);
        });

        await check('Массовый разбор считает доход следующего предмета после роста Пути Алхимии',async()=>{
            await page.evaluate(()=>{
                game.daoLevel=game.daoProgress=game.artifactDust=game.daoEssence=0;
                game.artifacts=['common','legendary','epic'].map(t=>game.generateArtifact(t,'weapon'));
                switchTab('artifacts'); updateUI();
            });
            await click(bulk);
            const last=row('legendary');
            assert.match(await last.innerText(),/\+153 ◆[\s\S]+\+106 ✦[\s\S]+\+45 Дао/);
            await page.evaluate(()=>{game.daoProgress=78; updateTickUI();});
            assert.match(await last.innerText(),/\+157 ◆[\s\S]+\+108 ✦[\s\S]+\+45 Дао/);
            assert.deepEqual(await totals(),[0,0,0,78,3]);
            await page.evaluate(()=>{game.addArtifact(game.generateArtifact('common','weapon'));updateUI();});
            assert.equal(await last.locator('.bulk-count').innerText(),'3 шт.');
            await click(last.locator('button'));
            assert.deepEqual(await totals(),[157,108,1,43,1]);
            assert.equal(await page.evaluate(()=>game.artifacts[0].tier),'common');
            await page.reload();
            await page.evaluate(()=>{game.stop();switchTab('artifacts');updateUI();});
            assert.deepEqual(await totals(),[157,108,1,43,1]);
        });

        await check('Окна с наградой помещаются на узких и широких экранах, отмена сохраняет добычу',async()=>{
            await page.evaluate(()=>{
                game.artifacts=Array.from({length:40},()=>game.generateArtifact('legendary','armor'));
                game.daoLevel=5;game.daoProgress=game.daoNeeded()-1.25;
                updateUI();
            });
            for(const width of [320,390,1280]){
                await page.setViewportSize({width,height:width<500?760:720});
                await click(bulk);
                assert.match(await row('legendary').innerText(),/\+0,25 Дао/);
                assert.deepEqual(await popup.evaluate(el=>[...el.querySelectorAll('.bulk-popup,.bulk-row,.bulk-reward')]
                    .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className)),[],width+'px');
                await page.keyboard.press('Escape');
                await click(single);
                assert.ok(await confirmation.isVisible());
                assert.equal(await confirmation.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
                await click(confirmation.locator('.btn-secondary'));
            }
            assert.equal(await page.evaluate(()=>game.artifacts.length),40);
        });

        await check('Вне Лунного Озера видны только материалы, в охоте — место для трофея',async()=>{
            await page.evaluate(()=>{
                game.sect=null;game.artifacts.pop();
                game.expedition={locationId:'beast_cave',mode:'hunt',startYear:game.years,baseDuration:16};
                renderArtifacts();
            });
            assert.match(await page.locator('.v2-artifact-list-heading').innerText(),/39\/40.*1 место для трофея/);
            assert.doesNotMatch(await single.getAttribute('title'),/Дао/);
            await click(bulk);
            assert.doesNotMatch(await popup.innerText(),/Дао/);
            await page.keyboard.press('Escape');
            await page.evaluate(()=>{game.expedition=null;renderArtifacts();});
            assert.doesNotMatch(await page.locator('.v2-artifact-list-heading').innerText(),/трофе/);
        });
        assert.deepEqual(errors,[]);
        console.log(`${passed} Moon Lake browser checks passed, 0 page errors`);
    } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
