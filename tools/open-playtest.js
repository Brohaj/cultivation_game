const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function openPlaytest(save, { headless = false } = {}) {
    const json = JSON.stringify({ ...save, paused: true });
    const browser = await chromium.launch({ headless });
    try {
        // Временный профиль живёт до закрытия последней вкладки, включая справочник.
        const context = await browser.newContext({ viewport: null });
        context.on('page', tab => tab.once('close', () => {
            if (!context.pages().length) void browser.close();
        }));
        const page = await context.newPage();
        const errors = [];
        const onError = error => errors.push(error);
        page.on('pageerror', onError);
        await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
        if (errors.length) throw errors[0];

        // Штатный импорт выполняется один раз. После F5 загружается прогресс тестера.
        await page.evaluate(data => {
            if (!importSave(data)) throw new Error('Игра отклонила тестовое сохранение.');
            if (!game._paused) throw new Error('Не удалось запустить игру на паузе.');
        }, json);
        page.off('pageerror', onError);
        if (errors.length) throw errors[0];
        return { browser, page };
    } catch (error) {
        await browser.close();
        throw error;
    }
}

module.exports = { openPlaytest };
