// Запечатанные партии, открытые расходники и защита проверяются раздельно.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        page.setDefaultTimeout(5000);
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const workshop = page.locator('#moon-workshop');
        const batch = id => workshop.locator('[data-moon-batch="' + id + '"]');
        const orders = workshop.locator('#moon-orders');
        const stock = page.locator('#moon-stock');
        const select = workshop.locator('#moon-technique');
        const click = async el => {
            await el.click();
            await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
        };
        async function prepare() {
            await page.evaluate(() => {
                game.reset();
                game.selectSpiritualRoot('common');
                game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                Object.assign(game, { realmIndex: 8, subLevel: 1, years: 350, pills: 1000, refinedPills: 0,
                    artifactDust: 10000, daoEssence: 10000 });
                game.prestige.totalRebirths = game.prestige.qualifiedRebirths = 5;
                game.milestones.push('ten_breakthroughs');
                if (!game.joinSect('moon_lake')) throw Error('Вступление в Озеро');
                game.learnTechnique('basic_breathing');
                game.learnTechnique('iron_body');
                switchTab('cultivation');
                updateUI();
            });
            assert.equal(await workshop.isVisible(), false);
            assert.equal(await workshop.locator('[data-moon-order]').count(), 0);
            await page.evaluate(() => {
                game.flags.moonAscended = true;
                updateUI();
            });
            assert.equal(await workshop.isVisible(), false, 'Нет мест у Внешнего Ученика');
            await page.evaluate(() => {
                game.flags.moonAscended = false;
                game.sect.contribution = 100000;
                game._syncSectRank(false);
                updateUI();
            });
            assert.equal(await workshop.isVisible(), false, 'Места есть, но нет изученных рецептов');
            await page.evaluate(() => {
                game.flags.moonAscended = true;
                game.artifactDust = 0;
                updateUI();
            });
            await click(workshop.locator('summary'));
            assert.equal(await workshop.locator('[data-moon-order]').count(), 1);
            assert.equal(await batch('ascend').isDisabled(), true);
            assert.match(await workshop.innerText(), /Не хватает ресурсов/);
            assert.match(await workshop.locator('.moon-shortage').innerText(), /пыли/);
            assert.doesNotMatch(await workshop.innerHTML(), /Второе Дыхание|Бездну Демонов|Эликсир Постижения|Вознести технику в Озере/);
            await page.evaluate(() => {
                game.artifactDust = 10000;
                Object.assign(game.flags, { moonAscended: true, moonTempered: true, moonSalvaged: 3, moonRuins: 3, moonAbyss: 3 });
                updateUI();
            });
            assert.equal(await batch('breath').isVisible(), true);
            assert.equal(await workshop.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
        }

        await prepare();
        await select.selectOption('iron_body');
        const price = await page.evaluate(() => {
            const recipe = game.getMoonWorkshop().recipes.find(r => r.id === 'ascend');
            return [game.pills - recipe.pills, game.artifactDust - recipe.totalDust, game.daoEssence - recipe.essence];
        });
        await click(batch('ascend'));
        assert.deepEqual(await page.evaluate(() => [game.pills, game.artifactDust, game.daoEssence]), price);
        assert.equal(await select.inputValue(), 'iron_body');
        await click(batch('ascend'));
        assert.deepEqual(await page.evaluate(() => game.getMoonWorkshop().sealed.map(b => b.techId)), ['iron_body', 'iron_body']);
        assert.equal(await batch('ascend').isDisabled(), true);
        assert.equal(await stock.count(), 0);
        console.log('PASS Два заказа на одну технику, цена с очисткой, выбор сохраняется при перерисовке');

        await click(batch('extract'));
        await page.evaluate(() => {
            game.sect.contribution = 0;
            game._syncSectRank(false);
            updateUI();
        });
        assert.match(await orders.innerText(), /Запечатано.*Экстракт Слияния/);
        assert.equal(await workshop.locator('[data-moon-order]').count(), 0);
        await click(workshop.locator('#moon-open-extracts'));
        assert.match(await stock.innerText(), /Экстракт Слияния/);
        assert.doesNotMatch(await orders.innerText(), /Экстракт Слияния/);
        await page.evaluate(() => {
            game.sect.contribution = 100000;
            game._syncSectRank(false);
            updateUI();
        });
        await click(batch('extract'));
        assert.equal(await workshop.locator('#moon-open-extracts').isDisabled(), true);
        await page.evaluate(() => switchTab('sect'));
        await click(page.locator('#btn-leave-sect'));
        assert.match(await page.locator('#leave-sect-confirm').innerText(), /Запечатанные партии.*Пилюля Вознесения.*Экстракт Слияния/);
        await click(page.locator('#leave-sect-confirm .btn-danger-btn'));
        await page.evaluate(() => switchTab('cultivation'));
        assert.equal(await workshop.isVisible(), false);
        assert.match(await stock.innerText(), /Экстракт Слияния/);
        assert.equal(await page.evaluate(() => game.getRebirthInheritance().moon.length), 0);
        console.log('PASS Открытие освобождает места, предупреждение при уходе не затрагивает расходники этой жизни');

        await prepare();
        await click(batch('dao'));
        await click(batch('breath'));
        await page.evaluate(() => {
            game.prestige.karmaUpgrades.artifactMemory = 1;
            const treasure = game.generateArtifact('rare', 'treasure');
            treasure.name = 'Старый амулет';
            game.addArtifact(treasure);
            game.equipArtifact(treasure.id);
            showRebirthModal(false);
        });
        assert.match(await page.locator('#legacy-moon').textContent(), /Эликсир Постижения.*Второе Дыхание/);
        assert.match(await page.locator('#legacy-preview').textContent(), /В сумку — Старый амулет/);
        await click(page.locator('.btn-rebirth-go'));
        await click(page.locator('.root-card[onclick="selectRootUI(\'common\')"]'));
        await click(page.locator('#btn-accept-root'));
        await page.evaluate(() => game.stop());
        assert.equal(await page.evaluate(() => game.equippedArtifacts.treasure?.secondBreath), true);
        assert.equal(await page.evaluate(() => game.artifacts.some(a => a.name === 'Старый амулет')), true);
        assert.equal(await page.locator('#moon-drink-dao').isDisabled(), true);
        await page.evaluate(() => { game.realmIndex = 3; game.joinSect('jade_purity'); updateUI(); });
        const before = await page.evaluate(() => [game.getMoonSupply('dao'), game.getMoonDaoGain()]);
        await click(page.locator('#moon-drink-dao'));
        assert.deepEqual(await page.evaluate(() => [game.getMoonSupply('dao'), game.daoProgress]), [before[0] - 1, before[1]]);
        console.log('PASS Модалка наследства, смена сокровища, Постижение в другой школе');

        await page.evaluate(() => switchTab('artifacts'));
        await click(page.locator('#art-card-second_breath'));
        assert.match(await page.locator('.forge-effects').innerText(), /смертельном откате/);
        assert.equal(await page.locator('.forge-actions .btn-disassemble,.enhance-buttons').count(), 0);
        await page.evaluate(() => {
            game.realmIndex = 9;
            game.subLevel = 4;
            // Предел 6.4 превышает срок после отката с Махаяны на 6.1.
            game.years = game.birthYear + REALMS[6].maxAge;
            game._applyDemonSetback();
            updateUI();
        });
        const timer = page.locator('#second-breath-timer');
        assert.equal(await timer.isVisible(), true);
        assert.match(await timer.innerText(), /Второе Дыхание · \d+ лет/);
        await page.evaluate(() => { game.realmIndex = 9; game.subLevel = 4; game.syncSecondBreath(true); updateUI(); });
        assert.equal(await timer.isVisible(), false);
        console.log('PASS Срок Второго Дыхания при смертельном откате и после восстановления');

        await prepare();
        await page.evaluate(() => {
            game.selectFormation('alchemyFurnace');
            game.formations.alchemyFurnace=12;
            Object.assign(game,{qi:0,daoLevel:24,refinedPills:25,artifactDust:225,stones:1230});
            updateUI();
        });
        const full=page.locator('[data-moon-recipe="full"]');
        const priceCard=page.locator('.moon-recipe').filter({has:full});
        for (const [price,dust] of [[5,45],[8,72],[12,108]]) {
            assert.ok((await priceCard.innerText()).includes(price+' очищ. · '+dust+' пыли'));
            await click(full);
        }
        assert.ok(await full.isDisabled());
        assert.deepEqual(await page.evaluate(()=>[game.refinedPills,game.artifactDust]),[0,0]);
        await page.evaluate(()=>switchTab('formations'));
        const furnace=page.locator('[data-formation="alchemyFurnace"]');
        assert.equal(await furnace.getAttribute('data-cost'),'1230');
        assert.match(await furnace.getAttribute('title'),/1,5/);
        await click(furnace);
        assert.deepEqual(await page.evaluate(()=>[game.formations.alchemyFurnace,game.stones]),[13,0]);
        console.log('PASS Цена Полной Луны после каждой дозы и цена 13-го уровня Печи');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
