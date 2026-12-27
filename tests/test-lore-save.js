// Летопись переживает смену тела и перенос профиля отдельно от ленты событий.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');
const makePlayer = require('./test-synthetic-player');

function open(data) {
    const ctx = createContext(data);
    ctx.run('const data = loadGame(); _validateImportedSave(data); applyLoadedState(data); saveGame()');
    return ctx;
}

test('Старый профиль помнит только полученное Семя Жизни, победы не создают находок', () => {
    const data = {...makePlayer(), expeditionCompletions:{spirit_forest:30,beast_cave:18},
        flags:{dao_tree_seed:true}, completedAdventures:['ascend_spirit_forest']};
    const empty = open(data);
    assert.ok(empty.run('JSON.stringify(game.prestige.lore) === JSON.stringify(emptyLore())'));
    data.flags.ancient_tree_seed = true;
    const ctx = open(data);
    const first = ctx.saved().prestige.lore;
    assert.deepEqual(first.forest.additions, {seed_held:{year:120, life:1}});
    assert.deepEqual(first.forest.found, {});
    assert.equal(first.forest.visits, 0);
    ctx.run('game.years += 50; saveGame()');
    const again = open(ctx.saved());
    assert.deepEqual(again.saved().prestige.lore, first);
    assert.ok(again.run('game.canPlantSpringSeed()'));
    assert.ok(again.run('game.rebirth("peasant")'));
    assert.equal(again.run('game.canPlantSpringSeed()'), false);
    assert.deepEqual(again.saved().prestige.lore, first);
});

test('Миграция Весны сохраняет даты без выдуманной встречи с А-Лань и без второго дерева', () => {
    const seed = {year:25,life:1};
    const home = {year:115,life:2};
    const spring = {marks:{seed}, interval:{end:30,birth:60}};
    const data = {...makePlayer(), prestige:{totalRebirths:1,spring}};
    const planted = {entrusted:{...seed,knewLan:false}};
    assert.deepEqual(open(data).saved().prestige.lore.forest.additions, planted);
    spring.marks.home = home;
    const ctx = open(data);
    assert.deepEqual(ctx.saved().prestige.lore.forest.additions, {...planted, home});
    ctx.run('game.recordExpeditionLore("spirit_forest",0,"regular"); saveGame()');
    assert.deepEqual(ctx.saved().prestige.lore.forest.additions, {...planted, home});
    delete spring.interval;
    assert.throws(() => open(data), /spring.interval/);
    const incomplete = createContext(data);
    assert.equal(incomplete.run('applyLoadedState(loadGame()); game.prestige.lore.forest.additions.home'), undefined);
});

test('Письмо, первая встреча с ивой, обе книги и наблюдения переживают экспорт и импорт', () => {
    const ctx = createContext();
    ctx.run(`
        game.selectSpiritualRoot('common');
        for (let i=0; i<10; ++i) {
            game.years+=10;
            game.recordExpeditionLore("spirit_forest",0,"regular");
            game.recordExpeditionLore("beast_cave",1,"regular");
        }
        game.recordAdventureLore({id:"ascend_beast_cave",flags:{offered:true}});
        game.flags.ancient_tree_seed = true;
        game.recordLoreEntry("forest","seed_held");
        game.plantSpringSeed();
        game.rebirth("peasant");
        game.years+=10;
        game.recordExpeditionLore("spirit_forest",0,"regular");
        game.rebirth("peasant");
        // Подтверждение дара после предательства может быть позднее первого визита.
        game.prestige.spring.marks.home = {life:3,year:game.years};
        prompt = (label,text) => {globalThis.copy = text;}; exportSave();
    `);
    const payload = ctx.run("copy");
    const lore = JSON.parse(payload).prestige.lore;
    assert.equal(lore.forest.additions.entrusted.knewLan, true);
    assert.equal(lore.forest.additions.home.life, 2);
    assert.ok(lore.cave.additions.offering);
    assert.ok(Object.keys(lore.forest.seen).length && Object.keys(lore.cave.seen).length);
    assert.doesNotMatch(JSON.stringify(lore), /\.png|Семя Жизни|Летопись/);
    const next = createContext();
    assert.equal(next.run(`importSave(${JSON.stringify(payload)})`), true);
    assert.deepEqual(next.saved().prestige.lore, lore);
    assert.deepEqual(open(next.saved()).saved().prestige.lore, lore);
    assert.ok(next.run('game.reset(false); JSON.stringify(game.prestige.lore) === JSON.stringify(emptyLore())'));
});

test('После загрузки в ленте сохраняются ключи карточки, дополнения и фоновой записи', () => {
    const data = makePlayer();
    data.logEntries = ['lore-forest-leaf', 'lore-forest-seed_held', 'lore-observation'].map(type => ({
        type, text:'Запись', worldYear:'120', charAge:'60'
    }));
    data.flags = {ancient_tree_seed:true};
    const ctx = createContext(data);
    ctx.run(`
        const log = document.getElementById("event-log");
        log.appendChild = entry => log.children.push(entry);
        const data = loadGame();
        data.prestige = {lore:emptyLore()};
        data.prestige.lore.forest.found.leaf = {year:120, life:1};
        _validateImportedSave(data);
        applyLoadedState(data);
        saveGame();
    `);
    assert.deepEqual(ctx.saved().logEntries, data.logEntries);
});

test('Импорт отклоняет посторонние данные Летописи, неправильные даты и подмену перехода из ленты', () => {
    const ctx = createContext();
    ctx.run('game.selectSpiritualRoot("common"); game.recordExpeditionLore("spirit_forest",0,"regular"); saveGame()');
    const original = ctx.saved();
    for (const change of [
        lore => lore.secret = {},
        lore => lore.cave.visits = -1,
        lore => lore.cave.free = Number.MAX_SAFE_INTEGER + 1,
        lore => lore.cave.seen.unknown = {year:1,life:1},
        lore => lore.forest.found.leaf.life = 2,
        lore => lore.forest.found.leaf.year = original.years + 1,
        lore => lore.forest.found.leaf.year = 0.1,
        lore => lore.forest.found.leaf.entry = '<em>текст</em>',
        lore => lore.forest.found.leaf.icon = 'foo.png',
        lore => lore.forest.additions.home = {year:1,life:1},
        lore => lore.forest.additions.entrusted = {year:1,life:1,knewLan:true},
        lore => lore.cave.additions.pursuit = {year:1,life:1},
        (_, data) => data.logEntries = [{text:'x',type:'lore-forest-constructor'}],
        (_, data) => data.logEntries = [{text:'x',type:'lore-cave-hat'}],
        (_, data) => data.logEntries = [{text:'x',type:'lore-forest-leaf other'}]
    ]) {
        const data = ctx.saved();
        change(data.prestige.lore, data);
        assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(data))})`), false, String(change));
    }
    assert.deepEqual(ctx.saved(), original);
});
