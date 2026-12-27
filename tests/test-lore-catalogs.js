// Проверяем те же каталоги Летописи, которые подключены на игровой странице.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createContext} = require('./test-support');

const ctx = createContext();
const books = ctx.run("LORE_BOOKS");
const { forest, cave } = books;
const references = ctx.run(`({
    sect: SECTS, technique: [...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)],
    formation: CULT_FORMATIONS, era: ERAS
})`);

for (const [region, book] of Object.entries(books)) {
    test(`Летопись · ${book.title} · источники, предметы и однократные записи`, () => {
        const location = ctx.run('LOCATIONS').find(row => row.id === book.locationId);
        assert.equal(location.name, book.title);
        const depth = ctx.run('LOCATION_ASCENDED_2')[location.id] ? 2 : 1;
        assert.equal(Object.keys(book.findings).length, 7);
        const ids = new Set();
        const rows = [...Object.entries(book.findings), ...Object.entries(book.additions),
            ...book.observations.map(row => [row.id, row])];
        for (const [id, row] of rows) {
            assert.ok(id && !ids.has(id), id);
            ids.add(id);
            assert.ok(row.text || (row.entry && row.log), id);
            for (const [key, list] of Object.entries(references)) {
                if (row[key]) assert.ok(list.some(item => item.id === row[key]), `${id}: ${row[key]}`);
            }
            if (row.has) assert.ok(book.findings[row.has], id);
            if (row.target) assert.ok(book.findings[row.target], id);
            if (row.forestNote) assert.ok(forest.observations.some(note => note.id === row.forestNote), id);
            if (row.minDepth != null) assert.ok(Number.isInteger(row.minDepth) && row.minDepth >= 0 && row.minDepth <= depth, id);
            if (row.log) {
                const key = ctx.run('loreLogKey')(`lore-${region}-${id}`);
                assert.equal(key?.region, region, id);
                assert.equal(key.key, id);
            }
            if (Object.hasOwn(book.findings, id)) {
                assert.equal(book.art, `assets/art/lore-findings/${region}/`);
                assert.match(row.icon, /^[a-z_]+\.png$/);
                const png = fs.readFileSync(path.join(__dirname, '..', book.art, row.icon));
                assert.equal(png.toString('ascii', 1, 4), 'PNG', id);
                assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [256, 256, 6], id);
            }
        }
    });
}

test('Пещера · зависимости семи предметов не образуют замкнутого круга', () => {
    const known = new Set();
    for (const [depth, count] of [[0, 3], [1, 6], [2, 7]]) {
        let before;
        do {
            before = known.size;
            for (const [key, finding] of Object.entries(cave.findings)) {
                if (finding.minDepth <= depth && (finding.after || []).every(id => known.has(id))) known.add(key);
            }
        } while (before < known.size);
        assert.equal(known.size, count);
    }
    assert.equal(known.size, Object.keys(cave.findings).length);
});

test('Пещера · дополнения различают охоту Ордена и конкретные исходы испытаний', () => {
    const adventures = ctx.run('ADVENTURES');
    assert.equal(cave.additions.pursuit.mode, 'hunt');
    assert.equal(cave.additions.pursuit.adventure, undefined);
    for (const [key, item] of Object.entries(cave.additions)) {
        if (item.mode) continue;
        const adv = adventures.find(adv => adv.id === item.adventure);
        const flags = adv.steps.flatMap(step => step.choices.flatMap(c => [c.success?.flag, c.fail?.flag]));
        assert.ok(item.flag && flags.includes(item.flag), key);
    }
});
