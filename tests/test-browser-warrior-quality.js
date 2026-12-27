const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        const card = id => page.locator(`.expedition-card[data-location="${id}"]`);
        const hint = id => card(id).locator('.v2-expedition-quality');
        const cave = card('beast_cave');
        let passed = 0;
        async function check(name, run) {
            await run();
            console.log('PASS ' + name);
            passed++;
        }
        async function prepare(stars, body = 'wandering_warrior') {
            await page.evaluate(({stars, body}) => {
                game.reset(); game.selectSpiritualRoot('common'); game.stop();
                document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
                game.realmIndex = 7; game.years = 100; game.stones = 500;
                game.strength = 500; game.luck = 0;
                game.prestige.lastBody = body;
                game.prestige.bodyAscensions[body] = stars;
                game.milestones.push('win_combat'); game.joinSect('crimson_flame');
                switchTab('expeditions'); updateUI();
            }, {stars, body});
        }
        await check('Воин без звёзд и другие тела не видят подсказки Воина', async () => {
            for (const [stars, body] of [[0, 'wandering_warrior'], [1, 'alchemist_heir'], [3, 'heavens_child']]) {
                await prepare(stars, body);
                assert.equal(await page.locator('.v2-expedition-quality').count(), 0);
            }
        });
        await check('Бонус зависит от опасности самой локации и исчезает при фиксированном качестве', async () => {
            await prepare(1);
            assert.equal(await cave.locator('.expedition-danger').innerText(), 'Безопасно');
            assert.match(await hint('beast_cave').innerText(), /75% найденных артефактов — духовного качества/);
            assert.match(await hint('immortal_palace').innerText(), /19% найденных артефактов — небесного качества/);
            assert.equal(await card('sect_secret_realm').count(), 0);
            await page.evaluate(() => {game.sect.rank=4;game.sect.contribution=100000;renderExpeditions();});
            for (const id of ['spirit_forest', 'heavenly_auction', 'sect_secret_realm']) {
                assert.equal(await card(id).count(), 1);
                assert.equal(await hint(id).count(), 0);
            }
            await page.evaluate(() => {
                game.ascendedLocations.spirit_forest = game.ascendedLocations.heavenly_auction = 1;
                renderExpeditions();
            });
            assert.match(await hint('spirit_forest').innerText(), /75%/);
            assert.equal(await hint('heavenly_auction').count(), 0);
        });
        await check('Качество трофея растёт со звёздами. Шансы самого предмета остаются 30% и 100%', async () => {
            for (const [stars, chance] of [[1, '43,75%'], [2, '57,81%'], [3, '68,36%']]) {
                await prepare(stars);
                await page.evaluate(() => { game.ascendedLocations.beast_cave = 1; renderExpeditions(); });
                assert.equal(await hint('beast_cave').locator('.art-tier-rare').innerText(), chance);
                assert.match(await hint('beast_cave').innerText(), /мистического качества/);
                assert.ok((await hint('beast_cave').getAttribute('title')).includes(`из ${stars + 1} бросков`));
                assert.match(await cave.locator('[data-mode="regular"]').innerText(), /Артефакт · 30%/);
                assert.match(await cave.locator('[data-mode="hunt"]').innerText(), /Артефакт · 100%/);
            }
        });
        await check('Подсказка помещается на мобильном экране и сохраняется в пути после перезагрузки', async () => {
            await prepare(1);
            for (const width of [1280, 390, 320]) {
                await page.setViewportSize({width, height: 800});
                assert.equal(await page.locator('.v2-expedition-quality').evaluateAll(nodes =>
                    nodes.length > 0 && nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1)), true);
                assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
            }
            await cave.locator('[data-mode="hunt"] button').click({timeout: 4000});
            await page.waitForFunction(() => game.expedition?.mode === 'hunt', undefined, {timeout: 4000});
            await page.evaluate(() => { game.pause(); saveGame(); });
            await page.reload();
            await page.evaluate(() => { switchTab('expeditions'); updateUI(); });
            assert.equal(await page.evaluate(() => game.expedition.mode), 'hunt');
            assert.match(await hint('beast_cave').innerText(), /75% найденных артефактов/);
        });
        assert.deepEqual(errors, []);
        console.log(`${passed} warrior quality browser checks passed, 0 page errors`);
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
