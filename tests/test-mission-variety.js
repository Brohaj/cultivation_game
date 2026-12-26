// Поручения следят за поступками после выдачи. Старое условие хранится в самом поручении.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function setup(sectId, realm = 3) {
    const ctx = createContext();
    ctx.run(`
        game.realmIndex=${realm}; game.subLevel=1; game.years=100; game.birthYear=16;
        game.sect={id:'${sectId}',rank:0,contribution:0};
        game.stones=1000; game.spirit=game.strength=100;
        game.totalBreakthroughs=9; game.meditationYears=20;
        Math.random=()=>.5;
        function assign(id) {
            const exclude=game._getAvailableMissionTemplates().filter(t=>t!==id);
            game.sectMissions=[game._generateOneMission(exclude),{cooldown:99},{cooldown:99}];
        }
    `);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    const next = createContext(ctx.saved());
    next.run('applyLoadedState(loadGame()); Math.random=()=>.5;');
    return next;
}

function finish(ctx, location) {
    assert.equal(ctx.run(`game.startExpedition('${location}')`), true);
    ctx.run('game.years+=game.getAdjustedExpeditionDuration(); game.tickExpedition()');
    assert.equal(ctx.run('game.expedition'), null);
}

test('У Нефрита одновременно есть медитация, прорыв и проверка духа', () => {
    const ctx = setup('jade_purity', 1);
    ctx.run('game.generateSectMissions();');
    assert.deepEqual(Array.from(ctx.run('game.sectMissions.map(m=>Object.keys(m.check)[0]).sort()')),
        ['breakthroughs','meditationYears','spirit']);
    ctx.run("assign('purify_qi'); game.meditationYears+=30;");
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    assert.match(ctx.run('_v2SectRequirements(game.sectMissions[0])'), /после получения поручения.*Прорывы 0 \/ 1/);
    const loaded = reload(ctx);
    assert.equal(loaded.run('game.canCompleteSectMission(0)'), false);
    assert.equal(loaded.run('game.qi=game.qiNeeded(); game.breakthrough().result'), 'success');
    assert.equal(loaded.run('game.completeSectMission(0)'), true);
    assert.equal(loaded.run('game.completeSectMission(0)'), false);
    assert.deepEqual(Array.from(loaded.run('[game.sect.contribution,game.stones,game.sectMissions[0].cooldown]')), [7,1002,20]);
});

test('Неудачный прорыв не очищает Исток, следующее поручение требует нового успеха', () => {
    const ctx = setup('jade_purity');
    ctx.run(`assign('purify_qi'); game.qi=game.qiNeeded(); game.daoLevel=2;
        game.getBreakthroughChance=()=>.25; game.getEffectiveDemonChance=()=>0;`);
    assert.equal(ctx.run('game.breakthrough().result'), 'fail');
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    assert.equal(ctx.run('game.qi=game.qiNeeded(); game.getBreakthroughChance=()=>1; game.breakthrough().result'), 'success');
    assert.equal(ctx.run('game.completeSectMission(0)'), true);
    ctx.run("game.years+=20; assign('purify_qi')");
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
});

test('На пределе и перед закрытым Небесным Барьером Нефрит выдаёт выполнимое очищение', () => {
    for (const realm of [9,14]) {
        const ctx = setup('jade_purity', realm);
        ctx.run('game.subLevel=SUB_LEVELS; game.generateSectMissions();');
        assert.equal(ctx.run('game.sectMissions.length'), 3);
        ctx.run("assign('purify_qi');");
        assert.ok(ctx.run('game.sectMissions[0].check.meditationYears > 0'));
        assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
        ctx.run('game.meditationYears+=game.sectMissions[0].check.meditationYears;');
        assert.equal(ctx.run('game.canCompleteSectMission(0)'), true);
    }
});

test('Орден засчитывает только успешное возвращение из опасного царства после выдачи охоты', () => {
    const ctx = setup('crimson_flame');
    finish(ctx,'beast_cave');
    ctx.run("assign('slay_beast');");
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    assert.match(ctx.run('_v2SectRequirements(game.sectMissions[0])'), /Пещеры, Руин.*боевые походы 0 \/ 1/);
    assert.equal(ctx.run("game.startExpedition('beast_cave')"), true);
    ctx.run('game._failExpedition()');
    finish(ctx,'spirit_forest');
    finish(ctx,'heavenly_auction');
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    const loaded = reload(ctx);
    assert.equal(loaded.run('game.canCompleteSectMission(0)'), false);
    assert.equal(loaded.run('game.sectMissions[0].combatExpeditionsAtStart'), 1);
    finish(loaded,'forgotten_ruins');
    const ready = reload(loaded);
    assert.match(ready.run('_v2SectRequirements(game.sectMissions[0])'), /sect-check-ready.*боевые походы 1 \/ 1/);
    const before = ready.run('game.stones');
    assert.equal(ready.run('game.completeSectMission(0)'), true);
    assert.equal(ready.run('game.completeSectMission(0)'), false);
    assert.equal(ready.run('game.stones'), before + 14);
    assert.equal(ready.run('game.sect.contribution'),35);
});

test('Углубление Леса не превращает старый поход в победу, но следующий уже подходит', () => {
    const ctx = setup('crimson_flame');
    ctx.run("assign('slay_beast');");
    finish(ctx,'spirit_forest');
    ctx.run('game.ascendedLocations.spirit_forest=1');
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    finish(ctx,'spirit_forest');
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), true);
});

test('У Культа охота и у Ордена арена сохранили требование мощи', () => {
    for (const [sect, id, power] of [['abyss_cult','slay_beast',74], ['crimson_flame','arena_challenge',72]]) {
        const ctx = setup(sect,5);
        ctx.run(`assign('${id}');`);
        assert.equal(ctx.run('game.sectMissions[0].check.combatPower'),power);
        ctx.run(`game.getCombatPower=()=>${power-1};`);
        assert.equal(ctx.run('game.canCompleteSectMission(0)'),false);
        ctx.run(`game.getCombatPower=()=>${power};`);
        assert.equal(ctx.run('game.canCompleteSectMission(0)'),true);
    }
});

test('Старое поручение после загрузки проверяет прежние условия и выдаёт записанную награду', () => {
    for (const [sect,id,check,label] of [
        ['jade_purity','purify_qi',{meditationYears:5},'Медитация, лет'],
        ['crimson_flame','slay_beast',{combatPower:30},'Боевая мощь'],
    ]) {
        const ctx = setup(sect);
        ctx.run(`game.sectMissions=[{templateId:'${id}',check:${JSON.stringify(check)},
            meditationYearsAtStart:15,reward:{stones:33},cooldown:0}]`);
        const loaded = reload(ctx);
        assert.ok(loaded.run('_v2SectRequirements(game.sectMissions[0])').includes(label));
        assert.equal(loaded.run('game.completeSectMission(0)'), true);
        assert.equal(loaded.run('game.stones'),1033);
    }
});

test('Ученик сдаёт оба новых поручения только после действий наставника', () => {
    for (const [sect,id] of [['jade_purity','purify_qi'],['crimson_flame','slay_beast']]) {
        const ctx = setup(sect);
        ctx.run(`game.sect.contribution=getSectRanks(game.sect.id)[1].contribution; game.sect.rank=1;
            assign('${id}'); renderSects=renderDisciples=()=>{}; Math.random=()=>0;`);
        assert.equal(ctx.run('game.hireDisciple(game.getDiscipleCandidates()[0].id)'),true);
        ctx.run('game.years++; game.tickDisciples();');
        assert.equal(ctx.run('game.canAutoCompleteDiscipleMission(0)'),false);
        if (sect==='crimson_flame') finish(ctx,'beast_cave');
        else ctx.run('game.daoLevel=1; game.qi=game.qiNeeded(); game.breakthrough()');
        assert.equal(ctx.run('game.canAutoCompleteDiscipleMission(0)'),true);
        ctx.run('game.years++; game.tickDisciples();');
        assert.equal(ctx.run('game.flags.sectMissionsCompleted'),1);
        assert.equal(ctx.run('game.sectMissions[0].cooldown'),20);
        assert.equal(ctx.run('game.completeSectMission(0)'),false);
    }
});
