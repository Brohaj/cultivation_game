// Экспорт Сада Вечной Весны. ART_NODE_MODULES — каталог с sharp.
const path = require('node:path');
const sharp = require(process.env.ART_NODE_MODULES ? path.join(process.env.ART_NODE_MODULES, 'sharp') : 'sharp');

const canvas = { width: 1536, height: 1024 };
const source = name => path.join(__dirname, 'spring_' + name + '.png');
const output = file => path.join(__dirname, '..', 'spring_' + file);

// Точка у корней в оригинале и ширина всего слоя до добавления полей.
const seedling = { x: 674, y: 935, width: 208 };
const layers = {
    sprout: seedling,
    wilted: seedling,
    young: { x: 556, y: 1196, width: 444 },
    growing: { x: 548, y: 1215, width: 756 }
};

async function prepare() {
    // I–III используют общий сад. На IV ива, берег и отражения написаны вместе.
    for (const name of ['garden', 'mature']) {
        const scene = sharp(source(name));
        const size = await scene.metadata();
        if (size.width !== canvas.width || size.height !== canvas.height) throw Error('Неверный размер сцены ' + name);
        await scene.webp({ quality: 95, effort: 6 }).toFile(output(name + '.webp'));
    }
    for (const [name, layer] of Object.entries(layers)) {
        const art = sharp(source(name));
        const meta = await art.metadata();
        if (!meta.hasAlpha) throw Error('Нет прозрачности в ' + name);
        const scale = layer.width / meta.width;
        const input = await art.resize({ width: layer.width }).png().toBuffer();
        const left = Math.round(768 - layer.x * scale);
        const top = Math.round(815 - layer.y * scale);
        await sharp({ create: { ...canvas, channels: 4, background: '#00000000' } })
            .composite([{ input, left, top }])
            .png({ compressionLevel: 9 })
            .toFile(output(name + '.png'));
    }
}

prepare().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
