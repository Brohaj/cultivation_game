// Охота — другой маршрут в Пещере. Глубина, поручения и счётчик походов остаются общими.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function hero(extra = '') {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.realmIndex=3;
        game.stones=10000; game.spirit=10; game.strength=1000; game.years=100;
        Math.random=()=>.75; game.milestones.push('win_combat'); game.joinSect('crimson_flame');
        const cave=LOCATIONS.find(loc=>loc.id==='beast_cave');
        function pack(n){ game.artifacts=Array.from({length:n},()=>game.generateArtifact('common','armor')); }
        ${extra}
    `);
    return ctx;
}

function result(ctx, expr) {
    return JSON.parse(ctx.run('JSON.stringify(' + expr + ')'));
}

function depart(ctx, mode = 'hunt') {
    assert.equal(ctx.run(`game.startExpedition("beast_cave","${mode}")`), true);
}

function finish(ctx) {
    ctx.run('game.years+=game.getExpeditionTimeLeft();game.tickExpedition()');
}

test('Охота доступна только в Пещере и только члену Ордена. Ошибочный режим ничего не списывает', () => {
    const ctx = hero();
    for (const [id, mode] of [['beast_cave','wrong'], ['spirit_forest','hunt'], ['heavenly_auction','hunt']]) {
        assert.equal(ctx.run(`game.startExpedition('${id}','${mode}')`), false);
    }
    assert.equal(ctx.run('game.leaveSect()'), true);
    assert.equal(ctx.run('game.canStartExpedition("beast_cave","hunt")'), false);
    ctx.run("game.joinSect('jade_purity')");
    assert.equal(ctx.run('game.startExpedition("beast_cave","hunt")'), false);
    assert.equal(ctx.run('game.stones'), 10000);
    assert.equal(ctx.run('game.startExpedition("beast_cave")'), true);
    assert.equal(ctx.run('game.expedition.mode'), 'regular');
    assert.equal(ctx.run('game.getAdjustedExpeditionDuration()'), 12);
});

test('За 16 лет охота даёт столько же ци, Дао и материалов, как поход за 12, и гарантирует один трофей', () => {
    const after = [];
    for (const mode of ['regular','hunt']) {
        const ctx = hero('game.getTotalLuck=()=>0;');
        const expected = result(ctx,'game.getExpeditionCultivationReward(cave)');
        assert.equal(ctx.run('game.getExpeditionArtifactReward(cave).firstChance'), .30);
        depart(ctx,mode);
        assert.equal(ctx.run('game.stones'), 9985);
        assert.equal(ctx.run('game.startExpedition("beast_cave","hunt")'), false);
        assert.equal(ctx.run('game.getAdjustedExpeditionDuration()'), mode === 'hunt' ? 16 : 12);
        assert.deepEqual(result(ctx,'game.expedition.cultivationReward'),expected);
        finish(ctx);
        assert.equal(ctx.run('game.artifacts.length'),mode === 'hunt' ? 1 : 0);
        assert.deepEqual(result(ctx,'[game.flags.combatExpeditionsCompleted,game.expeditionCompletions.beast_cave,game.prestige.expeditionsCompleted]'),[1,1,1]);
        after.push(result(ctx,'[game.qi,game.daoLevel,game.daoProgress,game.stones,game.pills,game.artifactDust,game.daoEssence]'));
    }
    assert.deepEqual(after[0],after[1]);
    assert.ok(after[0][0] > 0 && after[0][1] > 0);
});

test('Ускорения снижают срок обеих дорог, но охота всегда дольше минимум на год', () => {
    const ctx = hero("game.prestige.lastBody='wandering_warrior';");
    for (const [stars, regular, hunt] of [[0,11,15],[1,10,14],[2,10,13],[3,10,12]]) {
        ctx.run('game.prestige.bodyAscensions.wandering_warrior='+stars);
        assert.deepEqual(result(ctx, '[game.getExpeditionDuration(cave),game.getExpeditionDuration(cave,"hunt")]'),[regular,hunt]);
    }
    ctx.run("game.formations.realmGate=20; game.selectedFormations=['realmGate'];");
    depart(ctx);
    assert.deepEqual(result(ctx, '[game.expedition.cultivationReward.duration,game.getAdjustedExpeditionDuration()]'),[10,11]);
});

test('Ежегодная проверка риска действует и в последний дополнительный год охоты. Провал снимает резерв', () => {
    const ctx = hero('game.getCombatPower=()=>1;pack(39);');
    assert.ok(ctx.run('game.getExpeditionRisk(cave,16).total > game.getExpeditionRisk(cave,12).total'));
    depart(ctx);
    assert.equal(ctx.run('game.hasArtifactSpace()'),false);
    ctx.run('for(let y=1;y<=15;y++){game.years++;game.tickExpedition()}');
    assert.equal(ctx.run('game.getExpeditionTimeLeft()'),1);
    assert.equal(ctx.run('game.getExpeditionProgress()'),15/16);
    ctx.run('Math.random=()=>0;game.years++;game.tickExpedition()');
    assert.deepEqual(result(ctx,'[game.expedition,game.stones,game.artifacts.length,game.hasArtifactSpace(),game.qi,game.prestige.expeditionsCompleted,game.lastExpeditionReward]'),
        [null,9985,39,true,0,0,null]);
});

test('Удача не удваивает трофей. Вход и границы качества зависят от глубины Пещеры', () => {
    for (const [depth, low, high] of [[0,'common','uncommon'],[1,'uncommon','rare'],[2,'uncommon','rare']]) {
        const ctx = hero(`game.ascendedLocations.beast_cave=${depth};game.getTotalLuck=()=>1e9;`);
        assert.ok(ctx.run('game.getExpeditionArtifactReward(cave).firstChance') > .44);
        for (const [forced,expected] of [['common',low],['divine',high]]) {
            const before = ctx.run('game.stones');
            ctx.run(`game._rollArtifactTier=()=>'${forced}';Math.random=()=>0;`);
            depart(ctx);
            assert.equal(before-ctx.run('game.stones'),15*(depth+1));
            const chance = result(ctx,'game.getExpeditionArtifactReward(cave)');
            assert.deepEqual([chance.firstChance,chance.secondChance,chance.extraArtifact],[1,0,false]);
            finish(ctx);
            assert.deepEqual(result(ctx,'game.artifacts.map(a=>a.tier)'),[expected]);
            ctx.run('game.artifacts=[]');
        }
    }
});

test('Трофей, срок, риск и цена охоты фиксируются при отправлении и сохраняются через паузу', () => {
    const ctx = hero('game.pause()');
    depart(ctx);
    const start = result(ctx,'game.expedition');
    ctx.run("game.formations.realmGate=20;game.selectedFormations=['realmGate'];game.ascendedLocations.beast_cave=2;saveGame()");
    const loaded=createContext(ctx.saved());
    loaded.run("const cave=LOCATIONS.find(l=>l.id==='beast_cave');applyLoadedState(loadGame());game._startVisibilityHandler();game._visHandler();game.tickExpedition()");
    assert.equal(loaded.run('game._paused'),true);
    assert.deepEqual(result(loaded,'game.expedition'),start);
    assert.equal(loaded.run('game.getExpeditionTimeLeft()'),16);
    assert.equal(loaded.run('game._getLocDangerBase(cave)'),20);
    assert.equal(loaded.run('game.getExpeditionArtifactReward(cave).maxTier'),'uncommon');
    loaded.run('game.start();Math.random=()=>.99;game._rollArtifactTier=()=>"divine";');
    finish(loaded);
    assert.deepEqual(result(loaded,'[game.artifacts[0].tier,game.daoScrolls,game.lastExpeditionReward.mode]'),['uncommon',0,'hunt']);
    assert.match(loaded.run('game.lastExpeditionReward.locationName'),/Охота · Пещера/);
    depart(loaded);
    assert.equal(loaded.run('game.getAdjustedExpeditionDuration()'),11);
    assert.equal(loaded.run('game._getLocDangerBase(cave)'),120);
});

test('Полный рюкзак блокирует охоту до оплаты. Свободное место принадлежит трофею до возвращения', () => {
    const ctx = hero('pack(40)');
    assert.equal(ctx.run('game.startExpedition("beast_cave","hunt")'),false);
    assert.equal(ctx.run('game.stones'),10000);
    assert.equal(ctx.run('game.canStartExpedition("beast_cave")'),true);
    ctx.run('game.removeArtifact(game.artifacts[0].id)');
    depart(ctx);
    assert.equal(ctx.run('game.addArtifact(game.generateArtifact("divine"))'),false);
    finish(ctx);
    assert.equal(ctx.run('game.artifacts.length'),40);
    assert.equal(ctx.run('game.artifacts.at(-1).tier'),'uncommon');
    assert.equal(ctx.run('game.startExpedition("beast_cave","hunt")'),false);
});

test('Дитя Небес получает свой дополнительный предмет в пределах тира и места', () => {
    for (const free of [1,2]) {
        const ctx = hero(`game.prestige.lastBody='heavens_child';game.prestige.bodyAscensions.heavens_child=3;
            game.ascendedLocations.beast_cave=1;pack(40-${free});game._rollArtifactTier=()=>'common';`);
        depart(ctx);
        finish(ctx);
        assert.equal(ctx.run('game.artifacts.length'),40);
        assert.deepEqual(result(ctx,`game.artifacts.slice(-${free}).map(art=>art.tier)`),Array(free).fill('rare'));
        const report = result(ctx,'game.lastExpeditionReward.rewards').join(' ');
        assert.match(report,free===2 ? /доп. артефакт/ : /нет места для дополнительного/);
    }
});

test('Воин и отладочный автоповтор сохраняют режим охоты, пока хватает мест для трофеев', () => {
    const ctx = hero("game.prestige.lastBody='wandering_warrior';game.prestige.bodyAscensions.wandering_warrior=3;pack(38);");
    depart(ctx);
    finish(ctx);
    assert.equal(ctx.run('game.expedition.mode'),'hunt');
    assert.equal(ctx.run('game.getExpeditionTimeLeft()'),12);
    assert.equal(ctx.run('game.artifacts.length'),39);
    finish(ctx);
    assert.equal(ctx.run('game.expedition'),null);
    assert.equal(ctx.run('game.artifacts.length'),40);
    assert.equal(ctx.run('game.prestige.expeditionsCompleted'),2);
    const debug = hero('game._debugAuto={expeditions:true};pack(38)');
    depart(debug);
    debug.run('for(let y=0;y<16;y++) game.passYear()');
    assert.deepEqual(result(debug,'[game.expedition.mode,game.getExpeditionTimeLeft(),game.artifacts.length]'),['hunt',16,39]);
    debug.run('for(let y=0;y<16;y++) game.passYear()');
    assert.deepEqual(result(debug,'[game.expedition,game.artifacts.length]'),[null,40]);
});

test('После ухода из Ордена сохраняется трофей оплаченной охоты. Дао новой школе и автоповтор не выдаются', () => {
    const ctx = hero("game.prestige.lastBody='wandering_warrior';game.prestige.bodyAscensions.wandering_warrior=3;");
    depart(ctx);
    assert.equal(ctx.run("game.leaveSect() && game.joinSect('jade_purity')"),true);
    ctx.run('saveGame()');
    const loaded=createContext(ctx.saved());
    loaded.run('const data=loadGame();_validateImportedSave(data);applyLoadedState(data);Math.random=()=>.99;');
    finish(loaded);
    assert.deepEqual(result(loaded,'[game.artifacts.length,game.expedition,game.daoLevel,game.daoProgress]'),[1,null,0,0]);
    assert.equal(loaded.run('game.canStartExpedition("beast_cave","hunt")'),false);
});

test('Невозможный маршрут, незаконный срок и переполненная охота отклоняются при импорте', () => {
    const ctx=hero();
    depart(ctx);
    for(const field of ["d.expedition.mode='fast'","d.expedition.locationId='spirit_forest'",
        "d.expedition.travelDuration=10","d.expedition.travelDuration=17","d.expedition.huntDepth=3",
        "d._lastExpeditionId='heavenly_auction'","d.artifacts=Array.from({length:40},()=>game.generateArtifact('common'))"]) {
        assert.throws(()=>ctx.run(`{ const d=JSON.parse(JSON.stringify(getSaveableState())); ${field}; _validateImportedSave(d) }`), /Некорректное поле/);
    }
    ctx.run('game.reset(true)');
    assert.deepEqual(result(ctx,'[game._lastExpeditionMode,game._lastExpeditionId,game.expedition]'),['regular',null,null]);
});
