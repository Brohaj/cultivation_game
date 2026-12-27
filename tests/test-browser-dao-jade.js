const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({viewport: {width: 1280, height: 720}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(4500);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        let passed = 0;
        async function check(name, run) {
            await run(); console.log('PASS ' + name); passed++;
        }
        async function click(button) {
            await button.click();
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
        }
        async function prepare({join=true, level=1, ticks=0, record=12}={}) {
            await page.evaluate(({join, level, ticks, record}) => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                game.realmIndex=3; game.years=100; game.birthYear=0; game.totalBreakthroughs=12;
                game.strength=120; game.spirit=16; game.luck=4;
                game.prestige.daoLevels.jade_purity=game.daoMemoryRecords.jade_purity=record;
                if (join) game.joinSect('jade_purity');
                game.daoLevel=level; game.jadeMeditationTicks=ticks;
                game.qi=game.qiNeeded();
                switchTab(join ? 'cultivation' : 'sect'); updateUI();
            }, {join,level,ticks,record});
        }
        const title = page.locator('#main-progress-title');
        const chance = page.locator('#bt-chance-text');
        await check('У шкалы Дао видны цель и тренировка, а подсказка прорыва учитывает и ци, и Дао', async () => {
            await prepare({level:1});
            await page.evaluate(()=>{ game.subLevel=3; game.qi=game.qiNeeded()-175; updateUI(); });
            const level=page.locator('#dao-level'), requirement=page.locator('#dao-requirement');
            const action=page.locator('#btn-breakthrough'), tip=page.locator('#v2-floating-tooltip');
            assert.match(await level.innerText(),/Путь секты · ур. 1/);
            assert.equal(await requirement.innerText(),'Для прорыва нужен ур. 3');
            assert.match(await page.locator('#dao-desc').innerText(),/Развитие духа/);
            assert.equal(await page.locator('#v2-goal-checklist .v2-check').count(),0);
            await page.locator('#dao-bar-section').focus();
            assert.match(await tip.innerText(),/Капля.*Сквозь шум дождя вы различили одну каплю.*на кончике листа/s);
            const growth=tip.locator('a.modifier-row').filter({hasText:'Развитие духа'});
            assert.match(await growth.innerText(),/\+3 опыта\/год/);
            assert.match(await growth.getAttribute('href'),/#dao\/growth$/);
            await action.hover();
            assert.match(await tip.innerText(),/ещё 175 ци.*уровень Дао 3.*Сейчас 1.*Развитие духа/s);
            await page.evaluate(()=>{ game.daoLevel=4; updateTickUI(); });
            assert.equal(await requirement.innerText(),'✓ Для прорыва нужен ур. 3');
            assert.equal(await page.locator('#dao-desc').isVisible(),false);
            assert.equal(await action.isDisabled(),true);
            assert.equal(await page.locator('#tip-breakthrough').textContent(),'Накопите ещё 175 ци.');
            await page.evaluate(()=>{ game.qi=game.qiNeeded(); updateTickUI(); });
            assert.equal(await action.isEnabled(),true);
            await page.mouse.move(0,0);
        });
        await check('Без секты видна цель, барьер показывает карму и жизни, на вершине цели больше нет', async () => {
            await prepare({join:false,level:0});
            await page.evaluate(()=>{ switchTab('cultivation'); updateUI(); });
            const bar=page.locator('#dao-bar-section'), action=page.locator('#btn-breakthrough');
            assert.match(await bar.innerText(),/нужен ур. 1.*Вступите в секту/s);
            assert.equal(await bar.locator('.dao-bar-container').isVisible(),false);
            assert.equal(await action.isDisabled(),true);
            await page.evaluate(()=>{
                game.realmIndex=9; game.subLevel=4; game.joinSect('jade_purity');
                game.daoLevel=27; game.qi=game.qiNeeded(); updateUI();
            });
            assert.match(await bar.innerText(),/ур. 27.*нужен ур. 28/s);
            assert.match(await page.locator('#dao-text').innerText(),/Опыт Дао · 0 \/ 12425\b/);
            assert.equal(await page.locator('#qi-text').textContent(),'88200000 / 88200000');
            assert.equal(await page.locator('#max-age').textContent(),'34125');
            assert.match(await page.locator('#tip-breakthrough').textContent(),/уровень Дао 28.*Барьер.*0 \/ 1.*0 \/ 50/);
            assert.equal(await page.locator('#v2-goal-checklist .v2-check').count(),2);
            await page.evaluate(()=>{ game.daoLevel=28; updateTickUI(); });
            assert.equal(await action.isDisabled(),true);
            await page.evaluate(()=>{ game.realmIndex=REALMS.length-1; updateUI(); });
            assert.equal(await bar.isVisible(),false);
            assert.equal(await page.locator('#breakthrough-guide').isVisible(),false);
            assert.match(await page.locator('#tip-breakthrough').textContent(),/последней ступени/);
            await page.evaluate(()=>{ game.realmIndex=9; game.gameOver=true; updateUI(); });
            assert.equal(await bar.isVisible(),false);
            assert.equal(await page.locator('#breakthrough-guide').isVisible(),false);
            assert.match(await page.locator('#tip-breakthrough').textContent(),/Жизнь завершена/);
        });
        await check('Уровни и названия тренировок пяти сект помещаются на узком экране', async () => {
            await prepare({level:16});
            await page.evaluate(()=>{ game.realmIndex=7; game.subLevel=4; updateUI(); });
            for (const width of [1280,390,320]) {
                await page.setViewportSize({width,height:720});
                for (const [sect,training] of Object.entries({
                    jade_purity:'Развитие духа', crimson_flame:'Тренировка силы', moon_lake:'Развитие духа',
                    abyss_cult:'Тренировка силы или Испытание судьбы', hidden_hermit:'Любая тренировка, кроме медитации'
                })) {
                    await page.evaluate(id=>{ game.sect.id=id; updateTickUI(); },sect);
                    assert.ok((await page.locator('#dao-desc').innerText()).includes(training));
                    assert.ok(await page.locator('#dao-bar-section').evaluate(el=>
                        el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth &&
                        [...el.querySelectorAll('.dao-heading, .dao-text, .dao-desc')].every(node=>
                            node.scrollWidth<=node.clientWidth && node.scrollHeight<=node.clientHeight)
                    ),`${sect}, ${width}px`);
                }
            }
            await page.setViewportSize({width:1280,height:720});
        });
        await check('После вступления видна действующая память. На границе памяти ускорение исчезает', async () => {
            await prepare({join:false,level:0,record:4});
            const jade = page.locator('.sect-card').filter({hasText:'Секта Нефритовой Чистоты'}).first();
            assert.match(await jade.innerText(), /быстрее копите ци/);
            assert.doesNotMatch(await jade.innerText(), /Память Дао|каждые 5 лет/i);
            await click(jade.locator('button').first());
            assert.equal(await page.evaluate(()=>game.sect.id),'jade_purity');
            assert.match(await page.locator('.sect-active-header').innerText(),/Память Дао.*до уровня 2/);
            await page.evaluate(()=>{game.daoLevel=1; game.daoProgress=game.daoNeeded()-.001;switchTab('cultivation');updateUI()});
            assert.match(await page.locator('#dao-text').innerText(),/×1,5/);
            assert.match(await page.locator('#tip-dao-bar').textContent(),/Память Дао: \+50% до ур\. 2/);
            await click(page.locator('.activity-row[data-activity="dao"]'));
            await page.evaluate(()=>game.tick());
            assert.equal(await page.evaluate(()=>game.daoLevel),2);
            assert.doesNotMatch(await page.locator('#tip-dao-bar').textContent(),/Память Дао/);
            assert.doesNotMatch(await page.locator('#dao-text').innerText(),/×1,5/);
        });
        await check('Пять лет на полной ци дают прибавку к шансу. Прорыв с кнопки расходует подготовку', async () => {
            await prepare({ticks:124});
            assert.match(await title.innerText(),/1 год до \+1%/);
            const tip=page.locator('#tip-bt-chance');
            assert.doesNotMatch(await tip.textContent(),/Подготовка Нефрита/);
            const base=await page.evaluate(()=>game.getBreakthroughChance());
            await page.evaluate(()=>game.tick());
            assert.match(await chance.innerText(),/Нефрит \+1%/);
            assert.match(await tip.textContent(),/Подготовка Нефрита: \+1%/);
            assert.equal(await tip.evaluate(el=>tipRowsFor(el).find(r=>r.label==='Подготовка Нефрита').topic),'sects/jade_purity');
            assert.match(await title.innerText(),/5 лет до \+2%/);
            await page.evaluate(base=>{ Math.random=()=>base+.005; },base);
            await click(page.locator('#btn-breakthrough'));
            assert.deepEqual(await page.evaluate(()=>[game.subLevel,game.jadeMeditationTicks]),[2,0]);
            assert.doesNotMatch(await chance.innerText(),/Нефрит/);
            assert.doesNotMatch(await tip.textContent(),/Подготовка Нефрита/);
        });
        await check('Сохранение на паузе не перезаписывает рекорд. Подготовка сохраняется, уход предупреждает о потере', async () => {
            await prepare({ticks:670,record:5});
            await page.evaluate(()=>{game.prestige.daoLevels.jade_purity=17;game.pause();saveGame()});
            await page.reload();
            await page.evaluate(()=>{switchTab('cultivation');game.tick();updateUI()});
            assert.deepEqual(await page.evaluate(()=>[game._paused,game.jadeMeditationTicks,game.getDaoMemoryLimit()]),[true,670,2]);
            assert.match(await chance.innerText(),/Нефрит \+5%/);
            await page.evaluate(()=>{switchTab('sect');updateUI()});
            await click(page.locator('#btn-leave-sect'));
            assert.match(await page.locator('#leave-sect-confirm').innerText(), /подготовка к прорыву исчезнет/i);
            await click(page.locator('#leave-sect-confirm button').first());
            assert.deepEqual(await page.evaluate(()=>[game.sect,game.jadeMeditationTicks]),[null,0]);
        });
        await check('Шанс, подготовка и память помещаются на узком экране. Медитация в походе остановлена', async () => {
            await prepare({ticks:1250});
            for (const width of [1280,390,320]) {
                await page.setViewportSize({width,height:800});
                assert.match(await title.innerText(),/Подготовка завершена/);
                assert.match(await chance.innerText(),/Нефрит \+10%/);
                assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
                for (const locator of [title,chance,page.locator('#dao-text')]) {
                    assert.ok(await locator.evaluate(el=>el.getBoundingClientRect().right <= innerWidth+1));
                }
            }
            await page.evaluate(()=>{game.stones=500;game.startExpedition('spirit_forest');game.tick()});
            assert.match(await title.innerText(),/приостановлена/);
            assert.equal(await page.evaluate(()=>game.jadeMeditationTicks),1250);
        });
        await check('На ×10, ×50 и ×100 ровно пять полных лет дают первый пункт подготовки', async () => {
            for (const speed of [10, 50, 100]) {
                await prepare();
                const result = await page.evaluate(speed => new Promise((resolve, reject) => {
                    Math.random = () => .99;
                    game.setActivity('meditation');
                    document.querySelector('[onclick="setDebugSpeed(' + speed + ')"]').click();
                    const passYear = game.passYear;
                    const timeout = setTimeout(() => reject(new Error('Не прошли пять лет на ×' + speed)), 8000);
                    game.passYear = function() {
                        passYear.call(this);
                        if (this.years !== 105) return;
                        const progress = [this.debugSpeed, this.jadeMeditationTicks, this.getJadePreparation().points];
                        this.passYear = passYear;
                        this.stop();
                        clearTimeout(timeout);
                        resolve(progress);
                    };
                    game.start();
                }), speed);
                assert.deepEqual(result, [speed, 125, 1]);
            }
        });
        await check('Запас ци при тренировке не сдвигает прорыв, занятия, пилюли и формации', async () => {
            const report = require('../test-fixtures/player-report-v14.json');
            for (const save of [null, report]) {
                const view = await browser.newPage();
                view.on('pageerror', e => errors.push(e.message));
                if (save) await view.addInitScript(data =>
                    localStorage.setItem('cultivation_game_prototype_save', JSON.stringify(data)), save);
                await view.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
                if (!save) await view.locator('#btn-accept-root').click();
                await view.evaluate(async () => { game.stop(); updateUI(); await document.fonts.ready; });
                for (const [width, height] of [[1280,720], [1440,900], [390,844], [320,700]]) {
                    await view.setViewportSize({width, height});
                    for (const layout of width >= 1024 ? ['classic', 'jade', 'moon'] : ['classic']) {
                        if (width >= 1024) await view.selectOption('#layout-switch', layout);
                        const positions = await view.evaluate(async () => {
                            // Дождаться смены размеров кнопок при переходе между оформлениями.
                            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                            await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
                            const buttons = [...document.querySelectorAll('.activity-row')].filter(el => el.offsetWidth);
                            const rows = [...document.querySelectorAll('.qi-bar-container, #dao-bar-section, #btn-breakthrough, .activity-row, .v2-supplies, .formations-section')].filter(el => el.offsetWidth);
                            return [...buttons, buttons[0]].map(button => {
                                button.click();
                                const active = button.dataset.activity;
                                const reserve = document.getElementById('v2-qi-overview');
                                return {
                                    active, selected: game.currentActivity, visible: !!reserve.offsetHeight,
                                    tops: rows.map(el => el.getBoundingClientRect().top + scrollY)
                                };
                            });
                        });
                        for (const state of positions) {
                            const label = `${save ? '7.2' : 'Старт'}, ${layout}, ${width}px, ${state.active}`;
                            assert.equal(state.selected, state.active, label);
                            assert.equal(state.visible, state.active !== 'meditation', label);
                            assert.deepEqual(state.tops, positions[0].tops, label);
                        }
                    }
                }
                await view.close();
            }
        });
        assert.deepEqual(errors,[]);
        console.log(`${passed} Dao memory and Jade browser checks passed, 0 page errors`);
    } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
