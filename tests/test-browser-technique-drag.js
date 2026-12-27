// Настоящие события HTML Drag and Drop в изолированном профиле Chromium.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const ids = ['basic_breathing', 'stone_meditation', 'iron_body'];
const [neighbor, original, replacement] = ids;

async function checkLayout(browser, layout) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.stack));
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => window.addEventListener('load', () => game.stop()));
    await page.goto(index + '?layout=' + layout);
    await page.evaluate(ids => {
        game.reset();
        game.selectSpiritualRoot('common');
        game.stop();
        document.querySelectorAll('.modal-overlay').forEach(el => el.classList.remove('active'));
        game.realmIndex = 2;
        game.years = 80;
        ids.forEach(id => game.learnTechnique(id));
        game.techLevels.stone_meditation = 2;
        game.techXP.stone_meditation = 17;
        game.techXP.basic_breathing = 11;
        switchTab('techniques');
        updateUI();
        saveGame();
    }, ids);

    const card = id => page.locator(`#tech-card-${id}.tech-card[data-tech-id="${id}"]`);
    const active = page.locator('.tech-loadout');
    const library = page.locator('.tech-library');
    const freeSlot = active.locator('.tech-slot-empty');
    const state = () => page.evaluate(() => ({
        equipped: game.equippedTechniques,
        xp: game.techXP,
        levels: game.techLevels
    }));
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0))));
    async function drag(id, to) {
        await card(id).dragTo(to);
        await settle();
    }
    async function checkCards(equipped) {
        const inZone = zone => zone.locator('.tech-card').evaluateAll(nodes => nodes.map(n => n.dataset.techId).sort());
        assert.deepEqual(await inZone(active), [...equipped].sort());
        assert.deepEqual(await inZone(library), ids.filter(id => !equipped.includes(id)).sort());
        assert.equal(await freeSlot.count(), 2 - equipped.length);
        assert.deepEqual((await state()).equipped.sort(), [...equipped].sort());
    }

    assert.equal(await page.locator('body').getAttribute('data-layout'), layout === 'classic' ? null : layout);
    await checkCards([neighbor, original]);
    assert.equal(await page.locator('.tech-card .tech-status').count(), 0);
    for (const id of ids) {
        const lore = await page.evaluate(id => V2_HELP.techniqueLore[id], id);
        assert.ok(lore);
        assert.ok((await card(id).locator('.stat-tip').allTextContents()).some(tip => tip.includes(lore)), id);
        assert.ok(!(await card(id).innerText()).includes(lore), 'Описание осталось на карточке ' + id);
    }
    // У обеих техник одинаковое качество. Рамка должна отличать именно активность.
    const frame = id => card(id).evaluate(el => getComputedStyle(el).borderTopColor);
    assert.notEqual(await frame(original), await frame(replacement));

    const before = await state();
    await drag(original, page.locator('.v2-brand'));
    assert.deepEqual(await state(), before, 'Отмена вне обеих зон не расходует опыт');
    await checkCards([neighbor, original]);

    await drag(original, card(neighbor));
    assert.deepEqual((await state()).equipped, [original, neighbor]);
    assert.deepEqual((await state()).xp, before.xp);
    await drag(original, card(neighbor));
    assert.deepEqual(await state(), before, 'Возврат к прежнему порядку сохраняет опыт обеих техник');

    await card(neighbor).locator('.tech-name').hover();
    const tip = page.locator('#v2-floating-tooltip');
    await tip.waitFor({state:'visible'});
    const lore = await card(neighbor).locator('.v2-tech-lore').textContent();
    assert.ok((await tip.innerText()).includes(lore));
    await page.evaluate(() => updateUI());
    assert.ok((await tip.innerText()).includes(lore));

    await drag(original, library);
    await checkCards([neighbor]);
    const removed = await state();
    assert.equal(removed.xp[original], 0);
    assert.equal(removed.xp[neighbor], 11);
    assert.deepEqual(removed.levels, before.levels);

    await drag(replacement, freeSlot);
    await checkCards([neighbor, replacement]);
    assert.equal((await state()).xp[neighbor], 11);
    await page.evaluate(id => { game.techXP[id] = 23; updateTickUI(); }, replacement);
    await drag(original, card(replacement));
    await checkCards([neighbor, original]);
    const swapped = await state();
    assert.equal(swapped.xp[replacement], 0);
    assert.equal(swapped.xp[neighbor], 11);
    assert.deepEqual(swapped.levels, before.levels);

    // Проверяем именно сохранение операции, без ручного saveGame после переноса.
    await page.reload();
    await page.evaluate(() => { game.stop(); switchTab('techniques'); });
    assert.deepEqual(await state(), swapped);
    await checkCards([neighbor, original]);

    const minus = card(original).locator('.btn-unequip');
    assert.match(await minus.innerText(), /^[−-]$/);
    await minus.click();
    await settle();
    await checkCards([neighbor]);
    const plus = card(replacement).locator('.btn-equip');
    assert.equal(await plus.innerText(), '+');
    await plus.click();
    await settle();
    await checkCards([neighbor, replacement]);
    assert.equal((await state()).xp[neighbor], 11);

    await drag(original, card(neighbor));
    assert.deepEqual((await state()).equipped, [original, replacement]);
    await drag(neighbor, card(original));
    assert.deepEqual((await state()).equipped, [neighbor, replacement]);

    await page.evaluate(() => { game.beginRebirth(false); updateUI(); });
    const closed = await state();
    assert.equal(await page.locator('.tech-card :is(.btn-equip, .btn-unequip):enabled').count(), 0);
    await drag(neighbor, library);
    await drag(original, card(replacement));
    assert.deepEqual(await state(), closed, 'После завершения жизни запрещены снятие и замена');
    await checkCards([neighbor, replacement]);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS ' + layout + ' — перенос, обмен, отмена, опыт, сохранение и завершение жизни');
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        for (const layout of ['classic', 'jade', 'moon']) await checkLayout(browser, layout);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
