const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

const WOOD = 'wood_rejuvenation';
const BREATH = 'basic_breathing';

function profile(setup = '') {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        game.realmIndex=7; game.years=180; game.birthYear=0; game.spirit=100;
        game.strength=500; game.stones=10000; game.daoEssence=1000; game.artifactDust=1000;
        game.prestige.totalRebirths=game.prestige.qualifiedRebirths=4;
        game.prestige.karmaUpgrades={pastLifeBook:1,pathMemory:3};
        game.learnTechnique('basic_breathing');
        renderSects=renderTechniques=renderArtifacts=()=>{};
        ${setup}
    `);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    const copy = createContext(ctx.saved());
    assert.ok(copy.run('applyLoadedState(loadGame())'));
    copy.run('game.stop(); renderSects=renderTechniques=renderArtifacts=()=>{}');
    return copy;
}

function openWorldRoot(ctx) {
    ctx.run(`
        game.ascendedLocations.spirit_forest=1;
        game.expeditionCompletions.spirit_forest=20;
        game.addAdventureRumor('ascend2_spirit_forest');
    `);
    assert.ok(ctx.run("game.acceptAdventure('ascend2_spirit_forest')"));
    ctx.run('game.chooseAdventureOption(0,0);game.chooseAdventureOption(0,0)');
    assert.equal(ctx.run('game.hasWorldRootPage()'),false);
    ctx.run('game.years+=20;game.tickAdventures()');
    assert.equal(ctx.run('game.hasWorldRootPage()'),true);
}

function rebirth(ctx) {
    assert.ok(ctx.run('game.rebirth("peasant",false)'));
    ctx.run('game.selectSpiritualRoot("common");game.learnStartingTechnique();game.stop()');
}

test('Корень Мира даёт постоянный выбор, и при повторной жизни техника заменяет Дыхание вместо добавления', () => {
    let c = profile();
    openWorldRoot(c);
    assert.equal(c.run("game.getInheritedTechniqueOptions().filter(t=>t.id==='wood_rejuvenation').length"), 1);
    // В первой жизни побеждает другой выбор. Страница должна остаться в следующей.
    c.run("game.learnTechnique('iron_body');game.beginRebirth(false);game.chooseInheritedTechnique('iron_body','peasant')");
    rebirth(c);
    assert.ok(c.run("game.hasTechnique('iron_body')&&!game.hasTechnique('wood_rejuvenation')"));
    c = reload(c);
    c.run('game.years+=50;game.beginRebirth(false)');
    assert.equal(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"),true);
    c = reload(c);
    assert.equal(c.run("game.getSelectedInheritance('peasant')"),WOOD);
    rebirth(c);
    assert.equal(c.run('game.techniques.join()'),WOOD);
    assert.equal(c.run('game.equippedTechniques.join()'),WOOD);
    assert.equal(c.run('game.techLevels.wood_rejuvenation'),1);
    assert.equal(c.run("TECHNIQUES.find(t=>t.id==='wood_rejuvenation').tier"),'rare');
    const boostedAge = c.run('game.maxAge()');
    c.run("game.unequipTechnique('wood_rejuvenation')");
    assert.ok(boostedAge > c.run('game.maxAge()'));
});

test('Свиток без Корня даёт разовый выбор. Страницу Корня можно выбрать до Ядра, но для практики нужны ступень и место', () => {
    const c=profile("game.learnTechnique('wood_rejuvenation');game.beginRebirth(false)");
    assert.ok(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"));
    assert.equal(c.run('game.hasWorldRootPage()'),false);
    c.run("game.chooseInheritedTechnique('basic_breathing','peasant')");
    rebirth(c);
    assert.equal(c.run("game.getInheritedTechniqueOptions().some(t=>t.id==='wood_rejuvenation')"),false);
    c.run("game.prestige.permanentMilestones.push('completed_adventure_ascend2_spirit_forest');game.years+=100;game.beginRebirth(false)");
    c.run('game.prestige.karmaUpgrades.pathMemory=2');
    assert.equal(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"),true);
    c.run('game.prestige.karmaUpgrades.pathMemory=3;game.prestige.karmaUpgrades.pastLifeBook=0');
    assert.equal(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"),false);
    c.run("game.prestige.karmaUpgrades.pastLifeBook=1;game.chooseInheritedTechnique('wood_rejuvenation','peasant')");
    assert.ok(c.run("game.rebirth('peasant',false)"));
    c.run("game.selectSpiritualRoot('common');game.getMaxTechSlots=()=>0;game.learnStartingTechnique()");
    assert.equal(c.run('game.equippedTechniques.length'),0);
    assert.ok(c.run("game.hasTechnique('wood_rejuvenation')"));
    assert.equal(c.run("game.getTechBonus('lifespan')"),0);
});

test('Исходные имя, качество и уровень древесной техники сохраняются при выборе после вознесения', () => {
    const c=profile();
    openWorldRoot(c);
    c.run('game.techLevels.wood_rejuvenation=10');
    assert.ok(c.run("game.ascendTechnique('wood_rejuvenation')"));
    assert.equal(c.run("TECHNIQUES.find(t=>t.id==='wood_rejuvenation').tier"),'epic');
    c.run('game.beginRebirth(false)');
    const page=c.run("game.getInheritedTechniqueOptions().find(t=>t.id==='wood_rejuvenation')");
    assert.equal(page.tier,'rare');
    assert.equal(page.name,'Восстановление Древесной Ци');
    assert.ok(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"));
    rebirth(c);
    assert.equal(c.run('game.techLevels.wood_rejuvenation'),1);
    assert.equal(c.run("TECHNIQUES.find(t=>t.id==='wood_rejuvenation').tier"),'rare');
});

test('Отшельник повышает стартовый уровень только при совпадении с Книгой, без второго экземпляра техники', () => {
    const c=profile("game.prestige.lastBody='dao_hermit';game.learnTechnique('wood_rejuvenation');game.techLevels.wood_rejuvenation=3");
    c.run("game.beginRebirth(false);game.chooseBodyLegacy('wood_rejuvenation');selectedRebirthBody='peasant'");
    assert.match(c.run('renderInheritedTechniqueChoice()'),/первый уровень/);
    assert.ok(c.run("game.chooseInheritedTechnique('wood_rejuvenation','peasant')"));
    assert.match(c.run('renderInheritedTechniqueChoice()'),/второй уровень благодаря Отшельнику/);
    rebirth(c);
    assert.equal(c.run('game.techniques.join()'),WOOD);
    assert.equal(c.run('game.techLevels.wood_rejuvenation'),2);
    assert.equal(c.run('game.techXP.wood_rejuvenation'),0);
});

test('Скрытая секта запоминает лишь объём активной практики за жизнь, без опыта Озарения и других школ', () => {
    let c=profile("game.learnTechnique('iron_body');game._grantTechniqueXP('basic_breathing',game.techXpNeeded('basic_breathing')-1)");
    assert.ok(c.run("game.joinSect('hidden_hermit')"));
    c.run("game.unequipTechnique('iron_body');game.daoEssence=5000;game.buyInsight(10)");
    assert.equal(c.run("game.getHiddenTrainingRecord('basic_breathing')"),1);
    assert.equal(c.run("game.getHiddenTrainingRecord('solitude_breath')"),1);
    c.run("game.unequipTechnique('solitude_breath');game.techXpPerTick=()=>5;game.tick()");
    assert.equal(c.run("game.getHiddenTrainingRecord('basic_breathing')"),1);
    assert.equal(c.run('game.flags.hiddenTraining.iron_body'),undefined);
    assert.equal(c.run('game.flags.hiddenTraining.solitude_breath'),undefined);
    c = reload(c);
    const partial = c.run('game.flags.hiddenTraining.basic_breathing');
    assert.ok(partial>0 && partial<1);
    c.run("game.leaveSect();game.joinSect('jade_purity');game.tick()");
    assert.equal(c.run('game.flags.hiddenTraining.basic_breathing'),partial);
    rebirth(c);
    assert.equal(c.run('game.getHiddenTrainingTarget("basic_breathing")'),0);
    assert.equal(c.run('game.flags.hiddenTraining'),undefined);
});

test('Практика Скрытой секты ускоряет повторное обучение со следующей жизни в любой школе, до 4 уровня', () => {
    let c = profile("game.joinSect('hidden_hermit');game.learnTechnique('wood_rejuvenation')");
    c.run(`
        game.unequipTechnique('solitude_breath');
        game.equipTechnique('wood_rejuvenation');
        for (let i=0; i<10000 && game.techLevels.wood_rejuvenation<4; i++) game.tick();
        game.years+=100;
    `);
    assert.equal(c.run("game.getHiddenTrainingRecord('wood_rejuvenation')"),4);
    assert.equal(c.run("game.getHiddenTrainingTarget('wood_rejuvenation')"),0);
    assert.equal(c.run("game.getHiddenTrainingRecord('basic_breathing')"),4);
    c=reload(c);
    rebirth(c);
    assert.equal(c.run("game.hasTechnique('wood_rejuvenation')"),false);
    assert.equal(c.run('game.prestige.hiddenTechMemory.wood_rejuvenation'),4);
    assert.equal(c.run('game.techLevels.basic_breathing'),1);
    assert.equal(c.run('game.techXP.basic_breathing'),0);
    c.run("game.joinSect('jade_purity');game.learnTechnique('wood_rejuvenation')");
    assert.equal(c.run("game.getHiddenTrainingTarget('wood_rejuvenation')"),4);
    const boosted = c.run("game.techXpPerTick('wood_rejuvenation')");
    c.run("game.techLevels.wood_rejuvenation=4");
    assert.equal(c.run("game.techXpPerTick('wood_rejuvenation')"),boosted/2);
    assert.ok(c.run("game.milestones.push('win_combat');game.leaveSect()"));
    c.run('game.years+=60');
    rebirth(c);
    assert.equal(c.run('game.prestige.hiddenTechMemory.wood_rejuvenation'),4);
    c.run('game.reset()');
    assert.equal(c.run("game.getHiddenTrainingTarget('basic_breathing')"),0);
});

test('Лишняя доля тика на границе памяти идёт в обычном темпе, усиления не перемножаются', () => {
    const c = profile('game.prestige.hiddenTechMemory={basic_breathing:2}');
    const g = c.run('game');
    g.bodyLegacy={trainingId:BREATH, trainingTarget:3};
    const overlapping = g.techXpPerTick(BREATH);
    assert.match(c.run("_techMemoryText('basic_breathing')"), /Память школы и Ученика · ×2 до ур. 3/);
    g.bodyLegacy=null;
    assert.equal(g.techXpPerTick(BREATH),overlapping);
    g.techXP[BREATH]=g.techXpNeeded(BREATH)-overlapping/10;
    g.tick();
    assert.equal(g.techLevels[BREATH],2);
    assert.ok(Math.abs(g.techXP[BREATH]-overlapping/20)<1e-8);
    assert.equal(g.techXpPerTick(BREATH),overlapping/2);
});

test('Затраты и сброс уровня сохраняются. После вознесения и выхода из школы ускорение возвращается только в новой жизни', () => {
    let c=profile("game.prestige.hiddenTechMemory={basic_breathing:4,solitude_breath:3,dao_heart_mirror:3};game.joinSect('hidden_hermit')");
    c.run("game.techLevels.basic_breathing=5;game.techXP.basic_breathing=123");
    const fee=c.run("game.getTechAscendInfo('basic_breathing').essence");
    assert.ok(c.run("game.ascendTechnique('basic_breathing')"));
    assert.equal(c.run('game.daoEssence'),1000-fee);
    assert.equal(c.run('game.techLevels.basic_breathing'),1);
    assert.equal(c.run('game.techXP.basic_breathing'),0);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('basic_breathing')"),1);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('solitude_breath')"),2);
    assert.ok(c.run("game.leaveSect()"));
    assert.equal(c.run("game.joinSect('hidden_hermit')"),false);
    c=reload(c);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('solitude_breath')"),1);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('basic_breathing')"),1);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('dao_heart_mirror')"),2);
    rebirth(c);
    assert.ok(c.run("game.realmIndex=7;game.joinSect('hidden_hermit')"));
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('solitude_breath')"),2);
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('basic_breathing')"),2);
});

test('Ожидание поручений Скрытой секты составляет 20 лет на любом пути. Работает сокращение от тела', () => {
    const c=profile("game.joinSect('hidden_hermit')");
    for (const dao of [0,1,3,5,20]) assert.equal(c.run('game.daoLevel='+dao+';game.getSectMissionCooldown()'),20);
    assert.equal(c.run("game.prestige.lastBody='sect_genius'; game.prestige.bodyAscensions.sect_genius=2;game.getSectMissionCooldown()"),14);
    assert.equal(c.run('game.prestige.bodyAscensions.sect_genius=3;game.getSectMissionCooldown()'),12);
});
