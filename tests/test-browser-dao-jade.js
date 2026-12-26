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
        await check('При выборе школы виден прежний путь. На границе памяти ускорение исчезает', async () => {
            await prepare({join:false,level:0,record:4});
            const jade = page.locator('.sect-card').filter({hasText:'Секта Нефритовой Чистоты'}).first();
            assert.match(await jade.innerText(), /Память Дао.*до уровня 2/);
            assert.match(await jade.innerText(), /каждые 5 лет/i);
            await click(jade.locator('button').first());
            assert.equal(await page.evaluate(()=>game.sect.id),'jade_purity');
            assert.match(await page.locator('.sect-active-header').innerText(),/Память Дао/);
            await page.evaluate(()=>{game.daoLevel=1; game.daoProgress=game.daoNeeded()-.001;switchTab('cultivation');updateUI()});
            assert.match(await page.locator('#dao-text').innerText(),/×1,5/);
            assert.match(await page.locator('#tip-dao-bar').textContent(),/Память Дао.*до уровня 2/);
            await click(page.locator('.activity-row[data-activity="dao"]'));
            await page.evaluate(()=>game.tick());
            assert.equal(await page.evaluate(()=>game.daoLevel),2);
            assert.doesNotMatch(await page.locator('#tip-dao-bar').textContent(),/Память Дао/);
            assert.doesNotMatch(await page.locator('#dao-text').innerText(),/×1,5/);
        });
        await check('Пять лет на полной ци дают прибавку к шансу. Прорыв с кнопки расходует подготовку', async () => {
            await prepare({ticks:124});
            assert.match(await title.innerText(),/1 год до \+1 п\.п\./);
            const base=await page.evaluate(()=>game.getBreakthroughChance());
            await page.evaluate(()=>game.tick());
            assert.match(await chance.innerText(),/Нефрит \+1 п\.п\./);
            assert.match(await page.locator('#tip-bt-chance').textContent(),/каждые 5 лет/);
            assert.match(await title.innerText(),/5 лет до \+2/);
            await page.evaluate(base=>{ Math.random=()=>base+.005; },base);
            await click(page.locator('#btn-breakthrough'));
            assert.deepEqual(await page.evaluate(()=>[game.subLevel,game.jadeMeditationTicks]),[2,0]);
            assert.doesNotMatch(await chance.innerText(),/Нефрит/);
        });
        await check('Сохранение на паузе не перезаписывает рекорд. Подготовка сохраняется, уход предупреждает о потере', async () => {
            await prepare({ticks:670,record:5});
            await page.evaluate(()=>{game.prestige.daoLevels.jade_purity=17;game.pause();saveGame()});
            await page.reload();
            await page.evaluate(()=>{switchTab('cultivation');game.tick();updateUI()});
            assert.deepEqual(await page.evaluate(()=>[game._paused,game.jadeMeditationTicks,game.getDaoMemoryLimit()]),[true,670,2]);
            assert.match(await chance.innerText(),/Нефрит \+5 п\.п\./);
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
                assert.match(await chance.innerText(),/Нефрит \+10 п\.п\./);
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
        assert.deepEqual(errors,[]);
        console.log(`${passed} Dao memory and Jade browser checks passed, 0 page errors`);
    } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
