// Взаимодействие с числовыми подсказками и переходы в Павильон знаний.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const file = name => pathToFileURL(path.resolve(__dirname, '..', name)).href;
const root = '#v2-floating-tooltip';
const visible = '.v2-floating-tooltip:visible';
const links = 'a.modifier-row';

async function prepare(page) {
    page.setDefaultTimeout(5000);
    // Время наведения не зависит от загруженности машины в CI.
    const time = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time });
    await page.clock.pauseAt(time);
    await page.goto(file('index.html'));
    await page.locator('#btn-accept-root').click();
    await page.clock.runFor(1);
    await page.evaluate(() => {
        game.stop();
        game.realmIndex = 5;
        game.years = 100;
        game.strength = 30;
        game.spirit = 20;
        game.luck = 1;
        game.joinSect('jade_purity');
        game.daoLevel = 9;
        game.selectedFormations = ['wardCircle'];
        game.formations.wardCircle = 1;
        game.flags.demonFailsafeUsed = true;
        game.artifacts = [game.generateArtifact('common', 'weapon')];
        updateUI();
    });
}

async function checkLayers(page, count) {
    const layers = page.locator(visible);
    assert.equal(await layers.count(), count);
    for (const layer of await layers.all()) {
        assert.ok(await layer.evaluate(el => {
            const r = el.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1
                && el.scrollWidth <= el.clientWidth + 1;
        }), 'Список выходит за границы экрана');
        const rows = await layer.locator(links).evaluateAll(nodes =>
            nodes.map(a => [a.getAttribute('href'), a.target, a.rel]));
        assert.ok(rows.length, 'Нет ссылок на источники бонусов');
        assert.equal(await layer.locator('a').count(), rows.length, 'Отдельная ссылка за пределами списка');
        assert.doesNotMatch(await layer.innerText(), /итого|сумма|Павильон знаний|undefined|NaN/i);
        for (const [href, target, rel] of rows) {
            assert.match(href, /^wiki\.html#[\w-]+(?:\/[\w-]+)?$/);
            assert.equal(target, '_blank');
            assert.match(rel, /\bnoopener\b/);
        }
    }
}

async function moveTo(page, node) {
    const box = await node.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 14 });
    assert.ok(await node.evaluate(el => el.matches(':hover')), 'Курсор потерял строку при переходе между списками');
}

async function openArticle(page, hash, activate) {
    const [article] = await Promise.all([page.waitForEvent('popup'), activate()]);
    await article.waitForURL(file('wiki.html') + hash, { timeout: 5000 });
    await article.locator('#reading h1').waitFor({ timeout: 5000 });
    if (hash.includes('/')) assert.equal(await article.locator('#part-' + hash.split('/')[1]).count(), 1);
    assert.equal(await article.evaluate(() => window.opener === null), true);
    await article.close();
    await page.bringToFront();
}

(async () => {
    const browser = await chromium.launch();
    try {
        const errors = [];
        async function createPage(options) {
            const context = await browser.newContext(options);
            context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
            const page = await context.newPage();
            await prepare(page);
            return page;
        }
        const page = await createPage({ viewport: { width: 1280, height: 720 } });
        const demon = page.locator('#demon-chance');
        const tip = page.locator(root);
        const locked = page.locator(root + '.is-locked');
        const base = tip.locator(links).filter({ hasText: 'Базовый риск' });
        await demon.hover();
        await checkLayers(page, 1);
        assert.equal(await locked.count(), 0);
        await page.clock.runFor(600);
        assert.equal(await locked.count(), 0);
        await page.clock.runFor(150);
        assert.equal(await locked.count(), 1);

        const frozen = await tip.innerText();
        const before = await demon.innerText();
        await page.evaluate(() => { game.luck = 100; updateUI(); });
        assert.notEqual(await demon.innerText(), before);
        assert.equal(await tip.innerText(), frozen, 'Обновление игры изменило закреплённый список');
        await moveTo(page, base);
        await page.clock.runFor(250);
        await checkLayers(page, 2);
        const threshold = page.locator(visible).nth(1).locator(links).filter({ hasText: 'Порог встречи' });
        await moveTo(page, threshold);
        await page.clock.runFor(190);
        await checkLayers(page, 3);
        const panels = await page.locator(visible).evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
        for (const a of panels) for (const b of panels) {
            if (a !== b) assert.ok(a.right <= b.left || a.left >= b.right || a.top >= b.bottom || a.bottom <= b.top,
                "При изменении направления вложенные списки наложились друг на друга");
        }
        await openArticle(page, '#demon/threshold', async () => {
            await page.mouse.down();
            await page.mouse.up();
        });
        console.log('PASS Закрепление, обновление героя, движение мышью во вложенный список и открытие порога демона');

        await page.keyboard.press('Escape');
        await page.mouse.move(2, 2);
        await demon.hover();
        await page.clock.runFor(750);
        assert.notEqual(await tip.innerText(), frozen, 'Новое наведение должно учитывать изменившиеся бонусы');
        await moveTo(page, base);
        await page.clock.runFor(250);
        await checkLayers(page, 2);
        await page.keyboard.press('Escape');
        await checkLayers(page, 0);
        await page.mouse.move(2, 2);
        await demon.hover();
        await page.clock.runFor(750);
        await page.mouse.move(2, 2);
        await page.clock.runFor(300);
        await checkLayers(page, 0);
        for (const selector of ['#breakthrough-chance', '#demon-chance', '.qi-per-sec', '.stat-with-tip:has(#tip-combat)']) {
            await page.locator(selector).hover();
            await checkLayers(page, 1);
            await page.clock.runFor(50);
        }
        await page.mouse.move(2, 2);
        await page.clock.runFor(1200);
        await checkLayers(page, 0);
        console.log('PASS Escape и уход мыши закрывают списки, после быстрых наведений подсказки не возвращаются');

        // Escape из ссылки возвращает фокус на исходный показатель.
        // Начинаем отдельный клавиатурный проход с другого элемента.
        await page.locator('#btn-pause').focus();
        await demon.focus();
        await checkLayers(page, 1);
        await page.keyboard.press('Tab');
        const focused = tip.locator(links + ':focus');
        assert.equal(await focused.count(), 1);
        assert.ok(await base.evaluate(el => el === document.activeElement));
        await page.keyboard.press('ArrowRight');
        await checkLayers(page, 2);
        assert.ok(await threshold.evaluate(el => el === document.activeElement));
        await page.keyboard.press('ArrowLeft');
        await checkLayers(page, 1);
        assert.ok(await base.evaluate(el => el === document.activeElement));
        const hash = await focused.evaluate(a => a.hash);
        await openArticle(page, hash, () => page.keyboard.press('Enter'));
        await page.keyboard.press('Escape');
        await checkLayers(page, 0);
        await page.locator('.tab-btn[data-tab="artifacts"]').click();
        await page.clock.runFor(1);
        await page.locator('.enhance-chance').hover();
        await checkLayers(page, 1);
        console.log('PASS Клавиатурный переход в справочник и ссылки у шанса заточки');

        await page.evaluate(() => switchTab('cultivation'));
        for (const [stars, risk, chance] of [[0,45,8], [1,55,13], [2,70,18], [3,85,23]]) {
            await page.keyboard.press('Escape');
            await page.mouse.move(2, 2);
            await page.evaluate(stars => {
                game.prestige.lastBody = 'fortune_child';
                game.prestige.bodyAscensions.fortune_child = stars;
                updateUI();
            }, stars);
            const label = 'Дитя Фортуны' + (stars ? ' ★' + stars : '');
            const name = tip.locator(links).filter({hasText:label});
            await demon.hover();
            assert.ok((await name.innerText()).includes('−' + risk + ' п. п.'));
            await page.keyboard.press('Escape');
            await page.locator('#breakthrough-chance').hover();
            assert.ok((await name.innerText()).includes('+' + chance + ' п. п.'));
            const profile = await page.locator('#tip-body').textContent();
            assert.ok(profile.includes('−' + risk + ' п. п.') && profile.includes('+' + chance + ' п. п.'));
        }
        console.log('PASS Профиль и обе подсказки указывают действующие бонусы Дитя Фортуны на всех четырёх ступенях');

        await page.keyboard.press('Escape');
        await page.mouse.move(2, 2);
        const schoolSkills = await page.evaluate(() => {
            game.prestige.lastBody = 'sect_genius';
            game.prestige.bodyAscensions.sect_genius = 2;
            game.prestige.karmaUpgrades.techSlots = 3;
            game.sect.contribution = 2000;
            game._syncSectRank();
            const skills = game.getSectTechniques();
            for (const skill of skills) {
                if (!game.isTechEquipped(skill.id)) game.equipTechnique(skill.id);
                game.techLevels[skill.id] = skill.maxLevel;
            }
            updateUI();
            return skills.map(t => t.name);
        });
        await page.locator('#breakthrough-chance').hover();
        const mastery = tip.locator(links).filter({hasText:'Гений Секты ★2'});
        assert.match(await mastery.innerText(), /\+8 п\. п\./);
        await page.clock.runFor(750);
        await moveTo(page, mastery);
        await page.clock.runFor(250);
        await checkLayers(page, 2);
        const bonuses = page.locator(visible).nth(1).locator(links);
        assert.equal(await bonuses.count(), 2);
        for (const name of schoolSkills)
            assert.match(await bonuses.filter({hasText:name}).innerText(), /\+4 п\. п\./);
        await page.keyboard.press('Escape');
        await page.evaluate(() => {
            game.unequipTechnique(game.getSectTechniques()[1].id);
            switchTab('sect');
            updateUI();
        });
        assert.match(await page.locator('.sect-active-bonuses').innerText(), /Гений Секты · прорыв \+4 п\. п\./);
        console.log('PASS Подсказка Гения показывает обе техники отдельно, снятие одной оставляет 4 п. п.');

        const phone = await createPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        const badge = phone.locator('#demon-chance');
        await badge.scrollIntoViewIfNeeded();
        await badge.tap();
        assert.equal(await phone.locator(root + '.is-locked').count(), 1);
        await checkLayers(phone, 1);
        assert.deepEqual(errors, []);
        console.log('PASS На телефоне одно касание сразу закрепляет подсказку в пределах экрана');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
