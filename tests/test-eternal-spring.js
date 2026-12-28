// Поступки фиксирует только завершённая развязка. Испытания проходят через
// настоящий выбор, цену входа, срок, награды и перерождение.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function player() {
    const ctx = createContext();
    ctx.run(`Object.assign(game,{years:200,birthYear:100,realmIndex:7,subLevel:1,
        strength:100,spirit:100,stones:20000,artifactDust:3000,daoEssence:3000});
        game.expeditionCompletions={spirit_forest:20,beast_cave:20,forgotten_ruins:20,demon_abyss:10};
        game.syncEarnedDepths(); Math.random=()=>.5;`);
    return ctx;
}

function reload(ctx) {
    ctx.run("saveGame(); _validateImportedSave(loadGame())");
    const next = createContext(ctx.saved());
    next.run("applyLoadedState(loadGame()); Math.random=()=>.5;");
    return next;
}

function trial(ctx, id, first, last, pending = false) {
    const g = ctx.run("game");
    assert.ok(g.acceptAdventure(id), id);
    for (const index of [first, last]) {
        assert.ok(g.chooseAdventureOption(0, index), id);
        const adventure = g.activeAdventures[0];
        if (adventure && !adventure.awaitingChoice) {
            if (pending && adventure.currentStep === 1) return;
            g.years += adventure.stepDuration;
            g.tickAdventures();
        }
    }
    assert.ok(g.completedAdventures.includes(id), id);
}

function returnToForest(ctx) {
    const g = ctx.run("game");
    g.stones += 500;
    assert.ok(g.startExpedition("spirit_forest"));
    g.years += g.getAdjustedExpeditionDuration();
    g.tickExpedition();
    assert.equal(g.expedition, null);
}

function prepared(level = 4) {
    const ctx = player();
    trial(ctx, "ascend_spirit_forest", 0, 1);
    const g = ctx.run("game");
    assert.ok(g.plantSpringSeed());
    if (level >= 2) {
        trial(ctx, "ascend_beast_cave", 1, 0);
        trial(ctx, "ascend2_spirit_forest", 1, 0);
    }
    if (level >= 3) {
        trial(ctx, "ascend_forgotten_ruins", 0, 1);
        trial(ctx, "ascend2_beast_cave", 1, 0);
    }
    if (level >= 4) {
        trial(ctx, "ascend_demon_abyss", 1, 0);
        trial(ctx, "ascend2_forgotten_ruins", 0, 0);
    }
    assert.equal(g.getSpringLevel(true), 0);
    assert.ok(g.rebirth("peasant"));
    assert.equal(g.getSpringLevel(true), 0);
    const lifespan = g.maxAge(0);
    returnToForest(ctx);
    assert.equal(g.getSpringLevel(true), level);
    assert.equal(g.getSpringLevel(), 0);
    assert.equal(g.maxAge(0), lifespan);
    assert.ok(g.rebirth("peasant"));
    assert.equal(g.flags.springBody, true);
    assert.equal(g.getSpringLevel(), level);
    return ctx;
}

test('Открытая Весна меняет предложение при перерождении. В старой жизни из 0.81 сохраняется активный дар', () => {
    let ctx = player();
    trial(ctx, "ascend_spirit_forest", 0, 1);
    assert.ok(ctx.run("game.plantSpringSeed() && game.rebirth('peasant')"));
    const peasant = "Обычный Крестьянин";
    const spring = "Вечная Весна I · Земля";
    assert.equal(ctx.run("game.getBodyProfile('peasant', true).name"), peasant);
    returnToForest(ctx);
    ctx = reload(ctx);
    assert.equal(ctx.run("game.getBodyProfile('peasant').name"), peasant);
    assert.equal(ctx.run("game.getBodyProfile('peasant', true).name"), spring);
    assert.equal(ctx.run("game.flags.springBody"), false);
    const lifetime = ctx.run("game.maxAge()");
    ctx.run("saveGame()");
    const old = ctx.saved();
    delete old.flags.springBody;
    const migrated = createContext(old);
    migrated.run("applyLoadedState(loadGame())");
    assert.equal(migrated.run("game.getBodyProfile('peasant').name"), spring);
    assert.ok(migrated.run("game.maxAge()") > lifetime);
    assert.equal(reload(migrated).run("game.getSpringLevel()"), 1);
    ctx.run("game.beginRebirth(false)");
    ctx = reload(ctx);
    assert.equal(ctx.run("game.getSpringLevel()"), 0);
    assert.equal(ctx.run("game.rebirth('peasant')"), true);
    assert.equal(ctx.run("game.getActiveBodyPerks().karmaBonus"), .25);
    assert.equal(ctx.run("game.getBodyProfile('peasant').name"), spring);
    assert.match(ctx.run("lifeOpeningLines(game).join(' ')"), /Вечная Весна I · Земля.*Ветка ивы/);
    assert.equal(reload(ctx).run("game.getSpringLevel()"), 1);
});

test('Предательство мешает получить Воздух, но не стирает Воду. Повтор медитации возможен в новой жизни', () => {
    let ctx=prepared(3);
    ctx.run(`Object.assign(game,{realmIndex:7,spirit:100,stones:20000,artifactDust:3000,daoEssence:3000});
        game.expeditionCompletions={demon_abyss:10,forgotten_ruins:20};
        game.syncEarnedDepths(); game.milestones.push('win_combat'); game.joinSect('jade_purity')`);
    trial(ctx,'ascend_forgotten_ruins',0,1);
    trial(ctx,'ascend2_forgotten_ruins',0,0);
    assert.ok(ctx.run('game.leaveSect()'));
    trial(ctx,'ascend_demon_abyss',1,0);
    ctx=reload(ctx);
    assert.equal(ctx.run('game.getSpringLevel(true)'),3);
    assert.equal(ctx.run('game.isSpringStageBlocked(4)'),true);
    assert.throws(()=>ctx.run(`{const bad=loadGame();delete bad.prestige.spring.blockedStages;
        _validateImportedSave(bad)}`),/spring.blockedStages/);
    assert.ok(ctx.run('game.prestige.spring.marks.breath'));
    assert.ok(ctx.run("game.rebirth('peasant')"));
    ctx=reload(ctx);
    assert.equal(ctx.run('game.getSpringLevel()'),3);
    ctx.run(`Object.assign(game,{realmIndex:7,spirit:100,stones:20000,artifactDust:3000,daoEssence:3000});
        game.expeditionCompletions.demon_abyss=10;
        game.syncEarnedDepths(); game.joinSect('jade_purity')`);
    trial(ctx,'ascend_demon_abyss',1,0);
    assert.equal(ctx.run('game.getSpringLevel()'),4);
    assert.equal(ctx.run('game.prestige.spring.blockedStages'),undefined);
    assert.ok(ctx.run('game.leaveSect()'));
    assert.equal(reload(ctx).run('game.getSpringLevel()'),4);
});

test('Ива после предательства не выдаёт сразу четыре ступени. Посадка сохраняется, каждую награду можно получить в другой жизни', () => {
    const ctx=player(), g=ctx.run('game');
    trial(ctx, 'ascend_spirit_forest',0,1);
    assert.ok(g.plantSpringSeed());
    for (const key of ['lake','gift','herd','memory','open','breath']) g._markSpring(key);
    assert.ok(g.rebirth('peasant'));
    g.realmIndex=4;
    g.milestones.push('win_combat');
    assert.ok(g.joinSect('jade_purity') && g.leaveSect());
    returnToForest(ctx);
    assert.equal(g.getSpringLevel(),0);
    assert.deepEqual([...g.prestige.spring.blockedStages],[1,2,3,4]);
    const birth=g.prestige.spring.interval.birth;
    g._markSpring('open');
    returnToForest(ctx);
    assert.equal(g.getSpringLevel(true),0);
    assert.ok(g.rebirth('peasant'));
    assert.equal(g.getSpringLevel(),0);
    returnToForest(ctx);
    assert.equal(g.prestige.spring.interval.birth,birth);
    assert.equal(g.getSpringLevel(true),1);
    assert.equal(g.getSpringLevel(),0);
    assert.ok(g.rebirth('peasant'));
    assert.equal(g.getSpringLevel(),1);
    g._markSpring('open');
    assert.equal(g.getSpringLevel(),1);
    g._markSpring('gift');
    assert.equal(g.getSpringLevel(),2);
    g._markSpring('memory');
    assert.equal(g.getSpringLevel(),4);
    assert.equal(reload(ctx).run("game.getSpringLevel()"),4);
});

for (const [level,first,last] of [[2,'lake','gift'],[3,'herd','memory']]) {
    test(`Весна ${level}: предательство блокирует только новую награду, полученные свойства остаются после перерождения`,()=>{
        let ctx=prepared(level-1),g=ctx.run('game');
        g.realmIndex=5;
        g.milestones.push('win_combat');
        g._markSpring(first);
        assert.ok(g.joinSect('jade_purity') && g.leaveSect() && g.joinSect('crimson_flame'));
        g.years++;
        g._markSpring(last);
        assert.equal(g.getSpringLevel(),level-1);
        assert.ok(g.isSpringStageBlocked(level));
        ctx=reload(ctx);
        g=ctx.run('game');
        assert.ok(g.rebirth('peasant'));
        assert.equal(g.getSpringLevel(),level-1);
        assert.ok(!g.flags.betrayedSect);
        g._markSpring('home');
        assert.equal(g.getSpringLevel(),level-1);
        g._markSpring(first);
        assert.equal(g.getSpringLevel(),level);
        assert.ok(g.rebirth('peasant'));
        assert.equal(reload(ctx).run("game.getSpringLevel()"),level);
    });
}

test('Нельзя подменить список заблокированных ступеней незавершённой, нулевой или повторной ступенью',()=>{
    const ctx=prepared(2);
    const data=ctx.run("saveGame();loadGame()");
    for (const list of [[0],[1,1],[3],[2,1],[],null,true]) {
        data.prestige.spring.blockedStages=list;
        assert.throws(()=>ctx.run('_validateImportedSave('+JSON.stringify(data)+')'),/spring.blockedStages/);
    }
});

test('Примета на запястье зависит от лесного семени. Поступки до встречи с Древом тоже остаются', () => {
    const ctx = player();
    const lines = ctx.run("const storyLog = []; addLog = line => storyLog.push(line); storyLog");
    ctx.run("game.flags.dao_tree_seed = true");
    trial(ctx, "ascend_beast_cave", 1, 0);
    assert.match(lines.join(" "), /Между двумя ударами/);
    assert.doesNotMatch(lines.join(" "), /золотая жилка/i);
    trial(ctx, "ascend_spirit_forest", 0, 1);
    assert.match(lines.join(" "), /На запястье проступает.*золотая жилка/);
    trial(ctx, "ascend2_spirit_forest", 1, 0);
    assert.match(lines.join(" "), /Золотая жилка на запястье дрогнула/);
    assert.equal(ctx.run("game.getSpringLevel(true)"), 0);
    assert.ok(ctx.run("game.plantSpringSeed() && game.rebirth('peasant')"));
    returnToForest(ctx);
    assert.equal(ctx.run("game.getSpringLevel(true)"), 2);
    assert.equal(ctx.run("game.getSpringLevel()"), 0);
    assert.equal(reload(ctx).run("game.getSpringLevel()"), 0);
});

test('Семя требует завершения и посадки. Возврат в другой жизни даёт ровно одну дощечку', () => {
    let ctx = player();
    ctx.run("game.flags.dao_tree_seed = true");
    assert.equal(ctx.run("game.plantSpringSeed()"), false);
    trial(ctx, "ascend_spirit_forest", 0, 1, true);
    ctx.run("game.years+=24;game.tickAdventures()");
    assert.equal(ctx.run("game.plantSpringSeed()"), false);
    ctx = reload(ctx);
    const g = ctx.run('game');
    g.years++;
    g.tickAdventures();
    const karma = g.calculateKarma();
    assert.ok(g.plantSpringSeed());
    assert.equal(g.plantSpringSeed(), false);
    assert.equal(g.calculateKarma(), karma);
    returnToForest(ctx);
    assert.equal(g.getSpringLevel(true), 0);
    assert.equal(g.getSpringLevel(), 0);
    const end = g.years;
    g.beginRebirth(false);
    assert.equal(g.rebirth('not_a_body'), false);
    assert.equal(g.prestige.spring.interval, undefined);
    assert.ok(g.rebirth('peasant'));
    const birth = g.birthYear;
    assert.ok(g.rebirth('peasant'));
    returnToForest(ctx);
    assert.equal(g.getSpringLevel(true), 1);
    assert.equal(g.getSpringLevel(), 0);
    assert.equal(g.prestige.spring.marks.home.life, 3);
    assert.equal(g.prestige.spring.interval.end, end);
    assert.equal(g.prestige.spring.interval.birth, birth);
    const year = g.prestige.spring.marks.home.year;
    returnToForest(ctx);
    assert.equal(reload(ctx).run("game.prestige.spring.marks.home.year"), year);
});

test('Медитация в Лесу, пропущенная посадка, прерванная и ошибочная ветки не выдают свойства', () => {
    const ctx = player();
    trial(ctx, "ascend_spirit_forest", 0, 0);
    assert.equal(ctx.run('game.plantSpringSeed()'), false);
    trial(ctx, "ascend_beast_cave", 1, 0, true);
    ctx.run("game.abandonAdventure(0)");
    trial(ctx, "ascend_beast_cave", 0, 0);
    assert.equal(ctx.run('game.prestige.spring?.marks.gift'), undefined);
    assert.ok(ctx.run("game.rebirth('peasant')"));
    returnToForest(ctx);
    assert.equal(ctx.run("game.getSpringLevel(true)"), 0);
    assert.equal(ctx.run("game.getSpringLevel()"), 0);
    const missed = player();
    trial(missed, "ascend_spirit_forest", 0, 1);
    missed.run("game.rebirth('peasant')");
    assert.equal(missed.run("game.plantSpringSeed()"), false);
    returnToForest(missed);
    assert.equal(missed.run("game.getSpringLevel(true)"), 0);
    assert.equal(missed.run("game.getSpringLevel()"), 0);
});

test('Порядок пар свободный. Все четыре дара действуют только после рождения в Вечной Весне', () => {
    const ctx = reload(prepared());
    const g = ctx.run('game');
    assert.equal(g.getSpringLevel(), 4);
    g.realmIndex = 9;
    g.subLevel = 4;
    const speed = g.getDaoSpeedMultiplier();
    const duration = g.maxAge(0);
    g.milestones.push('stones_100');
    assert.ok(g.rebirth('merchant_son'));
    g.realmIndex = 9;
    g.subLevel = 4;
    assert.equal(g.getSpringLevel(true), 4);
    assert.equal(g.getSpringLevel(), 0);
    assert.equal(duration, Math.floor(g.maxAge(0) * 1.30));
    assert.ok(Math.abs(speed - g.getDaoSpeedMultiplier() - .30) < 1e-10);
    assert.ok(g.rebirth('peasant'));
    assert.equal(g.getSpringLevel(), 4);
    g.reset();
    assert.equal(g.getSpringLevel(true), 0);
});

test('Даже неудачная проверка духа сохраняет поступок, а перенос не подменяет испытание Бездны', () => {
    const ctx = prepared(3);
    const g = ctx.run('game');
    g.realmIndex = 7;
    g.milestones.push('stones_100');
    g.expeditionCompletions.demon_abyss = 9;
    assert.ok(g.rebirth('merchant_son'));
    assert.equal(g.getSpringLevel(), 0);
    assert.equal(g.flags.springAbyssCarry, undefined);
    assert.equal(g.getLocationAscensionRequirement('demon_abyss'), 10);
    g.expeditionCompletions.demon_abyss = 9;
    assert.ok(g.rebirth('peasant'));
    assert.equal(g.flags.springAbyssCarry, 4);
    assert.equal(g.getLocationAscensionRequirement('demon_abyss'), 6);
    assert.equal(g.expeditionCompletions.demon_abyss, undefined);
    assert.equal(g.addAdventureRumor('ascend_demon_abyss'), false);
    Object.assign(g, {realmIndex:7, spirit:1, stones:3000, artifactDust:500, daoEssence:500});
    g.expeditionCompletions.demon_abyss = 6;
    g.rememberEarnedDepth('demon_abyss');
    trial(ctx, 'ascend_demon_abyss', 1, 0);
    assert.ok(g.prestige.spring.marks.breath);
    assert.equal(g.getSpringLevel(), 3);
    g.recordSpringTrial({id:"ascend2_forgotten_ruins", flags:{opened_fail:true}});
    assert.equal(g.getSpringLevel(), 4);
});

test('Огонь возвращает 35% остатка после Железного Тела, Вода сохраняет прогресс Дао', () => {
    for (const level of [1, 2, 3]) {
        const ctx = prepared(level);
        const g = ctx.run('game');
        g.realmIndex = 5;
        g.sect = {id:'jade_purity', rank:0, contribution:0};
        g.daoLevel = 10;
        g.daoProgress = 100;
        g.qi = g.qiNeeded();
        g.equippedTechniques = ['iron_body'];
        g.flags.ironBodyShare = 1;
        g.getQiRetention = () => .20;
        g.getEffectiveDemonChance = () => 0;
        ctx.run('Math.random=()=>.99999');
        const before = g.qi;
        const loss = Math.floor(before * .8);
        const iron = Math.floor(loss / 3);
        const fire = level >= 2 ? Math.floor((loss - iron) * 35 / 100) : 0;
        assert.equal(g.breakthrough().result, 'fail');
        assert.equal(g.qi, before - loss + iron + fire);
        assert.equal(g.daoProgress, level === 3 ? 100 : 20);
    }
});

test('Воздух помнит только реальные откаты текущей ступени и не поднимает подуровень', () => {
    let ctx = prepared();
    let g = ctx.run('game');
    Object.assign(g, {realmIndex:9, subLevel:4, daoLevel:28, daoProgress:150, strength:99});
    const age = g.maxAge();
    for (const expected of [1,2,3,4,4]) {
        g.subLevel = 4;
        g.qi = g.qiNeeded();
        const strength = g.strength;
        assert.equal(g.getDemonSetback().subLevel, expected);
        assert.equal(g.getDemonSetback().subLevel, expected);
        g._applyDemonSetback();
        assert.equal(g.realmIndex, 9);
        assert.equal(g.subLevel, expected);
        assert.equal(g.maxAge(), age);
        assert.equal(g.qi, 0);
        assert.equal(g.daoProgress, 0);
        assert.equal(g.daoLevel, 28);
        assert.ok(g.strength < strength);
        ctx = reload(ctx);
        g = ctx.run('game');
    }
    g.subLevel = 2;
    assert.equal(g.getDemonSetback().subLevel, 2);
    g.realmIndex = 8;
    assert.equal(g.getDemonSetback().subLevel, 1);
    g.rebirth('peasant');
    assert.equal(g.flags.springMemory, undefined);
    assert.equal(g.getSpringLevel(), 4);
});

test('Память Весны не восстанавливается из отметок прохождения, некорректная запись отвергается', () => {
    const ctx = prepared();
    ctx.run('saveGame()');
    const snapshot = ctx.saved();
    delete snapshot.prestige.spring;
    delete snapshot.flags.springBody;
    const old = createContext(snapshot);
    old.run("applyLoadedState(loadGame())");
    assert.equal(old.run('game.getSpringLevel(true)'), 0);
    assert.throws(() => ctx.run('const a=loadGame();delete a.prestige.spring.interval;_validateImportedSave(a)'), /spring.interval/);
    assert.throws(() => ctx.run('const b=loadGame();b.flags.springMemory={9:{falls:4,highest:10}};_validateImportedSave(b)'), /springMemory/);
});
