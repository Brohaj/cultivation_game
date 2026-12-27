// Экспорт исходной живописи в игровые PNG; ART_NODE_MODULES указывает каталог с sharp.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require(process.env.ART_NODE_MODULES ? path.join(process.env.ART_NODE_MODULES, 'sharp') : 'sharp');
const root = path.resolve(__dirname, '..');
const items = [
 ['forest_golden_leaf.png', 'Золотой лист'],
 ['forest_measuring_thread.png', 'Мерная нить'],
 ['forest_straw_hat.png', 'Соломенная шляпа'],
 ['forest_branch_section.png', 'Срез древней ветви'],
 ['forest_jade_record.png', 'Нефритовая табличка Лунного Озера'],
 ['forest_life_seed.png', 'Семя Жизни'],
 ['forest_name_tablet.png', 'Старая именная дощечка']
];

function bounds(data, width, height, threshold = 8) {
 let left = width, top = height, right = -1, bottom = -1;
 for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  if (data[(y * width + x) * 4 + 3] <= threshold) continue;
  left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
 }
 if (right < 0) throw new Error('Empty image');
 return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

(async () => {
 const records = [];
 for (const [file, name] of items) {
  const source = path.join(__dirname, file);
  if (!fs.existsSync(source)) continue;
  const metadata = await sharp(source).metadata();
  if (!metadata.hasAlpha) throw new Error(`${file}: source has no alpha`);
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const object = bounds(data, info.width, info.height);
  if (object.width >= info.width && object.height >= info.height) throw new Error(`${file}: opaque background`);
  // 212 px / 256 = 82.8%: единый масштаб, прозрачные поля, сохранённый альфа-канал.
  const cut = await sharp(source).extract(object).resize({ width: 212, height: 212, fit: 'inside', kernel: 'lanczos3' }).png().toBuffer();
  const size = await sharp(cut).metadata();
  const output = path.join(root, file);
  await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
   .composite([{ input: cut, left: Math.floor((256 - size.width) / 2), top: Math.floor((256 - size.height) / 2) }])
   .png({ compressionLevel: 9 }).toFile(output);
  const final = await sharp(output).metadata();
  const pixels = await sharp(output).ensureAlpha().raw().toBuffer();
  const finalBounds = bounds(pixels, 256, 256);
  const occupancy = Math.max(finalBounds.width, finalBounds.height) / 256;
  if (final.width !== 256 || final.height !== 256 || !final.hasAlpha || occupancy < .80 || occupancy > .85) throw new Error(`${file}: invalid final format`);
  let clear = 0, solid = 0;
  for (let i = 3; i < pixels.length; i += 4) { if (!pixels[i]) clear++; if (pixels[i] === 255) solid++; }
  const cornerAlpha = [pixels[3], pixels[(255 * 4) + 3], pixels[(255 * 256 * 4) + 3], pixels[pixels.length - 1]];
  if (cornerAlpha.some(alpha => alpha !== 0)) throw new Error(`${file}: nontransparent corner`);
  const entry = { file, name, width: 256, height: 256, format: 'png', hasAlpha: final.hasAlpha, occupancy: +occupancy.toFixed(4), bounds: finalBounds, transparentPixels: clear, opaquePixels: solid, cornerAlpha, bytes: fs.statSync(output).size };
  records.push(entry);
  console.log(`${file}: 256x256 RGBA, ${(occupancy * 100).toFixed(1)}%, ${entry.bytes} bytes`);
 }
 fs.writeFileSync(path.join(root, '_review/validation.json'), JSON.stringify({ exported: records.length, target: 7, lighting: 'upper-left', items: records }, null, 2) + '\n');
})().catch(error => { console.error(error); process.exitCode = 1; });
