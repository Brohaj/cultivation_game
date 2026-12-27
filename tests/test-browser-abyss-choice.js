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
                const years = Math.max(800,age);
                Object.assign(game,{realmIndex:7, subLevel:1, years, birthYear:years-age,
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
            assert.match(await dialog.innerText(),/скверн/i);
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
                [7,risk*.60,'accepted',false]);
            const tip=page.locator('#tip-demon');
            assert.match(await tip.textContent(),/Сделка с демоном: ×0,6/);
            const pact=await tip.evaluate(el=>tipRowsFor(el).find(r=>r.label==='Сделка с демоном'));
            assert.equal(pact.topic,'demon/pact');
            assert.equal(pact.children.find(r=>r.label==='Карма за жизнь').value,'−40%');
            await page.clock.runFor(5100);
            assert.equal(await page.evaluate(()=>game.years),801);
            const expected = await page.evaluate(()=>{
                renderFormations();
                const next=game.getEffectiveDemonChance(game.getDemonProtection()+.0125);
                return (next*100).toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
            });
            assert.ok((await page.locator('[data-formation-card="wardCircle"]').textContent()).includes('→ '+expected));
            await page.evaluate(()=>showRebirthModal(false));
            assert.match(await page.locator('#rebirth-content').innerText(),/демона.*40%/);
        });

        await check('При ручной паузе выбор не запускает таймер. Видны последствия смертельного отката на узком экране', async () => {
            // Срок на 5.4 ещё безопасен на 7.1, но превышает предел после отката на 5.1.
            const age = await page.evaluate(()=>REALMS[5].maxAge);
            await prepare(true,age);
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
                [5,16,'suppressed',age,true]);
            await page.evaluate(()=>togglePause());
            await page.clock.runFor(5100);
            assert.equal(await page.evaluate(()=>game.gameOver && game.pendingRebirth.naturalDeath),true);
            assert.equal(await page.locator('#rebirth-modal').isVisible(),true);
            assert.doesNotMatch(await page.locator('#rebirth-content').innerText(),/Принятие демона уменьшило итоговую карму/);
        });
        await check('Особые способы очищения открываются только у знакомого источника', async () => {
            const panel = page.locator('#soul-cleansing');
            await page.evaluate(() => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                Object.assign(game,{realmIndex:7, subLevel:1, strength:350, spirit:133});
                game.prestige.soulTainted = true;
                switchTab('cultivation');
                updateUI();
            });
            await page.clock.runFor(5);
            await page.locator('#soul-options').click();
            assert.doesNotMatch(await panel.innerText(), /Алтарь|Лунное Озеро|Руины/);
            await panel.locator('.soul-heading button').click();
            await page.evaluate(() => {
                game.addAdventureRumor('demon_lair');
                game.acceptAdventure('demon_lair');
                game.chooseAdventureOption(0,0);
                updateUI();
            });
            await page.clock.runFor(5);
            await page.locator('#soul-options').click();
            assert.match(await panel.innerText(), /Алтарь Кровавой Луны/);
            assert.match(await panel.innerText(), /133\/133/);
            assert.doesNotMatch(await panel.innerText(), /Лунное Озеро/);
            await panel.locator('.soul-heading button').click();
        });

        await check('Обряды показывают расход, списывают его единожды и закрывают окно', async () => {
            const panel = page.locator('#soul-cleansing');
            const open = page.locator('#soul-options');
            for (const method of ['karma','fight','moon']) {
                await page.evaluate(() => {
                    game.reset(); game.selectSpiritualRoot('common'); game.stop();
                    document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                    Object.assign(game,{realmIndex:7, subLevel:1, strength:350, spirit:133,
                        refinedPills:12, artifactDust:120, daoEssence:120});
                    game.prestige.soulTainted = true;
                    game.prestige.karma = SOUL_RITES.karma;
                    game.milestones.push('ten_breakthroughs');
                    game.joinSect('moon_lake');
                    game.sect.contribution = 750;
                    game.flags.moonRuins = 3;
                    game.qi = game.qiNeeded();
                    updateUI();
                });
                await page.clock.runFor(5);
                await open.click();
                assert.equal(await panel.isVisible(), true);
                assert.doesNotMatch(await panel.innerText(), /Алтарь Кровавой Луны|133/);
                assert.match(await panel.innerText(), /Лунное Озеро/);
                assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1),true);
                await page.locator('#soul-cleanse-'+method).click();
                await page.clock.runFor(5);
                assert.equal(await panel.isVisible(),false);
                assert.equal(await open.isVisible(),false);
                assert.deepEqual(await page.evaluate(()=>[game.isSoulTainted(),game.prestige.karma===0,
                    game.qi===0,game.refinedPills===0 && game.artifactDust===0 && game.daoEssence===0]),
                    [false,method==='karma',method==='fight',method==='moon']);
            }
        });

        await check('Незнакомые школы скрыты, общий счётчик и прогресс известных целей сохранены', async () => {
            const total = await page.evaluate(() => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                game.prestige.expeditionsCompleted = 12;
                renderMilestones();
                return MILESTONES.length;
            });
            const list = page.locator('#milestones-list');
            assert.doesNotMatch(await list.textContent(), /Мастер Культа Бездны|Ещё не открыто|\?{3}/);
            assert.match(await list.locator('.mile-item').filter({ hasText: 'Опытный странник' }).textContent(), /12\/50/);
            const counter = await list.locator('.mile-counter').textContent();
            assert.ok(counter.endsWith('/ ' + total));
            await page.evaluate(() => {
                game.prestige.permanentMilestones.push('visited_sect_abyss_cult');
                renderMilestones();
            });
            assert.match(await list.textContent(), /Мастер Культа Бездны/);
            assert.equal(await list.locator('.mile-counter').textContent(), counter);
        });

        await check('Секрет о скверне скрыт до прорыва и открывается при вознесении', async () => {
            const before = await page.evaluate(() => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                Object.assign(game,{realmIndex:9, subLevel:4, years:950, birthYear:600});
                Object.assign(game.prestige,{soulTainted:true,totalRebirths:3,qualifiedRebirths:3,karma:180});
                game.joinSect('abyss_cult');
                game.daoLevel=game.getRequiredDaoLevel();
                game.qi=game.qiNeeded();
                Math.random=()=>0;
                updateUI();
                renderMilestones();
                return document.getElementById('milestones-list').textContent;
            });
            assert.doesNotMatch(before,/Ещё не открыто|\?{3}/);
            assert.equal(await page.locator('.mile-item[data-tier="secret"]').count(), 0);
            const secret = page.locator('.mile-filter[data-tier="secret"]');
            assert.ok(await secret.isDisabled());
            const total = await page.evaluate(() => MILESTONES.filter(m => m.tier === 'secret').length);
            assert.ok((await secret.textContent()).includes(`(0/${total})`));
            assert.doesNotMatch(before,/Пятно на Небесах|Стать Земным Бессмертным с осквернённой душой/);
            const result=await page.evaluate(()=>{
                const outcome=game.breakthrough().result;
                renderMilestones();
                return [outcome, document.getElementById('milestones-list').textContent];
            });
            assert.equal(result[0],'ascension');
            assert.ok(await secret.isEnabled());
            assert.ok(await page.locator('.mile-item.achieved[data-tier="secret"]').count() > 0);
            assert.match(result[1],/Пятно на Небесах/);
            assert.match(result[1],/Стать Земным Бессмертным с осквернённой душой/);
        });
        assert.deepEqual(errors,[]);
        console.log(`${passed} Abyss browser checks passed, 0 page errors`);
    } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
