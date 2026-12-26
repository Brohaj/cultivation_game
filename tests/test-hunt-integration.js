const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

function prepare() {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        game.realmIndex=3; game.strength=60; game.stones=2000; game.years=60;
        game.milestones.push('win_combat', 'ten_breakthroughs'); game.joinSect('crimson_flame');
        Math.random=()=>.5;
        game.artifacts=Array.from({length:ARTIFACT_MAX_INVENTORY-1},()=>game.generateArtifact('common'));
        const merchant=MANHUA_ENCOUNTERS.find(e=>e.id==='artifact_merchant');
        const find=EVENTS.find(e=>e.id==='find_armor');
        function reload(){const d=JSON.parse(JSON.stringify(getSaveableState()));_validateImportedSave(d);applyLoadedState(d);}
    `);
    return ctx;
}

test('Вступление в Орден сохраняет срок обычного похода и приближает первое углубление', () => {
    const ctx = prepare();
    const compare = () => ctx.run(`JSON.stringify([
        game.getExpeditionDuration(LOCATIONS.find(l => l.id === 'beast_cave')),
        game.getLocationAscensionRequirement('beast_cave', 1)
    ])`);
    assert.deepEqual(JSON.parse(compare()), [12, 9]);
    ctx.run('game.leaveSect();game.joinSect("moon_lake")');
    assert.deepEqual(JSON.parse(compare()), [12, 10]);
});

test('В последней ячейке ждут трофей. Торговец, первая находка и меч Лю не отнимают её', () => {
    const ctx = prepare();
    assert.equal(ctx.run('merchant.condition(game) && find.condition(game)'), true);
    assert.equal(ctx.run('game.startExpedition("beast_cave","hunt")'), true);
    assert.equal(ctx.run('merchant.condition(game) || find.condition(game)'), false);
    assert.equal(ctx.run('merchant.effect(game); game.stones'), 1985);
    ctx.run('game.defeatLiu(true); game.tickAdventures(); reload()');
    assert.equal(ctx.run('game.flags.liu_sword_pending'), 'purified');
    assert.equal(ctx.run('game.hasArtifactSpace()'), false);
    ctx.run('game.years+=game.getExpeditionTimeLeft();game.tickExpedition();game.tickAdventures()');
    assert.equal(ctx.run('game.artifacts.length'), 40);
    assert.equal(ctx.run('game.flags.liu_sword_pending'), 'purified');
    ctx.run('game.disassembleArtifact(game.artifacts[0].id); game.tickAdventures();game.tickAdventures()');
    assert.equal(ctx.run('game.artifacts.length'), 40);
    assert.equal(ctx.run('game.artifacts.filter(a=>a.uniqueReward==="liu_sword" && a.name==="Очищенный Меч Лю").length'), 1);
    assert.equal(ctx.run('game.flags.liu_sword_pending'), undefined);
});

test('После смены секты и загрузки Озеро начисляет Дао только за разбор добычи Ордена', () => {
    const ctx = prepare();
    assert.equal(ctx.run('game.startExpedition("beast_cave","hunt") && game.leaveSect() && game.joinSect("moon_lake")'), true);
    ctx.run('reload(); game.years+=game.getExpeditionTimeLeft();game.tickExpedition()');
    assert.equal(ctx.run('game.artifacts.length'), 40);
    assert.equal(ctx.run('game.daoProgress'), 0);
    const expected = ctx.run('const trophy=game.artifacts.at(-1);DISASSEMBLE_DAO[trophy.tier]');
    assert.equal(ctx.run('game.disassembleArtifact(trophy.id)'), true);
    assert.equal(ctx.run('game.daoProgress'), expected);
});

test('Старое сохранение обычного похода не получает гарантию охоты. Дублированные ID вещей отклоняются', () => {
    const ctx = prepare();
    ctx.run(`
        game.startExpedition('beast_cave');
        const data=JSON.parse(JSON.stringify(getSaveableState()));
        delete data.expedition.mode; delete data.expedition.travelDuration;
        delete data._lastExpeditionId; delete data._lastExpeditionMode;
        _validateImportedSave(data); applyLoadedState(data);
    `);
    assert.equal(ctx.run('game.expedition.mode'), 'regular');
    assert.equal(ctx.run('game.getAdjustedExpeditionDuration()'), 12);
    assert.equal(ctx.run('game.hasArtifactSpace()'), true);
    assert.throws(() => ctx.run('data.artifacts[0].id=data.artifacts[1].id;_validateImportedSave(data)'), /artifacts.id/);
});
