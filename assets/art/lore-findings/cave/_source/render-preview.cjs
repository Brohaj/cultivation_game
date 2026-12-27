const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
(async () => {
 const browser = await chromium.launch({ headless: true });
 try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(path.join(root, 'preview.html')).href);
  await page.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const dimensions = await page.locator('.sample img').evaluateAll(images => images.map(image => ({ width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight })));
  assert.equal(dimensions.length, 21);
  dimensions.forEach((value, i) => { const expected = [32, 64, 144][Math.floor(i / 7)]; assert.equal(value.width, expected); assert.equal(value.height, expected); assert.equal(value.naturalWidth, 256); assert.equal(value.naturalHeight, 256); });
  const backgrounds = await page.locator('body,.sample').evaluateAll(elements => elements.map(element => getComputedStyle(element).backgroundColor));
  backgrounds.forEach(color => assert.equal(color, 'rgb(20, 30, 33)'));
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('main').screenshot({ path: path.join(root, 'preview.png') });
  await page.goto(pathToFileURL(path.join(root, '_review/details-256.html')).href);
  await page.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const detailSizes = await page.locator('img').evaluateAll(images => images.map(image => ({ width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height })));
  assert.equal(detailSizes.length, 7);
  detailSizes.forEach(value => { assert.equal(value.width, 256); assert.equal(value.height, 256); });
  await page.screenshot({ path: path.join(root, '_review/details-256.png'), fullPage: true });
  const validation = JSON.parse(fs.readFileSync(path.join(root, '_review/validation.json'), 'utf8'));
  assert.equal(validation.exported, 7);
  fs.writeFileSync(path.join(root, '_review/preview-validation.json'), JSON.stringify({ background: '#141e21', cssPixelsPerDevicePixel: 1, itemCount: 7, nativeSizes: [32, 64, 144], thumbnailCount: dimensions.length, dimensions, detailSize: 256, errors }, null, 2) + '\n');
  console.log('PASS: 21 native-size placements at32/64/144px; exact#141e21 background; all7PNG decoded; details256px;0 browser errors');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
