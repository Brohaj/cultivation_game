const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext, activateSpringIV} = require('./test-support');

function lake(furnace = 0) {
    const ctx = createContext();
    assert.ok(ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        Object.assign(game, {realmIndex:9, subLevel:4, daoLevel:28, years:2100, birthYear:100,
            strength:30, spirit:30, luck:5, stones:10000, refinedPills:20, artifactDust:200});
        game.prestige.karma=110; game.prestige.totalRebirths=game.prestige.qualifiedRebirths=3;
        game.milestones.push('ten_breakthroughs'); game.joinSect('moon_lake');
        game.selectFormation('alchemyFurnace'); game.formations.alchemyFurnace=${furnace};
        game.sect?.id === 'moon_lake';
    `));
    return ctx;
}

function read(ctx, expr) {
    return JSON.parse(ctx.run(`JSON.stringify(${expr})`));
}

function fail(ctx) {
    ctx.run(`{const rolls=[.999999,0,0]; Math.random=()=>rolls.shift()??.99; game.qi=game.qiNeeded();}`);
    return read(ctx, 'game.breakthrough()');
}

test('Круг — цена, усиление поздних уровней, предел Дао и сделка после вычета защиты', () => {
    const ctx = lake();
    ctx.run(`game.prestige.unlockedFormations.push("wardCircle");
        game.selectFormation("wardCircle"); game.getDemonChance=()=>.65;`);
    const points = {4:[620,.05], 8:[2040,.10], 9:[2520,.1175], 12:[4260,.17], 13:[5280,.19], 16:[8790,.25]};
    for (let n = 1; n <= 16; n++) {
        assert.ok(ctx.run("game.buyFormation('wardCircle')"));
        if (points[n]) {
            const [cost, reduction] = points[n];
            assert.equal(10000 - ctx.run('game.stones'), cost);
            assert.equal(ctx.run('game.getDemonProtection()'), reduction);
            const effective = ctx.run("game.getEffectiveDemonChance(undefined,true)");
            assert.ok(Math.abs(effective - (.65 - reduction) * .60) < 1e-8);
        }
    }
    assert.equal(ctx.run('game.daoLevel=5;game.getDemonProtection()'), .0625);
    assert.equal(ctx.run("game.leaveSect();game.getDemonProtection()"), 0);
    assert.equal(ctx.run("game.joinSect('jade_purity');game.daoLevel=12;game.getDemonProtection()"), .17);
    assert.equal(ctx.run('game.formations.wardCircle'), 16);
});

test('Цена формаций зависит от покупаемого уровня, скидка применяется до округления', () => {
    const ctx = lake();
    const g = ctx.run("game");
    g.prestige.unlockedFormations.push("qiPillar");
    assert.ok(g.selectFormation("qiPillar"));
    for (const [level,price] of [[11,315],[12,510],[13,548],[15,623],[16,880],[19,1030],[20,Infinity]]) {
        g.formations.qiPillar=level;
        assert.equal(g.getFormationUpgradeCost("qiPillar"),price);
    }
    g.formations.qiPillar=13;
    g.prestige.lastBody='merchant_son';
    assert.equal(g.getFormationUpgradeCost("qiPillar"),438);
    g.stones=437;
    assert.equal(g.buyFormation("qiPillar"),false);
    assert.equal(g.stones,437);
    g.stones=438;
    assert.ok(g.buyFormation("qiPillar"));
    assert.equal(g.stones,0);
    assert.equal(g.formations.qiPillar,14);
});

test('Сравнительный профиль меняет цены Печи и Луны независимо от других цен и другой игры', () => {
    const g=lake(12).run("game"), other=lake(12).run("game");
    const price=g.getFormationLevelPriceMult;
    g.getFormationLevelPriceMult=(id,n)=>id==='alchemyFurnace'?1:price(id,n);
    g.getFullMoonBaseCost=()=>({refined:5,dust:50});
    assert.equal(g.getFormationUpgradeCost("alchemyFurnace"),820);
    assert.equal(other.getFormationUpgradeCost("alchemyFurnace"),1230);
    g.formations.qiPillar=12;
    assert.equal(g.getFormationUpgradeCost("qiPillar"),510);
    for(const hero of [g,other]) assert.ok(hero.craftMoonPill("full"));
    assert.equal(g.getMoonRecipe("full").dust,45);
    assert.equal(other.getMoonRecipe("full").dust,72);
});

test('Рецепты доступны из обычной очистки, цена списывается однократно, запаса сверх предела нет', () => {
    const ctx = lake();
    ctx.run("game.pills=10;game.refinedPills=0;game.artifactDust=30;game.refinePillMulti(1,2)");
    assert.deepEqual(read(ctx,'[game.pills,game.refinedPills,game.artifactDust]'), [0,2,20]);
    assert.equal(ctx.run("game.craftMoonPill('full')"), false);
    assert.ok(ctx.run("game.craftMoonPill('return')"));
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust,game.getMoonReserve().queue]'), [0,0,['return']]);
    ctx.run('game.refinedPills=9;game.artifactDust=100');
    for (const id of ['soul','return','other','constructor']) assert.equal(ctx.run(`game.craftMoonPill('${id}')`), false);
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'), [9,100]);
    assert.deepEqual(fail(ctx), { result:'fail' });
    assert.deepEqual(read(ctx,'game.getMoonReserve().queue'), ['return']);
    assert.deepEqual(fail(ctx), { result:'fail', defense:'moon' });
    assert.equal(ctx.run('game.realmIndex'), 9);
    assert.equal(ctx.run('game.getMoonReserve().cooldown'), 60);
    assert.equal(ctx.run("game.craftMoonPill('return')"), true);
    assert.equal(fail(ctx).result, 'demon');
    assert.deepEqual(read(ctx,'[game.realmIndex,game.getMoonReserve().queue]'), [6,['return']]);
});

test('Печь — бонус ци, пороги рецептов, очередь и точная граница восстановления', () => {
    const ctx = lake(4);
    assert.equal(ctx.run('game.getFormationBonus("pillEffect")'), .2);
    assert.equal(ctx.run('game.getMoonRecipe("return").dust'), 20);
    ctx.run("game.formations.alchemyFurnace=5");
    assert.deepEqual(read(ctx,`["return","soul","full"].map(id=>game.getMoonRecipe(id).dust)`), [18,14,45]);
    assert.equal(ctx.run('game.getMoonReserve().capacity'), 1);
    ctx.run('game.formations.alchemyFurnace=10;game.flags.demonFailsafeUsed=true;');
    assert.ok(ctx.run('game.craftMoonPill("return") && game.craftMoonPill("soul")'));
    assert.deepEqual(read(ctx,'game.getMoonReserve().queue'), ['return','soul']);
    assert.equal(ctx.run('game.getMoonReserve().interval'), 60);
    ctx.run('game.formations.alchemyFurnace=15');
    assert.equal(fail(ctx).defense, 'moon');
    assert.equal(ctx.run('game.years+=39;game.getReadyMoonDefense()'), null);
    assert.equal(ctx.run('game.years++;game.getReadyMoonDefense()'), 'soul');
});

test('Полная Луна заполняет долю текущей шкалы без повторного умножения и не тратится впустую', () => {
    const ctx = lake();
    assert.ok(ctx.run('game.qi=0;game.refinedPills=25;game.artifactDust=230;game.craftMoonPill("full")'));
    assert.deepEqual(read(ctx,'[game.qiNeeded(),game.qi]'),[88200000,30870000]);
    assert.equal(ctx.run('game.qi / game.qiNeeded()'), .35);
    ctx.run('game.formations.alchemyFurnace=20');
    assert.ok(ctx.run('game.craftMoonPill("full")'));
    assert.equal(ctx.run('game.qi'),74970000);
    assert.equal(ctx.run('game.qi / game.qiNeeded()'), .85);
    assert.ok(ctx.run('game.craftMoonPill("full")'));
    assert.equal(ctx.run('game.qi'), ctx.run('game.qiNeeded()'));
    const stock = read(ctx,'[game.refinedPills,game.artifactDust]');
    assert.deepEqual(stock,[0,0]);
    assert.equal(ctx.run('game.craftMoonPill("full")'),false);
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'),stock);
});

test('Полная Луна дорожает только после приёма, третья цена сохраняется до попытки', () => {
    const ctx=lake();
    const g=ctx.run('game');
    const price=()=>{
        const {refined,dust}=g.getMoonRecipe("full");
        return [refined,dust];
    };
    g.refinedPills=37; g.artifactDust=370;
    for(const [count,dust] of [[5,50],[8,80],[12,120],[12,120]]) {
        g.qi=0;
        assert.deepEqual(price(),[count,dust]);
        assert.equal(g.breakthrough().result,"none");
        assert.deepEqual(price(),[count,dust]);
        assert.ok(g.craftMoonPill("full"));
    }
    assert.deepEqual([g.refinedPills,g.artifactDust],[0,0]);
    assert.equal(g.craftMoonPill("full"),false);
    assert.deepEqual(price(),[12,120]);
    g.qi=g.qiNeeded(); g.daoLevel=27;
    assert.equal(g.breakthrough().result,"blocked");
    assert.deepEqual(price(),[12,120]);
    g.daoLevel=28; g.prestige.qualifiedRebirths=0;
    assert.equal(g.breakthrough().result,"blocked");
    assert.deepEqual(price(),[12,120]);
    g.prestige.qualifiedRebirths=3;
    assert.equal(fail(ctx).result,'fail');
    assert.deepEqual(price(),[5,50]);
});

test('Цена переживает загрузку и смену секты, сбрасывается при успехе, откате демона и перерождении', () => {
    const ctx=lake(5);
    assert.ok(ctx.run('game.craftMoonPill("full")'));
    ctx.run('saveGame()');
    const loaded=createContext(ctx.saved());
    assert.ok(ctx.run('game.leaveSect() && !game.joinSect("moon_lake") && game.joinSect("jade_purity")'));
    assert.equal(ctx.run('game.getMoonRecipe("full").dust'),80);
    assert.equal(ctx.run('game.craftMoonPill("full")'),false);
    // От сохранённой перед уходом развилки проверяем путь верного ученика.
    const g=loaded.run('const data=loadGame();_validateImportedSave(data);applyLoadedState(data);game.stop();game');
    assert.equal(g.getMoonRecipe('full').dust,72);
    g.subLevel=3;g.daoLevel=28;g.qi=g.qiNeeded();
    loaded.run("Math.random=()=>0");
    assert.equal(g.breakthrough().result,'success');
    assert.equal(g.getMoonRecipe('full').dust,45);
    assert.ok(g.craftMoonPill("full"));
    g.flags.demonFailsafeUsed=true;
    assert.equal(fail(loaded).result,'demon');
    assert.equal(g.getMoonRecipe('full').dust,45);
    assert.ok(g.craftMoonPill("full"));
    assert.ok(g.rebirth('peasant',false));
    assert.equal(g.flags.fullMoonUses,undefined);
    assert.equal(g.getMoonRecipe('full').refined,5);
});

test('Душа — прогноз, откат, сохранение, точный срок и смерть без восстановления', () => {
    const ctx = lake();
    ctx.run("game.years=14100;game.flags.demonFailsafeUsed=true; game.craftMoonPill('soul')");
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'), [19,185]);
    const age = ctx.run('game.maxAge()');
    assert.equal(age,34125);
    const preview = read(ctx,'game.getDemonSetback()');
    assert.equal(preview.daoLoss,0);
    assert.equal(preview.maxAge,age);
    assert.equal(preview.moonSoul.daoLoss,2);
    assert.equal(preview.lost,1);
    assert.equal(preview.realmIndex,8);
    assert.equal(preview.strength,28);
    assert.equal(preview.moonSoul.until,14600);
    assert.equal(ctx.run('game.getReadyMoonDefense()'),'soul');
    assert.equal(fail(ctx).result,'demon');
    assert.deepEqual(read(ctx,'[game.realmIndex,game.subLevel,game.maxAge(),game.daoLevel]'), [8,1,age,28]);
    assert.equal(ctx.run('game.naturalMaxAge()'),11375);
    const loaded=createContext(ctx.saved());
    loaded.run("const data=loadGame();_validateImportedSave(data);applyLoadedState(data);game.stop();game._paused=false;game.years+=498;game.passYear();");
    assert.equal(loaded.run("game.gameOver"),false);
    assert.equal(loaded.run("game.getMoonSoulProtection().until - game.years"),1);
    loaded.run("showRebirthModal=()=>{};game.passYear()");
    assert.equal(loaded.run('game.getMoonSoulProtection()'),null);
    assert.equal(loaded.run('game.daoLevel'),26);
    assert.equal(loaded.run('game.gameOver'),true);
});

test('Восстановление удерживает уровни, предательство снимает защиту и сохраняет срок ожидания', () => {
    const ctx = lake(10);
    ctx.run("game.flags.demonFailsafeUsed=true;game.craftMoonPill('soul');game.craftMoonPill('return')");
    assert.equal(fail(ctx).result,'demon');
    assert.ok(ctx.run('game.getMaxAgeAfterLeavingSect() < game.maxAge()'));
    ctx.run("game.realmIndex=9;game.subLevel=4;game.tickMoonSoul()");
    assert.equal(ctx.run('game.daoLevel'),28);
    assert.equal(ctx.run('game.getMoonSoulProtection()'),null);
    assert.ok(ctx.run("game.leaveSect() && !game.joinSect('moon_lake') && game.joinSect('jade_purity')"));
    assert.equal(ctx.run("game.flags.moonReserve"), undefined);
    assert.deepEqual(read(ctx,'game.getMoonReserve().queue'),[]);
    assert.equal(ctx.run("game.getMoonReserve().cooldown"),60);
});

test('Одна Душа смягчает только первый откат. Вторая остаётся в запасе, срок не продлевается', () => {
    const ctx = lake(15);
    ctx.run("game.flags.demonFailsafeUsed=true; game.craftMoonPill('soul'); game.craftMoonPill('soul')");
    assert.equal(fail(ctx).result,'demon');
    assert.equal(ctx.run('game.realmIndex'),8);
    assert.equal(ctx.run('game.years+=40;game.getReadyMoonDefense()'),null);
    assert.equal(fail(ctx).result,'demon');
    assert.deepEqual(read(ctx,'[game.realmIndex,game.daoLevel,game.getMoonSoulProtection().until,game.getMoonReserve().queue]'),
        [5,26,2600,['soul']]);
    ctx.run('game.years=2600;game.tickMoonSoul()');
    assert.equal(ctx.run('game.daoLevel'),24);
    assert.equal(ctx.run('game.getReadyMoonDefense()'),'soul');
});

test('Точный расход пыли в Озере не меняется от недостатка очищенных пилюль', () => {
    const ctx = lake();
    ctx.run('game.refinedPills=1; game.artifactDust=20');
    assert.equal(ctx.run('game.craftMoonPill("return")'), false);
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'), [1,20]);
    assert.ok(ctx.run('game.craftMoonPill("soul")'));
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'), [0,5]);
});

test('Зеркалу доступно только Возвращение, и оно требует экипировки', () => {
    const ctx = lake(20);
    ctx.run(`game.leaveSect(); game.joinSect("hidden_hermit"); game.flags.mirrorChoice="moon_lake";
        game.equippedTechniques.push(MIRROR_TECHNIQUE);game.flags.demonFailsafeUsed=true;`);
    assert.equal(ctx.run('game.getMoonReserve().capacity'),1);
    assert.equal(ctx.run('game.craftMoonPill("soul")'),false);
    assert.equal(ctx.run('game.craftMoonPill("full")'),false);
    assert.ok(ctx.run('game.craftMoonPill("return")'));
    assert.deepEqual(read(ctx,'[game.refinedPills,game.artifactDust]'), [17,170]);
    assert.equal(ctx.run('game.equippedTechniques.pop();game.tryMoonDefense()'),false);
    assert.equal(ctx.run('game.equippedTechniques.push(MIRROR_TECHNIQUE);game.tryMoonDefense()'),true);
    assert.equal(ctx.run('game.getMoonReserve().cooldown'),100);
});

test('Нельзя потратить Душу впустую с Весной IV и нельзя варить после конца жизни', () => {
    const ctx = lake();
    assert.ok(ctx.run("game.flags.demonFailsafeUsed=true;game.craftMoonPill('soul')"));
    activateSpringIV(ctx.run('game'));
    assert.equal(ctx.run('game.getReadyMoonDefense()'),null);
    assert.equal(ctx.run('game.craftMoonPill("soul")'),false);
    assert.ok(ctx.run('game.craftMoonPill("return")'));
    assert.equal(ctx.run('game.getReadyMoonDefense()'),'return');
    assert.equal(ctx.run('game.qi=0;game.gameOver=true;game.craftMoonPill("full")'),false);
    assert.equal(ctx.run('game.gameOver=false;game.pendingRebirth={};game.craftMoonPill("full")'),false);
});

test('Невозможные данные лунных рецептов отклоняются при импорте', () => {
    const ctx = lake();
    for (const bad of [{moonReserve:['full']},{moonReserve:['return','return','soul']},
        {fullMoonUses:-1},{fullMoonUses:3},{fullMoonUses:1.5},
        {moonReadyYear:2300}, {moonSoul:{maxAge:10000,daoLoss:2,realm:9,sub:4,until:2601}}]) {
        assert.throws(()=>ctx.run(`_validateImportedSave({...getSaveableState(),flags:${JSON.stringify(bad)}})`),/moon/i);
    }
});
