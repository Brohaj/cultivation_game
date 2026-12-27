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
  assert.equal(await page.locator('.item').count(), 7);
  const dimensions = await page.locator('.sizes img').evaluateAll(images => images.map(image => ({ width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight })));
  assert.equal(dimensions.length, 14);
  dimensions.forEach((value, i) => { assert.equal(value.width, i % 2 ? 32 : 24); assert.equal(value.height, i % 2 ? 32 : 24); assert.equal(value.naturalWidth, 256); assert.equal(value.naturalHeight, 256); });
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(root, 'preview.png'), fullPage: true });
  const context = await page.locator('.context-title').boundingBox();
  await page.screenshot({ path: path.join(root, '_review/icons-sheet.png'), clip: { x: 0, y: 0, width: 1500, height: Math.floor(context.y) } });
  await page.locator('.stage').screenshot({ path: path.join(root, '_review/interface-placement.png') });
  const validation = JSON.parse(fs.readFileSync(path.join(root, '_review/validation.json'), 'utf8'));
  assert.equal(validation.exported, 7);
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ series: 'forest', generator: 'built-in image_gen', preview: 'preview.png', gallery: 'preview.html', styleGuide: 'style-guide.json', prompts: 'prompts.json', nativeSizeReview: { sizes: [24, 32], pixelsPerCSSPixel: 1, image: '_review/icons-sheet.png', firstThree: '_review/first-three-study.png' }, items: validation.items }, null, 2) + '\n');
  console.log('PASS: 7 PNG256 RGBA; 14 native-size thumbnail placements; all images decoded; 0 browser errors; preview PNG/HTML exported');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
