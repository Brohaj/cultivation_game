const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext, activateSpringIV} = require('./test-support');

// Естественные пределы после отката на 6.1 и при восстановлении до 8.1.
const AGE_AT_6_1 = 3325;
const AGE_AT_8_1 = 11375;

function hero(variant = 'adaptive', age = AGE_AT_8_1) {
    const ctx = createContext();
    const g = ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        Object.assign(game, {realmIndex:9, subLevel:4, daoLevel:28, years:${age + 100}, birthYear:100,
            strength:30, spirit:30, luck:5, stones:10000, refinedPills:6, artifactDust:100, daoEssence:100});
        game.prestige.karma=110; game.prestige.totalRebirths=game.prestige.qualifiedRebirths=3;
        game.milestones.push('ten_breakthroughs'); game.joinSect('moon_lake');
        game.flags.demonFailsafeUsed=true; game;
    `);
    g.secondBreathVariant = variant;
    if (variant) assert.ok(g.grantSecondBreath());
    return {ctx,g};
}

function fail(ctx) {
    return ctx.run(`{ const rolls=[.999999,0,0]; Math.random=()=>rolls.shift()??.99; }
        game.qi=game.qiNeeded();game.breakthrough().result`);
}

function restore(ctx, levels = 1) {
    ctx.run('Math.random=()=>0');
    for (let i=0; i<levels; i++) {
        const result = ctx.run('game.qi=game.qiNeeded();game.breakthrough().result');
        assert.ok(['success','great'].includes(result), result);
    }
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded=createContext(ctx.saved());
    loaded.run("const data=loadGame();_validateImportedSave(data);applyLoadedState(data);game.stop()");
    return loaded;
}

test('Озеро передаёт Второе Дыхание на одну жизнь. Снятое сокровище остаётся в рюкзаке', () => {
    const {g} = hero(null);
    const old = g.generateArtifact('legendary','treasure');
    g.addArtifact(old); g.equipArtifact(old.id);
    g.prestige.karmaUpgrades.artifactMemory = 1;
    g.sect.contribution = 100000; g._syncSectRank();
    g.flags.moonAbyss = 3;
    const recipe = g.getMoonWorkshop().recipes.find(item => item.id === 'breath');
    Object.assign(g, {refinedPills:recipe.refined, artifactDust:recipe.dust, daoEssence:recipe.essence});
    assert.ok(g.craftMoonBatch('breath'));
    assert.deepEqual([g.refinedPills,g.artifactDust,g.daoEssence],[0,0,0]);
    assert.equal(g.artifacts.length, 1);
    assert.ok(g.rebirth('peasant', false));
    assert.equal(g.equippedArtifacts.treasure.secondBreath, true);
    assert.ok(g.artifacts.some(a=>a.id===old.id));
    assert.equal(g.grantSecondBreath(), false);
    assert.equal(g.getArtifactInheritance('peasant', 5).worn.length, 0);
    assert.ok(g.getArtifactInheritance('peasant', 5).ring.every(a=>!a.secondBreath));
    assert.ok(g.rebirth('peasant', false));
    assert.ok(!g.artifacts.some(a=>a.secondBreath));
    assert.equal(g.flags.secondBreathGranted, undefined);
});

test('Сокровище нельзя заточить, слить или разобрать. В рюкзаке оно не спасает', () => {
    const {ctx,g} = hero();
    const art = g.equippedArtifacts.treasure;
    assert.ok(g.unequipArtifact('treasure'));
    assert.equal(g.getEnhanceCost(art), null);
    assert.equal(g.enhanceArtifact(art.id).success, false);
    assert.equal(g.getFusionCost(art), null);
    assert.equal(g.getFusionCandidates(art.id).length, 0);
    assert.ok(Object.values(g.getDisassemblePreview(art)).every(n=>n===0));
    assert.equal(g.disassembleArtifact(art.id), false);
    assert.equal(g.disassembleArtifacts('legendary'), false);
    assert.equal(fail(ctx), 'demon');
    assert.equal(g.getSecondBreath(), null);
    assert.ok(g.artifacts.includes(art));
});

test('Смертельный прогноз не расходует предмет, реальный откат сохраняет все потери', () => {
    const ctx = reload(hero().ctx);
    const g = ctx.run('game');
    const preview = g.getDemonSetback();
    assert.equal(preview.secondBreath.variant, 'short');
    assert.equal(preview.secondBreath.until, g.birthYear + AGE_AT_8_1 + 300);
    assert.equal(g.getDemonSetback().maxAge, AGE_AT_8_1 + 300);
    assert.equal(g.getSecondBreath(), null);
    assert.equal(g.artifacts.length, 1);
    assert.equal(fail(ctx), 'demon');
    assert.deepEqual([g.realmIndex,g.subLevel,g.daoLevel,g.qi,g.maxAge(),g.naturalMaxAge()], [6,1,26,0,AGE_AT_8_1 + 300,AGE_AT_6_1]);
    assert.equal(g.equippedArtifacts.treasure, null);
    assert.equal(g.artifacts.length, 0);
    assert.equal(g.grantSecondBreath(), false);
});

test('Спасение проверяется на следующий год и только при смертельном падении лимита', () => {
    for (const [age,used] of [[AGE_AT_6_1-2,false], [AGE_AT_6_1-1,true], [AGE_AT_6_1,true], [34125-1,false]]) {
        const {ctx,g} = hero('adaptive', age);
        assert.equal(fail(ctx), 'demon');
        assert.equal(!!g.getSecondBreath(), used);
        assert.equal(!!g.equippedArtifacts.treasure, !used);
    }
    const {ctx,g} = hero();
    g.years = g.birthYear + g.maxAge() - 1;
    ctx.run('showRebirthModal=()=>{};game._paused=false;game.passYear()');
    assert.ok(g.gameOver);
    assert.ok(g.equippedArtifacts.treasure);
});

test('Бесплатное отражение, Лунное Возвращение, Душа, Весна IV и Скрытая сберегают предмет', () => {
    const {ctx,g} = hero();
    delete g.flags.demonFailsafeUsed;
    assert.ok(g.craftMoonPill('return'));
    assert.equal(fail(ctx), 'fail');
    assert.equal(fail(ctx), 'fail');
    g.years += 60;
    assert.ok(g.craftMoonPill('soul'));
    assert.equal(fail(ctx), 'demon');
    assert.ok(g.getMoonSoulProtection() && g.equippedArtifacts.treasure);
    for (const mode of ['spring','hidden']) {
        const other = hero();
        if (mode === 'spring') activateSpringIV(other.g);
        else {
            assert.ok(other.g.leaveSect() && other.g.joinSect('hidden_hermit'));
            other.g.daoLevel=28;
            other.g.getHiddenMastery=()=>5;
        }
        assert.equal(fail(other.ctx), 'demon');
        assert.ok(other.g.equippedArtifacts.treasure);
        assert.equal(other.g.getSecondBreath(), null);
    }
});

test('Повторное падение и загрузка не дают дважды получить 50 лет за подуровень', () => {
    const {ctx,g} = hero();
    const until = g.years + 200 + 4 * 50;
    assert.equal(fail(ctx), 'demon');
    restore(ctx, 4);
    assert.equal(g.getSecondBreath().until, until);
    assert.equal(fail(ctx), 'demon');
    const loaded = reload(ctx);
    const saved = loaded.run('game');
    restore(loaded, 8);
    assert.equal(saved.getSecondBreath().until, until);
    restore(loaded);
    assert.equal(saved.getSecondBreath().until, until + 50);
    restore(loaded, 4);
    assert.equal(saved.flags.secondBreath, undefined);
    assert.equal(saved.maxAge(), saved.naturalMaxAge());
    assert.equal(fail(loaded), 'demon');
    assert.equal(saved.getSecondBreath(), null);
});

test('Если возврата прежней ступени уже мало, рост выше неё не продлевает отсрочку', () => {
    const {ctx,g} = hero('adaptive', 200);
    g.realmIndex = 7; g.subLevel = 1;
    // Разница между 7.1 и 7.2 теперь больше всей отсрочки. Без прежней
    // брони даже на 7.2 естественный предел останется ниже возраста.
    const armor = g.generateArtifact('rare','armor');
    armor.effects = {lifespan:15};
    assert.ok(g.addArtifact(armor) && g.equipArtifact(armor.id));
    g.years = g.birthYear + g.maxAge() - 2;
    assert.equal(fail(ctx), 'demon');
    assert.ok(g.unequipArtifact('armor'));
    const first = g.getSecondBreath().until;
    for (let i=0; i<8; i++) {
        g.years += 49;
        restore(ctx);
    }
    assert.deepEqual([g.realmIndex, g.subLevel], [7,1]);
    assert.equal(g.getSecondBreath().until, first + 400);
    restore(ctx);
    assert.ok(g.naturalMaxAge() < g.characterAge());
    assert.equal(g.getSecondBreath().until, first + 400);
});

test('Фиксированные сроки не продлеваются, по истечении последнего года наступает смерть', () => {
    for (const [variant, years] of [['short',300], ['long',500]]) {
        const {ctx,g} = hero(variant);
        assert.equal(fail(ctx), 'demon');
        restore(ctx);
        const loaded = reload(ctx);
        const saved = loaded.run('game');
        assert.equal(saved.getSecondBreathVariant(), variant);
        assert.equal(saved.getSecondBreath().until, g.years + years);
        saved.years += years-2;
        loaded.run('showRebirthModal=()=>{};game._paused=false;game.passYear()');
        assert.ok(!saved.gameOver && saved.getSecondBreath());
        saved.passYear();
        assert.ok(saved.gameOver);
        assert.equal(saved.flags.secondBreath, undefined);
    }
});

test('Срок жизни, возвращённый бронёй или техникой, безвозвратно гасит отсрочку', () => {
    for (const mode of ['armor','tech']) {
        const {ctx,g} = hero('adaptive', AGE_AT_6_1 + 10);
        assert.equal(fail(ctx), 'demon');
        assert.ok(g.getSecondBreath());
        if (mode === 'armor') {
            const armor = g.generateArtifact('rare','armor');
            armor.effects={lifespan:5};
            g.addArtifact(armor);
            assert.ok(g.equipArtifact(armor.id) && g.unequipArtifact('armor'));
        } else {
            assert.ok(g.learnTechnique('wood_rejuvenation') && g.unequipTechnique('wood_rejuvenation'));
        }
        assert.equal(g.flags.secondBreath, undefined);
        assert.equal(g.maxAge(), AGE_AT_6_1);
    }
});

test('Лунная Душа не записывает временный предел Второго Дыхания при повторном откате', () => {
    const {ctx,g} = hero();
    assert.equal(fail(ctx), 'demon');
    assert.ok(g.craftMoonPill('soul'));
    const natural = g.naturalMaxAge();
    assert.equal(fail(ctx), 'demon');
    assert.equal(g.getMoonSoulProtection().maxAge, natural);
    g.years = g.getSecondBreath().until - 1;
    ctx.run('showRebirthModal=()=>{};game._paused=false;game.passYear()');
    assert.ok(g.gameOver);
});

test('Импорт отклоняет подмену предмета, лишние годы и дубликат после расхода', () => {
    const {ctx} = hero();
    for (const bad of [{secondBreath:false},{tier:'rare'},{slot:'armor'},{enhance:1},{effects:{qi:1}}]) {
        assert.throws(()=>ctx.run(`{const d=JSON.parse(JSON.stringify(getSaveableState()));Object.assign(d.artifacts[0],${JSON.stringify(bad)});_validateImportedSave(d)}`),/secondBreath/);
    }
    ctx.run('const item=game.equippedArtifacts.treasure');
    assert.equal(fail(ctx), 'demon');
    for (const change of ['d.artifacts.push(item)', 'd.flags.secondBreath.until++', 'd.flags.secondBreath.highest=-1', 'd.flags.secondBreath.variant="bogus"']) {
        assert.throws(()=>ctx.run(`{const d=JSON.parse(JSON.stringify(getSaveableState()));${change};_validateImportedSave(d)}`),/secondBreath/);
    }
});
