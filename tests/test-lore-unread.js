const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

function player(saved) {
    const ctx = createContext(saved);
    ctx.run('Math.random = () => .5');
    if (saved) ctx.run('applyLoadedState(loadGame())');
    else ctx.run('Object.assign(game, { years: 100, birthYear: 0, realmIndex: 7, strength: 500, spirit: 500, stones: 20000, daoEssence: 3000, artifactDust: 3000 })');
    return { ctx, g: ctx.run('game') };
}

test('Отметки Летописи различают предмет и его дополнения, в том числе в одном году', () => {
    const { ctx, g } = player();
    const map = 'lore-cave-map', clue = 'lore-cave-offering';
    const adventure = { id: 'ascend_beast_cave', flags: { offered: true } };
    for (let i = 0; i < 7; i++) g.recordExpeditionLore('beast_cave', 0, 'regular');
    assert.ok(Object.keys(g.prestige.lore.cave.seen).length);
    g.recordExpeditionLore('spirit_forest', 0, 'regular');
    g.recordAdventureLore(adventure);
    g.recordAdventureLore(adventure);
    assert.deepEqual([...g.prestige.loreUnread], [
        'lore-cave-tally', 'lore-cave-whistle', map, 'lore-forest-leaf', clue
    ]);
    assert.equal(g.markLoreRead('lore-observation'), false);
    assert.equal(g.markLoreRead(clue), true);
    assert.equal(g.markLoreRead(clue), false);
    assert.equal(g.isLoreUnread(map), true);
    g.recordAdventureLore(adventure);
    assert.equal(g.isLoreUnread(clue), false);
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    const restored = player(ctx.saved()).g;
    assert.deepEqual([...restored.prestige.loreUnread], [...g.prestige.loreUnread]);
    assert.ok(restored.rebirth('peasant'));
    assert.deepEqual([...restored.prestige.loreUnread], [...g.prestige.loreUnread]);
    restored.reset(false);
    assert.deepEqual([...restored.prestige.loreUnread], []);
});

test('Старое сохранение не объявляет уже известные находки новыми', () => {
    const { ctx, g } = player();
    g.recordExpeditionLore('spirit_forest', 0, 'regular');
    ctx.run('saveGame()');
    const save = ctx.saved();
    delete save.prestige.loreUnread;
    for (const id of ['ruins', 'abyss', 'palace']) delete save.prestige.lore[id];
    const old = player(save).g;
    assert.ok(old.prestige.lore.forest.found.leaf);
    assert.deepEqual([...old.prestige.loreUnread], []);
    old.recordExpeditionLore('beast_cave', 0, 'regular');
    assert.deepEqual([...old.prestige.loreUnread], ['lore-cave-tally']);
});

test('Нельзя импортировать дубликаты отметок, наблюдения или ещё не полученные записи', () => {
    const { ctx, g } = player();
    g.recordExpeditionLore('spirit_forest', 0, 'regular');
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    for (const unread of [
        ['lore-forest-leaf', 'lore-forest-leaf'], ['lore-forest-hat'], ['lore-forest-hat_fit'],
        ['lore-cave-map'], ['lore-observation'], ['lore-forest-constructor'], 'lore-forest-leaf'
    ]) {
        const save = ctx.saved();
        save.prestige.loreUnread = unread;
        assert.throws(() => ctx.run(`_validateImportedSave(${JSON.stringify(save)})`), /loreUnread/);
    }
});

test('Порог побед, текущая глубина и все предшествующие предметы обязательны одновременно', () => {
    const ctx = createContext();
    const choose = ctx.run('nextCatalogEntry');
    const book = { findings: { last: { visits: 6, minDepth: 1, after: ['a', 'b'] } } };
    const state = { visits: 5, found: { a: {}, b: {} } };
    assert.equal(choose(book, state, 2), undefined);
    state.visits++;
    assert.equal(choose(book, state, 0), undefined);
    delete state.found.a;
    assert.equal(choose(book, state, 1), undefined);
    state.found.a = {};
    assert.equal(choose(book, state, 1), 'last');
    state.found.last = {};
    assert.equal(choose(book, state, 2), undefined);
});

for (const [region, location] of Object.entries({
    ruins: 'forgotten_ruins', abyss: 'demon_abyss', palace: 'immortal_palace'
})) {
    test(`Летопись · ${region} · только победы, одна находка за поход и точные условия дополнений`, () => {
        const { ctx, g } = player();
        const book = ctx.run('LORE_BOOKS')[region];
        const state = g.prestige.lore[region];
        assert.equal(book.locationId, location);
        assert.equal(Object.keys(book.findings).length, 7);
        assert.ok(g.startExpedition(location));
        g._failExpedition();
        assert.equal(state.visits, 0);
        assert.ok(g.startExpedition(location));
        g.years += g.getAdjustedExpeditionDuration();
        g.tickExpedition();
        assert.equal(state.visits, 1);
        const clues = Object.entries(book.additions);
        assert.ok(clues.length);
        const fresh = player().g;
        for (const [, clue] of clues) {
            fresh.recordAdventureLore({ id: clue.adventure, flags: { [clue.flag]: true } });
        }
        assert.deepEqual(Object.keys(fresh.prestige.lore[region].additions), []);

        const depth = ctx.run('LOCATION_ASCENDED_2')[location] ? 2 : 1;
        ctx.run('Math.random = () => { throw Error("Лишний бросок") }');
        for (let i = 1; i < 60; i++) {
            const before = g.prestige.loreUnread.length;
            g.years++;
            g.recordExpeditionLore(location, depth, 'regular');
            assert.ok(g.prestige.loreUnread.length <= before + 1);
        }
        assert.equal(state.visits, 60);
        assert.equal(g.prestige.loreUnread.length, 7);
        assert.ok(Object.keys(state.seen).length);
        const found = Object.keys(state.found);
        for (const [key, finding] of Object.entries(book.findings)) {
            assert.ok(Number.isInteger(finding.visits) && finding.visits > 0, key);
            assert.ok(Number.isInteger(finding.minDepth), key);
            for (const prior of finding.after || []) assert.ok(found.slice(0, found.indexOf(key)).includes(prior), key);
            assert.ok(g.isLoreUnread(`lore-${region}-${key}`));
        }
        for (const [, clue] of clues) g.recordAdventureLore({ id: clue.adventure, flags: {} });
        assert.deepEqual(Object.keys(state.additions), []);
        ctx.run('saveGame(); _validateImportedSave(loadGame())');
    });

    test(`Летопись · ${region} · каждое дополнение достижимо через своё испытание`, () => {
        const book = player().ctx.run('LORE_BOOKS')[region];
        for (const [key, clue] of Object.entries(book.additions)) {
            const { ctx, g } = player();
            const state = g.prestige.lore[region];
            const count = clue.adventure.startsWith('ascend2_') ? 20 : 10;
            for (let i = 0; i < count; i++) {
                if (i === 10) g.ascendedLocations[location] = 1;
                assert.ok(g.startExpedition(location));
                g.years += g.getAdjustedExpeditionDuration();
                g.tickExpedition();
            }
            assert.ok(state.found[clue.target], key);
            assert.ok(g.acceptAdventure(clue.adventure), key);
            const trial = ctx.run('ADVENTURES').find(a => a.id === clue.adventure);
            for (const step of trial.steps) {
                assert.deepEqual(Object.keys(state.additions), []);
                const index = step.choices.findIndex(c => c.success?.flag === clue.flag || c.fail?.flag === clue.flag);
                if (index >= 0 && step.choices[index].fail?.flag === clue.flag) {
                    g.spirit = g.strength = 1;
                    g.getCombatPower = () => 1;
                }
                assert.ok(g.chooseAdventureOption(0, Math.max(0, index)), key);
                const active = g.activeAdventures[0];
                if (active && !active.awaitingChoice) {
                    g.years += active.stepDuration;
                    g.tickAdventures();
                }
            }
            assert.deepEqual(Object.keys(state.additions), [key]);
            assert.ok(g.isLoreUnread(`lore-${region}-${key}`));
            ctx.run('saveGame(); _validateImportedSave(loadGame())');
        }
    });
}

test('Руины · запись о выборе в Архиве появляется только через 35 лет, в том числе после загрузки', () => {
    const { ctx, g } = player();
    const ruins = 'forgotten_ruins';
    const id = 'ascend_' + ruins;
    for (let i = 0; i < 10; i++) g.recordExpeditionLore(ruins, 0, 'regular');
    g.expeditionCompletions[ruins] = 10;
    g.syncEarnedDepths();
    assert.ok(g.acceptAdventure(id));
    assert.ok(g.chooseAdventureOption(0, 0));
    if (!g.activeAdventures[0].awaitingChoice) {
        g.years += g.activeAdventures[0].stepDuration;
        g.tickAdventures();
    }
    assert.ok(g.chooseAdventureOption(0, 1));
    g.years += 34;
    g.tickAdventures();
    assert.deepEqual(Object.keys(g.prestige.lore.ruins.additions), []);
    ctx.run('saveGame(); _validateImportedSave(loadGame())');
    const restored = player(ctx.saved()).g;
    restored.years++;
    restored.tickAdventures();
    assert.deepEqual(Object.keys(restored.prestige.lore.ruins.additions), ['pottery']);
    assert.ok(restored.isLoreUnread('lore-ruins-pottery'));
});
