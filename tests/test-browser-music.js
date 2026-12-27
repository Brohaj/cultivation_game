// Настоящее декодирование фрагментов в Chromium, без вывода звука на устройство.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ogg': 'audio/ogg' };
const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    fs.readFile(file, (error, data) => {
        if (error) return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
    });
});

async function checkPlayback(browser, url) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    const local = url.startsWith('file:');
    const requests = [], errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('filechooser', () => errors.push('Игра запросила выбор файла'));
    page.on('request', req => {
        if (req.url().endsWith('.ogg')) requests.push([req.resourceType(), path.basename(req.url())]);
    });
    // У повторного запуска из кеша может не быть сетевого запроса.
    await page.addInitScript(() => {
        window.sourceStarts = 0;
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
            window.sourceStarts++;
            return start.apply(this, args);
        };
    });
    const playingAfter = time => page.waitForFunction(t => {
        if (GameMusic.state === 'error') throw Error(GameMusic.error);
        return GameMusic.playing && GameMusic.state === 'playing' && GameMusic.currentTime > t;
    }, time);
    await page.goto(url);
    await page.locator('#btn-accept-root').waitFor();
    assert.deepEqual(requests, [], 'До принятия корня музыка не загружается');
    await page.locator('#btn-accept-root').click();
    await playingAfter(0);
    assert.equal(await page.evaluate(() => GameMusic.volume), 0.35);
    assert.deepEqual(requests[0], [local ? 'media' : 'fetch', '0000.ogg']);

    const pause = page.locator('#btn-pause');
    await page.evaluate(() => GameMusic.seek(5));
    await playingAfter(5);
    await pause.click();
    await page.waitForFunction(() => !GameMusic.playing && GameMusic.state === 'paused');
    const position = await page.evaluate(() => GameMusic.currentTime);
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => GameMusic.currentTime), position);
    await pause.click();
    assert.ok(await page.evaluate(t => GameMusic.currentTime >= t, position), 'Продолжение с места паузы');
    await playingAfter(position);
    assert.equal(await page.evaluate(() => GameMusic.loadedParts), 1);
    if (!local) {
        assert.equal(requests.length, 1);
        assert.equal(await page.evaluate(() => window.sourceStarts), 3, 'Старт, перемотка и продолжение без дублей');
    }

    // Переход на следующий 15-секундный фрагмент должен произойти сам.
    await page.evaluate(() => GameMusic.seek(14.7));
    await playingAfter(15);
    assert.equal(await page.evaluate(() => GameMusic.part), 2);
    assert.equal(await page.evaluate(() => GameMusic.loadedParts), 2);
    assert.equal(requests.at(-1)[1], '0001.ogg');
    await page.evaluate(() => GameMusic.seek(GameMusic.duration - 0.3));
    await page.waitForFunction(() => GameMusic.part === 1 && GameMusic.currentTime > 0 && GameMusic.playing);
    console.log('PASS ' + (local ? 'file:// Audio' : 'HTTP Web Audio') + ' — старт, пауза и смена фрагментов');

    const enabled = page.locator('#music-enabled');
    const volume = page.locator('#music-volume');
    await page.locator('[data-tab="options"]').click();
    assert.equal(await enabled.isChecked(), true);
    assert.equal(await volume.inputValue(), '35');
    await volume.press('ArrowRight');
    assert.equal(await page.evaluate(() => GameMusic.volume), 0.36);
    await enabled.uncheck();
    await page.waitForFunction(() => !GameMusic.playing && GameMusic.state === 'paused');
    requests.length = 0;
    await page.reload();
    await page.locator('[data-tab="options"]').click();
    assert.equal(await enabled.isChecked(), false);
    assert.equal(await volume.inputValue(), '36');
    assert.equal(await page.evaluate(() => GameMusic.volume), 0.36);
    assert.equal(await page.evaluate(() => GameMusic.playing), false);
    assert.deepEqual(requests, []);
    await enabled.check();
    await playingAfter(0);
    await volume.press('Home');
    await page.waitForFunction(() => !GameMusic.playing && GameMusic.volume === 0);
    await volume.press('End');
    await playingAfter(0);
    await page.evaluate(() => GameMusic.seek(6));
    await playingAfter(6);
    await page.reload();
    assert.equal(await page.evaluate(() => GameMusic.playing), false);
    await page.locator('[data-tab="milestones"]').click();
    await playingAfter(6);
    // При добровольном рассеивании часы останавливаются посреди обработки
    // клика. Нельзя полагаться на следующий тик для остановки музыки.
    await page.evaluate(() => {
        game.realmIndex = 5;
        game.years = game.birthYear + 200;
        updateUI();
    });
    await page.locator('#btn-rebirth').click();
    await page.locator('[onclick="confirmVoluntaryRebirth()"]').click();
    await page.locator('#rebirth-modal.active').waitFor();
    const stoppedAt = await page.evaluate(() => {
        if (game.tickTimer || GameMusic.playing || GameMusic.state !== 'paused') throw Error('Музыка осталась в меню кармы');
        return GameMusic.currentTime;
    });
    await page.locator('.btn-rebirth-go').click();
    await page.locator('#root-modal.active').waitFor();
    assert.equal(await page.evaluate(() => GameMusic.currentTime), stoppedAt);
    await page.locator('.root-card[onclick="selectRootUI(\'common\')"]').click();
    await page.locator('#btn-accept-root').click();
    await playingAfter(stoppedAt);
    console.log('PASS Переход через карму и выбор корня приостанавливает и продолжает музыку');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS Громкость и отключение музыки сохраняются после перезагрузки');
}

async function checkOptOutAndRetry(browser, url) {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    let attempts = 0;
    await page.route('**/music/audio/*.ogg', route => {
        attempts++;
        return route.fulfill({ status:404 });
    });
    await page.goto(url);
    await page.locator('#root-music').uncheck();
    await page.locator('#btn-accept-root').click();
    await page.locator('[data-tab="options"]').click();
    assert.equal(attempts, 0);
    assert.equal(await page.locator('#music-enabled').isChecked(), false);
    await page.locator('#music-enabled').check();
    await page.locator('#music-retry').waitFor();
    assert.equal(attempts, 3);
    assert.ok(await page.evaluate(() => !!game.tickTimer && !game._paused));
    await page.unroute('**/music/audio/*.ogg');
    await page.locator('#music-retry').click();
    await page.waitForFunction(() => GameMusic.state === 'playing' && GameMusic.currentTime > 0);
    await page.close();
    console.log('PASS Отключение до начала жизни, игра без сети и повторная загрузка');
}

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
        const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
        await checkPlayback(browser, url);
        await checkPlayback(browser, pathToFileURL(path.join(root, 'index.html')).href);
        await checkOptOutAndRetry(browser, url);
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
