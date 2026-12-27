// Смена жизни с живым интерфейсом. Состояние кармы, летописи и настроек
// проверяется в одном профиле между перезагрузками и после переноса экспорта.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless:true, args: ['--mute-audio'] });
    try {
        const errors = [];
        const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
        async function open(width, height) {
            const page = await browser.newPage({ viewport: { width, height } });
            page.on('pageerror', e => errors.push(e.message));
            page.setDefaultTimeout(7500);
            await page.goto(url);
            await page.locator('#root-music').uncheck();
            await page.locator('#btn-accept-root').click();
            return page;
        }
        const page = await open(1366, 768);
        await page.selectOption('#layout-switch', 'moon');
        await page.evaluate(() => {
            game.years = game.birthYear + 200;
            game.realmIndex = 5;
            game.prestige.karma = 200;
            game.prestige.daoLevels = { jade_purity: 14, moon_lake: 11 };
            game.checkMilestones();
            game.recordExpeditionLore('forgotten_ruins', 0, 'regular');
            game._logLifeUpdate(game.characterAge());
            updateUI();
        });
        await page.locator('#btn-rebirth').click();
        await page.locator('[onclick="confirmVoluntaryRebirth()"]').click();
        const balance = () => page.evaluate(() => game.prestige.karma);
        const before = await balance();
        for (const id of ['memory', 'memory', 'enlightenment', 'daoCall']) {
            await page.locator('[data-karma-upgrade="' + id + '"] > button').click();
        }
        const choices = { flow:'dao', focus:'spirit', school:'moon_lake' };
        for (const [key, value] of Object.entries(choices)) await page.selectOption('#karma-' + key, value);
        const after = before - 15 - 25 - 20 - 30;
        assert.equal(await balance(), after);
        await page.reload();
        await page.locator('#rebirth-modal.active').waitFor();
        assert.equal(await balance(), after);
        assert.equal(await page.inputValue('#layout-switch'), 'moon');
        for (const [key, value] of Object.entries(choices)) assert.equal(await page.inputValue('#karma-' + key), value);
        await page.locator('.btn-rebirth-go').click();
        await page.reload();
        await page.locator('#root-modal.active').waitFor();
        await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
        await page.locator('#btn-accept-root').click();
        assert.equal(await balance(), after);
        console.log('PASS Карма списана один раз при загрузке между покупками, выбором тела и корня');
        await page.selectOption('#layout-switch','jade');
        await page.locator('#btn-pause').click();
        const state = p => p.evaluate(() => ({
            choices:game.flags.karmaChoices, life:game.prestige.totalRebirths + 1,
            strength:game.strength, spirit:game.spirit, luck:game.luck, paused:game._paused,
            dao:[game.getDaoMemoryLimit('jade_purity'), game.getDaoMemoryLimit('moon_lake')],
            unread:game.prestige.loreUnread, memories:game.prestige.personalHistory.map(r => [r.kind,r.life])
        }));
        const second = await state(page);
        assert.deepEqual(second.choices, choices);
        assert.equal(second.life, 2);
        assert.equal(second.paused, true);
        assert.deepEqual([second.strength, second.spirit, second.luck], [3,9,3]);
        assert.deepEqual(second.dao, [7,9]);
        assert.deepEqual(second.unread, ['lore-ruins-copper_lid']);
        assert.ok(second.memories.some(([kind, life]) => life === 1 && kind === 'death'));
        assert.ok(second.memories.some(([kind, life]) => life === 2 && kind === 'trace'));
        const snapshot = await page.evaluate(() => JSON.stringify(getSaveableState()));
        await page.reload();
        assert.equal(await page.inputValue('#layout-switch'), 'jade');
        assert.deepEqual(await state(page), second);
        const other = await open(390, 844);
        assert.ok(await other.evaluate(data => importSave(data), snapshot));
        assert.deepEqual(await state(other), second);
        await other.locator('#btn-findings').click();
        assert.equal(await other.locator('#lore-article .is-target').getAttribute('data-entry'), 'copper_lid');
        await other.locator('#lore-book [data-region="personal"]').click();
        assert.deepEqual(await other.locator('#lore-personal h4').allInnerTexts(), ['Жизнь 2', 'Жизнь 1']);
        await other.locator('#lore-close').click();
        await other.reload();
        assert.deepEqual(await state(other), { ...second, unread: [] });
        assert.deepEqual(await state(page), second);
        assert.deepEqual(errors, []);
        console.log('PASS Два оформления, новая жизнь и перенос на узкий экран сохраняют выборы, паузу и Летопись');
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
