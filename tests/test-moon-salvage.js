// Разбор в Лунном Озере и ограничение места под трофей.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function lake() {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.realmIndex=3;
        game.sect={id:'moon_lake',rank:0,contribution:0}; game.prestige.lastBody='alchemist_heir';
        game.daoEssence=game.artifactDust=game.daoLevel=game.daoProgress=0;
        const messages=[];
        addLog=text=>messages.push(text);
        function put(tier, options={}) {
            const art={...game.generateArtifact(tier,'weapon'),id:'item_'+game.artifacts.length,...options};
            game.artifacts.push(art); return art;
        }
        const totals=()=>[game.artifactDust,game.daoEssence,game.daoLevel,game.daoProgress];
    `);
    return ctx;
}

function read(ctx, expr) {
    return JSON.parse(ctx.run(`JSON.stringify(${expr})`));
}

test('Озеро даёт 3/6/12/18/24/30 опыта за качество, вне зависимости от звёзд тела и усилений', () => {
    const ctx=lake();
    for (const [tier, dao] of Object.entries({common:3,uncommon:6,rare:12,epic:18,legendary:24,divine:30})) {
        ctx.run(`game.prestige.bodyAscensions.alchemist_heir=0; game.daoLevel=game.daoProgress=0;
            game.artifacts=[]; put('${tier}');`);
        const plain=read(ctx, 'game.getDisassemblePreview(game.artifacts[0])');
        assert.equal(plain.dao, dao);
        ctx.run(`Object.assign(game.artifacts[0],{enhance:10,transcend:3,investedDust:345,investedEssence:987});
            game.prestige.bodyAscensions.alchemist_heir=3; game.getDaoSpeedMultiplier=()=>99;`);
        const upgraded=read(ctx, 'game.getDisassemblePreview(game.artifacts[0])');
        assert.equal(upgraded.dao, dao);
        assert.ok(upgraded.dust > plain.dust && upgraded.essence > plain.essence);
        assert.equal(ctx.run('game.disassembleArtifact("item_0")'), true);
        assert.equal(ctx.run('game.disassembleArtifact("item_0")'), false);
        assert.equal(ctx.run('game.daoProgress'), dao);
    }
    ctx.run("game.daoLevel=5; game.prestige.lastBody=null; put('divine');");
    assert.deepEqual(read(ctx,'game.getDisassembleReward(game.artifacts[0])'), {dust:230,essence:172});
});

test('Смена секты и откат ниже Ядра прекращают получение опыта за разбор', () => {
    const ctx=lake();
    ctx.run(`put('rare'); put('rare'); put('rare'); game.realmIndex=2;`);
    assert.equal(ctx.run('game.getDisassemblePreview(game.artifacts[0]).dao'), 0);
    assert.equal(ctx.run('game.disassembleArtifact("item_0")'), true);
    ctx.run('game.realmIndex=3;game.sect.id="crimson_flame"');
    assert.equal(ctx.run('game.disassembleArtifact("item_1")'), true);
    ctx.run('game.sect=null');
    assert.equal(ctx.run('game.disassembleArtifacts("rare")'), true);
    assert.deepEqual(read(ctx,'totals()'), [54,36,0,0]);
});

test('Шесть духовных и четыре мистических трофея открывают первый уровень Пути Алхимии', () => {
    const ctx=lake();
    ctx.run("for(let i=0;i<10;i++) put(i<6?'uncommon':'rare');");
    const before=ctx.run('JSON.stringify(getSaveableState())');
    const preview=read(ctx,'game.getBulkDisassemblePreview("rare")');
    assert.deepEqual(preview, {ids:Array.from({length:10},(_,i)=>'item_'+i),dust:114,essence:72,dao:84});
    assert.equal(ctx.run('JSON.stringify(getSaveableState())'), before);
    assert.equal(ctx.run('messages.length'), 0);
    assert.equal(ctx.run('game.disassembleArtifacts("rare")'), true);
    assert.equal(ctx.run('game.disassembleArtifacts("rare")'), false);
    assert.deepEqual(read(ctx,'totals()'), [114,72,1,4]);
    assert.equal(ctx.run('game.prestige.daoLevels.moon_lake'), 1);
    assert.equal(ctx.run('messages.filter(s=>s.includes("Путь Алхимии · уровень 1")).length'), 1);
    ctx.run('saveGame()');
    const restored=createContext(ctx.saved());
    restored.run('applyLoadedState(loadGame())');
    assert.deepEqual(read(restored,'[game.artifacts.length,game.artifactDust,game.daoEssence,game.daoLevel,game.daoProgress]'),[0,114,72,1,4]);
});

test('Материалы учитывают уровень, полученный в середине разбора, и совпадают с одиночным разбором', () => {
    const ctx=lake();
    ctx.run("game.daoProgress=78; put('common');put('legendary');put('epic');");
    const quote=read(ctx,'game.getBulkDisassemblePreview("legendary")');
    assert.deepEqual(quote,{ids:['item_0','item_1','item_2'],dust:157,essence:108,dao:45});
    ctx.run('for(const art of [...game.artifacts]) game.disassembleArtifact(art.id);');
    assert.deepEqual(read(ctx,'totals()'),[157,108,1,43]);
    const grouped=lake();
    grouped.run("game.daoProgress=78; put('common');put('legendary');put('epic');game.disassembleArtifacts('legendary');");
    assert.deepEqual(read(grouped,'totals()'),read(ctx,'totals()'));
});

test('Граница ступени допускает дробный остаток и ограничивает сумму всех вещей в партии', () => {
    const ctx=lake();
    ctx.run(`game.daoLevel=game.getDaoLevelCap(); game.daoProgress=game.daoNeeded()-2.25;
        put('common'); put('common'); put('divine');`);
    assert.equal(ctx.run('game.getDisassemblePreview(game.artifacts[0]).dao'), 1.25);
    assert.equal(ctx.run('game.getBulkDisassemblePreview("common").dao'), 1.25);
    ctx.run('game.disassembleArtifacts("common");');
    assert.equal(ctx.run('game.getDaoProgressRoom()'), 0);
    assert.equal(ctx.run('game.getDisassemblePreview(game.artifacts[0]).dao'), 0);
    const capped=ctx.run('game.daoProgress');
    assert.equal(ctx.run('game.disassembleArtifact("item_2")'), true);
    assert.equal(ctx.run('game.daoProgress'), capped);
    assert.ok(ctx.run('game.daoEssence>0'));
});

test('Полный инвентарь, несколько уровней и достижение учитываются без второго начисления опыта', () => {
    const ctx=lake();
    const fill=()=>ctx.run("for(let i=0;i<ARTIFACT_MAX_INVENTORY;i++) put('legendary');");
    fill();
    assert.equal(ctx.run('game.getDaoProgressRoom()'),1629);
    const quote=read(ctx,'game.getBulkDisassemblePreview("legendary")');
    assert.equal(quote.dao,960);
    assert.equal(quote.ids.length,40);
    assert.equal(ctx.run('game.milestones.includes("dao_3")'),false);
    ctx.run('game.disassembleArtifacts("legendary")');
    assert.equal(ctx.run('game.milestones.includes("dao_3")'),true);
    assert.deepEqual(read(ctx,'totals()'),[quote.dust,quote.essence,4,520]);
    assert.equal(ctx.run('game.getDaoProgressRoom()'),669);
    // Для достижения предела после подорожания уровней с 4-го нужна вторая партия.
    fill();
    const second=read(ctx,'game.getBulkDisassemblePreview("legendary")');
    assert.equal(second.ids.length,40);
    assert.equal(second.dao,669);
    assert.ok(ctx.run('game.disassembleArtifacts("legendary")'));
    assert.equal(ctx.run('game.milestones.filter(id=>id==="dao_3").length'),1);
    assert.equal(ctx.run('game.getDaoProgressRoom()'),0);
    assert.equal(ctx.run('game.prestige.daoLevels.moon_lake'),5);
    assert.deepEqual(read(ctx,'totals()'),[quote.dust+second.dust,quote.essence+second.essence,5,629]);
});

test('Массовый разбор защищает снаряжение, заточку, слияние, божественные и новые предметы', () => {
    const ctx=lake();
    ctx.run(`game.equippedArtifacts.weapon=put("common"); put("common",{enhance:1});
        put("uncommon",{transcend:1});put("divine");put("rare");
        const selected=new Set(game.getBulkDisassemblePreview("legendary").ids);
        put("rare");`);
    assert.deepEqual(read(ctx,'[...selected]'),['item_4']);
    assert.equal(ctx.run('game.disassembleArtifact("item_0")'),false);
    for (const invalid of ['divine','missing', 'constructor']) {
        assert.equal(ctx.run(`game.disassembleArtifacts('${invalid}')`),false);
    }
    assert.equal(ctx.run('game.disassembleArtifacts("legendary",selected)'),true);
    assert.deepEqual(read(ctx,'game.artifacts.map(a=>a.id)'),['item_0','item_1','item_2','item_3','item_5']);
    assert.deepEqual(read(ctx,'totals()'),[18,12,0,12]);
});

test('Слияние и удаление расходного предмета не дают Дао. Одиночный разбор результата даёт один раз', () => {
    const ctx=lake();
    ctx.run(`put("rare",{enhance:10}); put("rare",{enhance:10}); put("rare");
        game.receiveMoonBatches([{id:"extract",count:1}]);
        game.artifactDust=game.daoEssence=100000;`);
    assert.equal(ctx.run("game.fuseArtifacts('item_0','item_1')"),true);
    ctx.run("game.removeArtifact('item_2')");
    assert.equal(ctx.run('game.daoProgress'),0);
    assert.equal(ctx.run("game.disassembleArtifact('item_0')"),true);
    assert.equal(ctx.run('game.daoProgress'),12);
});

test('Завершённая жизнь не разбирает предметы и не получает Дао', () => {
    for (const state of ['game.gameOver=true','game.pendingRebirth={karmaEarned:5}']) {
        const ctx=lake();
        ctx.run(`put('rare');${state};`);
        assert.equal(ctx.run("game.disassembleArtifact('item_0')"),false);
        assert.equal(ctx.run("game.disassembleArtifacts('rare')"),false);
        assert.equal(ctx.run('game.artifacts.length'),1);
        assert.deepEqual(read(ctx,'totals()'),[0,0,0,0]);
    }
});

test('Импорт отклоняет повторяющийся идентификатор предмета до разбора', () => {
    const ctx=lake();
    ctx.run("put('common');put('legendary',{id:'item_0',enhance:10});");
    assert.throws(()=>ctx.run('_validateImportedSave(getSaveableState())'),/artifacts/);
});

test('Последнее место во время охоты принимает только трофей, после завершения снова доступно', () => {
    const ctx=lake();
    ctx.run(`for(let i=1;i<ARTIFACT_MAX_INVENTORY;i++) put('common');
        game.expedition={mode:'hunt'}; const trophy=game.generateArtifact('rare');`);
    assert.equal(ctx.run('game.hasArtifactSpace()'),false);
    assert.equal(ctx.run('game.addArtifact(trophy)'),false);
    assert.match(ctx.run('messages.at(-1)'),/трофе/);
    assert.equal(ctx.run('game.hasArtifactSpace(true)'),true);
    assert.equal(ctx.run('game.addArtifact(trophy,true)'),true);
    assert.equal(ctx.run('game.hasArtifactSpace(true)'),false);
    ctx.run('game.removeArtifact(trophy.id); game.expedition=null;');
    assert.equal(ctx.run('game.addArtifact(trophy)'),true);
});
