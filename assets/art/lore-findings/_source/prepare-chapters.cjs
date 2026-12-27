// Издательский размер находок Летописи. Запускать через Node с sharp в ART_NODE_MODULES.
// Иллюстрации и их альфа-канал берутся из _source каждой главы.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sharp = require(process.env.ART_NODE_MODULES ? path.join(process.env.ART_NODE_MODULES, 'sharp') : 'sharp');
const root = path.resolve(__dirname, '..');
const chapters = ['ruins', 'abyss', 'palace'];

function bounds(data, width, height) {
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] <= 8) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
    }
    if (right < 0) throw new Error('Пустой рисунок');
    return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

async function exportIcon(dir, file, name) {
    const source = path.join(dir, '_source', file);
    const original = sharp(source);
    if (!(await original.metadata()).hasAlpha) throw new Error(file + ' без прозрачности');
    const { data, info } = await original.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const area = bounds(data, info.width, info.height);
    if (area.width === info.width && area.height === info.height) throw new Error(file + ' заполняет весь холст');
    // Как в Лесу и Пещере, у предмета 22 прозрачных пикселя по длинной стороне.
    const { data: icon, info: size } = await sharp(source).extract(area)
        .resize({ width: 212, height: 212, fit: 'inside', kernel: 'lanczos3' })
        .png().toBuffer({ resolveWithObject: true });
    const result = await sharp({ create: { width: 256, height: 256, channels: 4, background: '#00000000' } })
        .composite([{ input: icon, left: Math.floor((256 - size.width) / 2), top: Math.floor((256 - size.height) / 2) }])
        .png({ compressionLevel: 9 }).toBuffer();
    const pixels = await sharp(result).ensureAlpha().raw().toBuffer();
    const box = bounds(pixels, 256, 256);
    const extent = Math.max(box.width, box.height);
    if (extent < 210 || extent > 214) throw new Error(file + ' неверный масштаб');
    const out = path.join(dir, file);
    if (!fs.existsSync(out) || !fs.readFileSync(out).equals(result)) fs.writeFileSync(out, result);
    console.log(file, box.width + '×' + box.height, result.length);
    return { file, name, width: 256, height: 256, channels: 4, hasAlpha: true, bounds: box, bytes: result.length };
}

(async () => {
    const partial = process.argv.includes('--partial');
    for (const id of chapters) {
        const dir = path.join(root, id);
        const source = fs.readFileSync(path.resolve(root, '../../../data/lore', id + '.js'), 'utf8');
        const book = vm.runInNewContext(source + '\n' + id.toUpperCase() + '_LORE');
        const items = [];
        for (const [key, finding] of Object.entries(book.findings)) {
            const file = finding.icon || id + '_' + key + '.png';
            if (partial && !fs.existsSync(path.join(dir, '_source', file))) continue;
            items.push(await exportIcon(dir, file, finding.title));
        }
        if (items.length !== Object.keys(book.findings).length) continue;
        const manifest = { series: id, title: book.title + ' · ' + book.story, generator: 'built-in image_gen',
            prompts: 'prompts.json', gallery: '../preview.html#' + id, items };
        fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
