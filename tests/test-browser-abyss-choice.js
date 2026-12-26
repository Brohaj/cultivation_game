const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({viewport:{width:1280,height:800}});
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const time = new Date('2026-01-01T00:00:00Z');
        await page.clock.install({time});
        await page.clock.pauseAt(time);
        await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
        const dialog = page.locator('#abyss-choice');
        const accept = dialog.getByRole('button',{name:/Принять ·/});
        const suppress = dialog.getByRole('button',{name:/Подавить ·/});
        let passed = 0;
        async function check(name, run) {
            await run();
            console.log('PASS '+name);
            passed++;
        }
        async function prepare(manualPause = false, age = 200) {
            await page.evaluate(({manualPause, age}) => {
                game.reset(); game.selectSpiritualRoot('common');game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                Object.assign(game,{realmIndex:7, subLevel:1, years:800, birthYear:800-age,
                    strength:22, spirit:18, luck:12, stones:4000});
                game.prestige.totalRebirths=game.prestige.qualifiedRebirths=3;
                game.joinSect('abyss_cult');game.daoLevel=17;
                game.flags.demonFailsafeUsed=true;game.qi=game.qiNeeded();
                game.formations.wardCircle=2;game.selectedFormations=['wardCircle'];
                game.start();
                if (manualPause) game.pause();
                updateUI();
                const rolls=[.999999,0];
                Math.random=()=>rolls.shift()??0;
            },{manualPause, age});
            await page.locator('#btn-breakthrough').click();
            await dialog.waitFor({state:'visible'});
        }

        await check('Выбор блокирует фон, останавливает таймеры и остаётся после перезагрузки', async () => {
            await prepare();
            assert.match(await dialog.innerText(),/40% итоговой кармы/);
            assert.match(await dialog.innerText(),/Дао −1/);
            assert.match(await dialog.innerText(),/Риск при текущих условиях/);
            assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true);
            await page.keyboard.press('Escape');
            await page.clock.runFor(25000);
            assert.equal(await dialog.isVisible(),true);
            assert.equal(await page.evaluate(()=>game.years),800);
            await page.reload();
            await dialog.waitFor({state:'visible'});
            await page.clock.runFor(25000);
            assert.deepEqual(await page.evaluate(()=>[game.years,game.flags.breakthroughFails[7],game._paused,game.yearTimer]),
                [800,1,true,null]);
        });

        await check('Принятие сохраняет ступень, уменьшает риск и возобновляет время без пропущенных лет', async () => {
            const risk = await page.evaluate(()=>game.getEffectiveDemonChance());
            await accept.click();
            await page.clock.runFor(1); // Дождаться отложенной перерисовки после pointerup.
            assert.equal(await dialog.isVisible(),false);
            assert.deepEqual(await page.evaluate(()=>[game.realmIndex,game.getEffectiveDemonChance(),game.flags.abyssDemonChoice,game._paused]),
                [7,risk/2,'accepted',false]);
            assert.match(await page.locator('#tip-demon').textContent(),/Демон принят.*40%/);
            await page.clock.runFor(5100);
            assert.equal(await page.evaluate(()=>game.years),801);
            const expected = await page.evaluate(()=>{
                renderFormations();
                const next=game.getEffectiveDemonChance(game.getDemonProtection()+.05);
                return (next*100).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
            });
            assert.ok((await page.locator('[data-formation-card="wardCircle"]').textContent()).includes('→ '+expected));
            await page.evaluate(()=>showRebirthModal(false));
            assert.match(await page.locator('#rebirth-content').innerText(),/демона.*40%/);
        });

        await check('При ручной паузе выбор не запускает таймер. Видны последствия смертельного отката на узком экране', async () => {
            await prepare(true,800);
            assert.match(await dialog.innerText(),/умрёте/);
            for (const width of [1280,390,320]) {
                await page.setViewportSize({width,height:640});
                assert.equal(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth+1),true);
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
            }
            await page.reload();
            await suppress.click();
            assert.equal(await dialog.isVisible(),false);
            await page.clock.runFor(12000);
            assert.deepEqual(await page.evaluate(()=>[game.realmIndex,game.daoLevel,game.flags.abyssDemonChoice,game.years,game._paused]),
                [5,16,'suppressed',800,true]);
            await page.evaluate(()=>togglePause());
            await page.clock.runFor(5100);
            assert.equal(await page.evaluate(()=>game.gameOver && game.pendingRebirth.naturalDeath),true);
            assert.equal(await page.locator('#rebirth-modal').isVisible(),true);
            assert.doesNotMatch(await page.locator('#rebirth-content').innerText(),/Принятие демона уменьшило итоговую карму/);
        });
        assert.deepEqual(errors,[]);
        console.log(`${passed} Abyss browser checks passed, 0 page errors`);
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
