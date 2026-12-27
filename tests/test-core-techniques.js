const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function hero(...techniques) {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {realmIndex:3, subLevel:1, stones:3000, strength:80, daoEssence:0,
        sect:{id:'jade_purity', rank:0, contribution:0}});
    for (const id of techniques) g.learnTechnique(id);
    return {ctx, g};
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    return loaded.run('const input=loadGame(); _validateImportedSave(input); applyLoadedState(input); game.stop(); game');
}

function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}

test('Один выбор на жизнь, покупка ровно за 30 и сохранение заполненных слотов', () => {
    const {ctx,g} = hero('basic_breathing', 'thunder_fist');
    const active = [...g.equippedTechniques];
    g.realmIndex = 2;
    assert.equal(g.getCoreTechniqueOffer(), null);
    assert.equal(g.learnCoreTechnique('iron_body'), false);
    g.realmIndex = 3;
    assert.equal(g.learnCoreTechnique('wood_rejuvenation'), false);
    assert.deepEqual([...g.getCoreTechniqueOffer().ids], ['stone_meditation', 'iron_body']);
    assert.equal(g.learnCoreTechnique('iron_body'), true);
    assert.equal(g.daoEssence, 0);
    assert.equal(ctx.saved().flags.coreTechniqueChoice, 'iron_body');
    const restored = reload(ctx);
    assert.equal(restored.getCoreTechniqueOffer().cost, 30);
    restored.daoEssence = 29;
    assert.equal(restored.learnCoreTechnique('stone_meditation'), false);
    assert.equal(restored.daoEssence, 29);
    restored.daoEssence++;
    assert.equal(restored.learnCoreTechnique('stone_meditation'), true);
    assert.equal(restored.daoEssence, 0);
    assert.deepEqual([...restored.equippedTechniques], active);
    assert.equal(restored.getCoreTechniqueOffer(), null);
    restored.daoEssence = 50;
    assert.equal(restored.learnCoreTechnique('stone_meditation'), false);
    assert.equal(restored.daoEssence, 50);
    restored.reset(true);
    restored.selectSpiritualRoot('common');
    restored.realmIndex = 3;
    assert.equal(restored.getCoreTechniqueOffer().cost, 0);
});

test('Ранняя находка оставляет другую технику бесплатной и сохраняет накопленный опыт', () => {
    const {g} = hero('stone_meditation');
    g.subLevel = 2;
    g.techLevels.stone_meditation = 4;
    g.techXP.stone_meditation = 42;
    assert.deepEqual([...g.getCoreTechniqueOffer().ids], ['iron_body']);
    assert.equal(g.learnCoreTechnique('stone_meditation'), false);
    assert.equal(g.learnCoreTechnique('iron_body'), true);
    assert.equal(g.techLevels.stone_meditation, 4);
    assert.equal(g.techXP.stone_meditation, 42);
    assert.equal(g.getCoreTechniqueOffer(), null);
    const other = hero().g;
    other.learnCoreTechnique('stone_meditation');
    other.learnTechnique('iron_body');
    assert.equal(other.getCoreTechniqueOffer(), null);
    assert.equal(other.daoEssence, 0);
});

test('Выбор блокируется после смерти, при перерождении и на развилке демона', () => {
    const {g} = hero();
    for (const [object, key, value] of [[g,'gameOver',true], [g,'pendingRebirth',{}], [g.flags,'abyssDemonChoice','pending']]) {
        object[key] = value;
        assert.equal(g.learnCoreTechnique('iron_body'), false);
        assert.equal(g.getCoreTechniqueOffer(), null);
        delete object[key];
    }
    assert.equal(g.learnCoreTechnique('iron_body'), true);
});

test('Импорт отклоняет подмену выбора, статуса броска и заряда', () => {
    const {ctx} = hero();
    for (const [key, bad] of [['coreTechniqueChoice','basic_breathing'], ['coreTechniqueChoice','iron_body'],
        ['ironBodyShare',1.001], ['ironBodyShare',-1], ['attemptedBreakthrough',1]]) {
        assert.throws(() => ctx.run(`_validateImportedSave({...getSaveableState(), flags:{${key}:${JSON.stringify(bad)}}})`),
            new RegExp('flags.' + key));
    }
});

test('Дыхание действует до первой попытки, даже если на сам бросок его сняли', () => {
    const {ctx,g} = hero('basic_breathing');
    g.realmIndex = 2;
    assert.equal(g.getMeditationQiPerSec(), g.getMeditationQiPerSec(false));
    g.realmIndex = 3;
    assert.equal(g.qiPerSec(), g.getMeditationQiPerSec(false) * 1.25);
    g.qi = g.qiNeeded();
    assert.equal(g.breakthrough().result, 'blocked');
    assert.equal(g.isBreathingBoostActive(), true);
    g.daoLevel = 1;
    g.unequipTechnique('basic_breathing');
    ctx.run('Math.random=()=>.99999');
    assert.equal(g.breakthrough().result, 'fail');
    g.equipTechnique('basic_breathing');
    assert.equal(g.getMeditationQiPerSec(), g.getMeditationQiPerSec(false));
    assert.equal(reload(ctx).isBreathingBoostActive(), false);
    ctx.run('Math.random=()=>0');
    g.qi = g.qiNeeded();
    assert.equal(g.breakthrough().result, 'success');
    assert.equal(g.isBreathingBoostActive(), true);
});

test('Дыхание не раздувает компенсацию похода и предел награды события', () => {
    const {ctx,g} = hero('basic_breathing');
    g.realmIndex = 9;
    const reward = () => ctx.run("JSON.stringify([eventQiBonus(game, 1), game.getExpeditionCultivationReward(LOCATIONS.find(l=>l.id==='spirit_forest'))])");
    const first = reward();
    g.flags.attemptedBreakthrough = true;
    assert.equal(reward(), first);
});

test('Будда с памятью ускоряет практику в походе в 2,25 раза, только пока нужно Дао', () => {
    const {g} = hero('stone_meditation');
    const base = g.getDaoTrainingPerYear();
    g.daoMemoryRecords.jade_purity = 4;
    g.qi = g.qiNeeded() - 1;
    near(g.getDaoTrainingPerYear(), base * 1.5);
    g.qi++;
    near(g.getDaoTrainingPerYear(), base * 2.25);
    near(g.addDaoProgress(7), 7);
    assert.ok(g.startExpedition('spirit_forest'));
    g.setActivity('body');
    g.tick();
    near(g.daoProgress, 7);
    g.setActivity('dao');
    g.tick();
    near(g.daoProgress, 7 + base * 2.25 / 25);
    g.daoProgress = g.daoNeeded() - base * 2.25 / 50;
    g.tick();
    assert.equal(g.daoLevel, 1);
    near(g.daoProgress, base * 1.5 / 50);
    assert.equal(g.isStoneMeditationActive(), false);
    near(g.getDaoTrainingPerYear(), base * 1.5);
});

test('Железное Тело учитывает только принятую ци, расход запаса и долю под защитой', () => {
    const {ctx,g} = hero('iron_body');
    const need = g.qiNeeded();
    g.tick();
    g.pills = 1;
    g.usePill();
    assert.ok(g.qi > 500);
    near(g.getIronBodyCharge(), g.qi / need);
    g.addQi(need / 2 - g.qi);
    g.unequipTechnique('iron_body');
    g.addQi(need * 2);
    assert.equal(g.getIronBodyCharge(), .5);
    assert.equal(g.getQiRetentionOnFailure(), g.getQiRetention());
    g.qi /= 2;
    near(g.getIronBodyCharge(), .25);
    g.equipTechnique('iron_body');
    g.addQi(need);
    near(g.getIronBodyCharge(), .75);
    near(reload(ctx).getIronBodyCharge(), .75);
    assert.equal(g.addQi(need), 0);
    near(g.getIronBodyCharge(), .75);
});

test('На провале возвращается доля фактических потерь ци, без добавки к удержанию Дао', () => {
    for (const share of [0, .5, 1]) {
        const {ctx,g} = hero('iron_body');
        g.daoLevel = 1;
        g.daoProgress = 40;
        const need = g.qiNeeded();
        g.addQi(need * share);
        g.unequipTechnique('iron_body');
        g.addQi(need);
        g.equipTechnique('iron_body');
        const base = g.getQiRetention();
        near(g.getQiRetentionOnFailure(), base + (1 - base) * share / 3);
        const loss = Math.floor(need * (1 - base));
        ctx.run('Math.random=()=>.99999');
        assert.equal(g.breakthrough().result, 'fail');
        assert.equal(g.qi, need - loss + Math.floor(loss * share / 3));
        assert.equal(g.daoProgress, 40 - Math.floor(40 * (1 - base)));
        near(g.getIronBodyCharge(), share * g.qi / need);
    }
});

test('Заряд ограничен 95% удержания, при демоне сбрасывается без нового выбора', () => {
    const {ctx,g} = hero('basic_breathing');
    g.learnCoreTechnique('iron_body');
    g.daoLevel = 1;
    g.getQiRetention = () => .93;
    g.addQi(g.qiNeeded());
    assert.equal(g.getQiRetentionOnFailure(), .95);
    ctx.run('Math.random=()=>.99999');
    assert.equal(g.breakthrough().result, 'fail');
    assert.equal(g.qi, g.qiNeeded() - Math.ceil(g.qiNeeded() * .05));
    g.realmIndex = 7;
    g.daoLevel = g.getRequiredDaoLevel();
    g.flags.demonFailsafeUsed = true;
    g.getEffectiveDemonChance = () => 1;
    g.addQi(g.qiNeeded());
    assert.equal(g.breakthrough().result, 'demon');
    assert.equal(g.qi, 0);
    assert.equal(g.flags.ironBodyShare, undefined);
    assert.equal(g.isBreathingBoostActive(), true);
    assert.equal(g.getCoreTechniqueOffer().cost, 30);
});
