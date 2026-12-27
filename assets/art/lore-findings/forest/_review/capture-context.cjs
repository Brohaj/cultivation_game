// Read-only game capture for an art presentation; isolated Chromium context.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../../../../..');

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
        await page.locator('#btn-accept-root').click();
        const fixture = JSON.parse(fs.readFileSync(path.join(root, 'test-fixtures/player-report-v14.json'), 'utf8'));
        await page.evaluate(saved => {
            game.stop();
            applyLoadedState(saved);
            game.pause();
            document.querySelectorAll('.modal-overlay.active').forEach(element => element.classList.remove('active'));
            game.years = 40;
            game.birthYear = 0;
            game.gameOver = false;
            game.pendingRebirth = null;
            game.expedition = null;
            game.lastExpeditionReward = null;
            game.ascendedLocations = {};
            game.realmIndex = 3;
            game.subLevel = 1;
            game.stones = 100000;
            game.strength = 1000;
            game.daoLevel = 4;
            switchTab('expeditions');
            updateUI();
            // Existing location text only, not a new narrative or game event.
            addLog(LOCATIONS.find(location => location.id === 'spirit_forest').description, 'event');
            addLog(game.getLocationName('spirit_forest'), 'system');
        }, fixture);
        await page.locator('#expeditions-list .scenery-image').evaluateAll(images => Promise.all(images.map(async image => {
            image.loading = 'eager';
            await image.decode();
        })));
        await page.locator('#expeditions-list .expedition-card').first().scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(__dirname, 'current-game.png'), animations: 'disabled' });
        const details = await page.evaluate(() => {
            const rect = element => {
                if (!element) return null;
                const bounds = element.getBoundingClientRect();
                return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
            };
            const paint = element => {
                if (!element) return null;
                const style = getComputedStyle(element);
                return { background: style.backgroundColor, color: style.color, border: style.borderColor, fontSize: style.fontSize, lineHeight: style.lineHeight };
            };
            const forest = document.querySelector('#expeditions-list .expedition-card');
            const chronicles = document.querySelector('.v2-event-panel');
            const entry = document.querySelector('#event-log .log-entry');
            return {
                viewport: { width: innerWidth, height: innerHeight },
                forest: { rect: rect(forest), paint: paint(forest), title: forest?.querySelector('.expedition-name')?.textContent },
                chronicles: { rect: rect(chronicles), paint: paint(chronicles) },
                log: { rect: rect(document.getElementById('event-log')), paint: paint(document.getElementById('event-log')) },
                firstEntry: { rect: rect(entry), paint: paint(entry) },
                palette: Object.fromEntries(['--v2-bg','--v2-panel','--v2-surface','--v2-line','--v2-text','--v2-muted','--v2-jade','--v2-gold'].map(name => [name, getComputedStyle(document.body).getPropertyValue(name).trim()]))
            };
        });
        fs.writeFileSync(path.join(__dirname, 'current-game.json'), JSON.stringify({ ...details, pageErrors: errors }, null, 2) + '\n');
        console.log(JSON.stringify({ ...details, pageErrors: errors }, null, 2));
        await context.close();
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
