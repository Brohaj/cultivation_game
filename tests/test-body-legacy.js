const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function hero(bodyId, setup = '') {
    const c = createContext();
    c.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        game.realmIndex=7; game.years=100; game.birthYear=0;
        game.prestige.lastBody='${bodyId}';
        game.prestige.totalRebirths=game.prestige.qualifiedRebirths=4;
        game.milestones.push('ten_breakthroughs');
        Math.random=()=>0.5;
        renderSects=renderTechniques=renderArtifacts=()=>{};
        ${setup}
    `);
    return c;
}

function reload(c) {
    c.run('saveGame()');
    const copy = createContext(c.saved());
    assert.ok(copy.run('_validateImportedSave(loadGame()); applyLoadedState(loadGame())'));
    copy.run('game.stop(); Math.random=()=>0.5; renderSects=renderTechniques=renderArtifacts=()=>{}');
    return copy;
}

function rebirth(c) {
    assert.equal(c.run("game.rebirth('peasant',false)"),true);
    c.run("game.selectSpiritualRoot('common');game.stop()");
}

test('Старт у Золотого Ядра без продвижения не даёт нового наследства. Пик до отката учитывается', () => {
    const c=hero('merchant_son','game.stones=600;game._startingRealmThisLife=game.realmIndex=3');
    assert.equal(c.run('game.getRebirthInheritance().stones'),0);
    c.run('game.totalBreakthroughs=1');
    assert.equal(c.run('game.getRebirthInheritance().stones'),60);
    c.run('game.totalBreakthroughs=0;game.realmIndex=2;game._maxRealmThisLife=4;game.beginRebirth(false)');
    assert.equal(c.run('game.pendingRebirth.qualifiedLife'),true);
    rebirth(c);
    assert.equal(c.run('game.stones'),60);
    c.run("game.prestige.lastBody='merchant_son';game.stones=600;game.realmIndex=2");
    rebirth(c);
    assert.equal(c.run('game.stones'),0);
});

test('Сын торговца передаёт целую десятую долю до 100, тайник выдаёт долю только от остатка', () => {
    let c=hero('merchant_son','game.stones=599');
    assert.equal(c.run('game.getRebirthInheritance().stones'),59);
    c.run('game.stones=1200;game.beginRebirth(false);game.beginRebirth(false)');
    c=reload(c);
    assert.equal(c.run('game.getRebirthInheritance().stones'),100);
    rebirth(c);
    c=reload(c);
    assert.equal(c.run('game.stones'),100);
    assert.equal(c.run('game.prestige.lastLifeResources.stones'),1100);
    c.run("game.realmIndex=3;const stash=EVENTS.find(e=>e.id==='rebirth_old_stash')");
    assert.ok(c.run('stash.condition(game)'));
    assert.equal(c.run('stash.effect(game);game.stones'),100+Math.floor(1100*0.13));
    assert.equal(c.run('stash.condition(game)'),false);
    rebirth(c);
    assert.equal(c.run('game.stones'),0);
});

test('Крестьянин и Архат оставляют по одной неизрасходованной пилюле или свитку', () => {
    for (const [body, key] of [['peasant','pills'],['golden_arhat','daoScrolls']]) {
        const c=hero(body);
        assert.equal(c.run('game.getRebirthInheritance().'+(key==='pills'?'pills':'scrolls')),0);
        c.run('game.'+key+'=6');
        rebirth(c);
        assert.equal(c.run('game.'+key),1);
        if (key==='pills') assert.equal(c.run('game.prestige.lastLifeResources.pills'),5);
    }
});

test('Дитя удачи оставляет ровно две единицы удачи на одну жизнь', () => {
    const c=hero('fortune_child','game.luck=250');
    rebirth(c);
    assert.equal(c.run('game.luck'),3);
    c.run('game.realmIndex=4');
    rebirth(c);
    assert.equal(c.run('game.luck'),1);
});

test('Все уровни Алхимика передают материалы с округлением вниз, не оставляя переданное в тайнике', () => {
    for (const [level,rate] of [0.5,0.75,1,1].entries()) {
        const c=hero('alchemist_heir','game.artifactDust=33;game.daoEssence=77;game.prestige.bodyAscensions.alchemist_heir='+level);
        rebirth(c);
        assert.equal(c.run('game.artifactDust'),Math.floor(33*rate));
        assert.equal(c.run('game.daoEssence'),Math.floor(77*rate));
        assert.equal(c.run('game.artifactDust+game.prestige.lastLifeResources.dust'),33);
        assert.equal(c.run('game.daoEssence+game.prestige.lastLifeResources.essence'),77);
    }
});

test('Даже поздние тайники не создают новую эссенцию и пыль при полном переносе Алхимика', () => {
    const c=hero('alchemist_heir',`
        game.prestige.totalRebirths=game.prestige.qualifiedRebirths=9;
        game.prestige.bodyAscensions.alchemist_heir=2;
        game.daoEssence=200; game.artifactDust=250;
    `);
    rebirth(c);
    c.run('game.realmIndex=9');
    for (const id of ['rebirth_old_stash','rebirth_master','rebirth_forgotten']) {
        assert.ok(c.run(`EVENTS.find(e=>e.id==='${id}').condition(game)`));
        c.run(`EVENTS.find(e=>e.id==='${id}').effect(game)`);
        assert.equal(c.run('game.daoEssence'),200);
        assert.equal(c.run('game.artifactDust'),250);
    }
});

test('Воля Кузнеца сохраняется и при короткой жизни. Израсходованные свитки не переносятся', () => {
    const c=hero('ancient_smith','game.realmIndex=1; game.enhanceFailstacks=12;game.scrollFailstacksApplied=3');
    rebirth(c);
    assert.equal(c.run('game.enhanceFailstacks'),12);
    assert.equal(c.run('game.scrollFailstacksApplied'),0);
    rebirth(c);
    assert.equal(c.run('game.enhanceFailstacks'),0);
});

test('Ученик выбирает одну изученную технику вне секты и тела. Память школы и Ученика не перемножается', () => {
    let c=hero('wanderer_disciple',`
        game.joinSect('jade_purity');
        game.learnTechnique('body_masters_legacy');
        game.learnTechnique('iron_body');
        game.learnTechnique('basic_breathing');
        for (const id of game.techniques) game.techLevels[id]=3;
        game.techLevels.iron_body=5;
        game.learnTechnique('wood_rejuvenation');
        game.prestige.hiddenTechMemory={iron_body:2};
        game.beginRebirth(false);
    `);
    assert.equal(c.run('game.getRebirthInheritance().options.map(t=>t.id).sort().join()'),'basic_breathing,iron_body');
    assert.equal(c.run("game.chooseBodyLegacy('body_masters_legacy')"),false);
    assert.equal(c.run("game.chooseBodyLegacy('wood_rejuvenation')"),false);
    assert.ok(c.run("game.chooseBodyLegacy('basic_breathing')"));
    assert.equal(c.run('game.getRebirthInheritance().legacy.trainingTarget'),3);
    assert.ok(c.run("game.chooseBodyLegacy('iron_body')"));
    c=reload(c);
    assert.equal(c.run('game.pendingRebirth.legacyTechniqueId'),'iron_body');
    rebirth(c);
    assert.equal(c.run("game.hasTechnique('iron_body')"),false);
    c=reload(c);
    assert.equal(c.run('game.bodyLegacy.trainingTarget'),4);
    c.run("game.learnTechnique('iron_body');game.learnTechnique('basic_breathing')");
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('basic_breathing')"),1);
    for(const level of [1,2,3,4]) {
        c.run('game.techLevels.iron_body='+level);
        assert.equal(c.run("game.getTechniqueMemoryMultiplier('iron_body')"),level<4?2:1);
    }
    c.run("game.realmIndex=7;game.techLevels.iron_body=8;game.daoEssence=1000");
    assert.ok(c.run("game.ascendTechnique('iron_body')"));
    assert.equal(c.run("game.getTechniqueMemoryMultiplier('iron_body')"),1);
});

test('Ученик по умолчанию выбирает незакрытый памятью школы уровень вплоть до конца текущей практики', () => {
    const c=hero('wanderer_disciple',`
        game.learnTechnique('iron_body');game.techLevels.iron_body=5;
        game.learnTechnique('basic_breathing');game.techLevels.basic_breathing=2;
        game.flags.hiddenTraining={iron_body:3};
        game.beginRebirth(false);
    `);
    assert.equal(c.run('game.getRebirthInheritance().legacy.trainingId'),'basic_breathing');
    rebirth(c);
    assert.equal(c.run('game.bodyLegacy.trainingId'),'basic_breathing');
    assert.equal(c.run('game.prestige.hiddenTechMemory.iron_body'),4);
});

test('Отшельник не создаёт свиток. При первом изучении знакомая техника получает второй уровень', () => {
    let c=hero('dao_hermit',`
        game.learnTechnique('basic_breathing'); game.techLevels.basic_breathing=4;
        game.learnTechnique('iron_body'); game.techLevels.iron_body=2;
        game.beginRebirth(false);
    `);
    assert.ok(c.run("game.chooseBodyLegacy('iron_body')"));
    c=reload(c);
    rebirth(c);
    c=reload(c);
    assert.equal(c.run("game.hasTechnique('iron_body')"),false);
    assert.equal(c.run("game.learnTechnique('basic_breathing');game.techLevels.basic_breathing"),1);
    assert.equal(c.run("game.learnTechnique('iron_body');game.techLevels.iron_body"),2);
    assert.equal(c.run("game.techXP.iron_body"),0);
    assert.equal(c.run('game.bodyLegacy?.familiarId'),undefined);
    assert.equal(c.run("game.learnTechnique('iron_body')"),false);
    assert.equal(c.run('game.techLevels.iron_body'),2);
});

test('Мощь Сосуда не наследуется повторно. Риск растёт на 5 п.п. только ниже порога и до защиты', () => {
    let c=hero('demon_heir','game.strength=300');
    assert.equal(c.run('game.getRebirthInheritance().legacy.combatPower'),20);
    c.run('game.strength=40;game.bodyLegacy={combatPower:20}');
    assert.equal(c.run('game.getCombatPower()'),80);
    assert.equal(c.run('game.getRebirthInheritance().legacy.combatPower'),6);
    rebirth(c);
    c=reload(c);
    assert.equal(c.run('game.getCombatPower()'),7);
    c.run('game.getBreakthroughChance=()=>game.getDemonThreshold()');
    assert.equal(c.run('game.getDemonChance()'),0);
    c.run('game.getBreakthroughChance=()=>game.getDemonThreshold()/2');
    assert.ok(Math.abs(c.run('game.getDemonChance()')-0.55)<1e-10);
    assert.ok(Math.abs(c.run('game.getEffectiveDemonChance(0.15,true)')-0.24)<1e-10);
    c.run('game.getBreakthroughChance=()=>0.01');
    assert.equal(c.run('game.getDemonChance()'),0.8);
});

test('Рекомендация Гения действует до выхода из первой секты. Условия вступления и последующих рангов остаются', () => {
    let c=hero('sect_genius','game.prestige.bodyAscensions.sect_genius=3');
    assert.equal(c.run("game.getRebirthInheritance('sect_genius').legacy"),null);
    rebirth(c);
    assert.equal(c.run("game.joinSect('jade_purity')"),false);
    assert.equal(c.run('game.bodyLegacy.recommendation'),true);
    c.run('game.realmIndex=1');
    assert.ok(c.run("game.joinSect('jade_purity')"));
    c=reload(c);
    assert.equal(c.run('game.getSectRankIndex()'),1);
    assert.equal(c.run('game.sect.contribution'),0);
    assert.equal(c.run('game.bodyLegacy?.recommendation'),undefined);
    c.run("game.realmIndex=3;game.milestones.push('win_combat')");
    assert.ok(c.run("game.leaveSect()"));
    assert.equal(c.run("game.joinSect('jade_purity')"),false);
    assert.ok(c.run("game.joinSect('crimson_flame')"));
    assert.equal(c.run('game.getSectRankIndex()'),0);
});

test('Путевой дар расходуется только при оплате. Отказ, бесплатное царство и загрузка сохраняют право', () => {
    let c=hero('heavens_child');
    rebirth(c);
    assert.equal(c.run("game.startExpedition('heavenly_auction')"),false);
    c.run(`game.realmIndex=7;game.strength=300;game.joinSect('jade_purity');
        game.sect.contribution=getSectRanks('jade_purity').at(-1).contribution;game._syncSectRank()`);
    assert.ok(c.run("game.startExpedition('sect_secret_realm')"));
    assert.equal(c.run('game.bodyLegacy.travelCredit'),30);
    c.run('game._endExpedition();game.stones=69');
    assert.equal(c.run("game.startExpedition('heavenly_auction')"),false);
    c=reload(c);
    c.run('game.stones=70');
    assert.ok(c.run("game.startExpedition('heavenly_auction')"));
    c=reload(c);
    assert.equal(c.run('game.stones'),0);
    assert.equal(c.run('game.expedition.entry.credit'),30);
    assert.equal(c.run('game.expedition.entry.cost'),70);
    assert.equal(c.run('game.bodyLegacy?.travelCredit'),undefined);
    c.run('game._endExpedition();game.stones=99');
    assert.equal(c.run("game.startExpedition('heavenly_auction')"),false);
});

test('Дешёвый поход расходует весь дар без выдачи сдачи', () => {
    const c=hero('heavens_child');
    rebirth(c);
    c.run('game.realmIndex=3');
    assert.ok(c.run("game.startExpedition('spirit_forest')"));
    assert.equal(c.run('game.stones'),0);
    assert.equal(c.run('game.expedition.entry.credit'),10);
    assert.equal(c.run('game.bodyLegacy?.travelCredit'),undefined);
});

test('Наследие Древнего применяется к первой доступной формации и не складывается с более сильным телом', () => {
    for (const body of ['peasant','ancient_reincarnation']) {
        const c=hero('ancient_reincarnation');
        rebirth(c);
        assert.equal(c.run("game.selectFormation('qiPillar')"),false);
        assert.equal(c.run('game.bodyLegacy.firstFormation'),true);
        c.run(`game.prestige.lastBody='${body}';game.realmIndex=3;game.joinSect('jade_purity')`);
        assert.ok(c.run("game.selectFormation('qiPillar')"));
        assert.equal(c.run('game.formations.qiPillar'),body==='peasant'?1:2);
        assert.equal(c.run('game.bodyLegacy?.firstFormation'),undefined);
        c.run("game.sect.contribution=getSectRanks('jade_purity')[3].contribution;game._syncSectRank()");
        assert.ok(c.run("game.selectFormation('breakthroughAltar')"));
        assert.equal(c.run('game.formations.breakthroughAltar||0'),body==='peasant'?0:2);
    }
});

function equippedPair(c) {
    c.run(`
        const armor=game.generateArtifact('common','armor');
        armor.effects={lifespan:8};
        const sword=game.generateArtifact('rare','weapon');
        sword.effects={strength:3};
        game.addArtifact(sword); game.addArtifact(armor);
        game.equipArtifact(armor.id); game.equipArtifact(sword.id);
    `);
}

test('Приоритет открывается только у главы Озера, сохраняется после ухода и не создаёт новое место', () => {
    let c=hero('peasant',"game.joinSect('moon_lake');game.prestige.karmaUpgrades.artifactMemory=1");
    equippedPair(c);
    c.run("game.sect.contribution=getSectRanks('moon_lake').at(-2).contribution;game._syncSectRank()");
    assert.equal(c.run('game.getRebirthInheritance().equipment.canPrioritize'),false);
    c.run("game.sect.contribution=getSectRanks('moon_lake').at(-1).contribution;game._syncSectRank();game.leaveSect()");
    assert.equal(c.run('game.prestige.moonArmorPriority'),true);
    c.run('game.beginRebirth(false)');
    assert.equal(c.run('game.getRebirthInheritance().equipment.worn[0].slot'),'weapon');
    assert.equal(c.run("game.prioritizeLifeArmor('yes')"),false);
    assert.ok(c.run('game.prioritizeLifeArmor(true)'));
    c=reload(c);
    assert.equal(c.run('game.getRebirthInheritance().equipment.worn[0].slot'),'armor');
    assert.ok(c.run('game.prioritizeLifeArmor(false)'));
    assert.equal(c.run('game.getRebirthInheritance().equipment.worn[0].slot'),'weapon');
    assert.ok(c.run('game.prioritizeLifeArmor(true)'));
    rebirth(c);
    c=reload(c);
    assert.equal(c.run('game.artifacts.length'),1);
    assert.equal(c.run('game.equippedArtifacts.armor.effects.lifespan'),8);
    assert.ok(c.run('game.equippedArtifacts.armor===game.artifacts[0]'));
    assert.equal(c.run('game.prestige.moonArmorPriority'),true);
    assert.equal(c.run('game.pendingRebirth'),null);
});

test('Озеро требует надетую броню с долголетием и свободное право Памяти. Уровень Архата зависит от следующего тела', () => {
    const c=hero('peasant','game.prestige.moonArmorPriority=true;game.prestige.bodyAscensions.golden_arhat=1');
    equippedPair(c);
    assert.equal(c.run('game.getRebirthInheritance().equipment.worn.length'),0);
    assert.equal(c.run('game.getRebirthInheritance().equipment.canPrioritize'),false);
    assert.equal(c.run("game.getRebirthInheritance('golden_arhat').equipment.canPrioritize"),true);
    c.run('game.prestige.karmaUpgrades.artifactMemory=1; armor.effects={strength:3}');
    assert.equal(c.run('game.getRebirthInheritance().equipment.canPrioritize'),false);
    c.run("armor.effects={lifespan:8};game.unequipArtifact('armor')");
    assert.equal(c.run('game.getRebirthInheritance().equipment.canPrioritize'),false);
    c.run("game.equipArtifact(armor.id);game.prestige.karmaUpgrades.artifactMemory=2");
    assert.equal(c.run('game.getRebirthInheritance().equipment.canPrioritize'),false);
    assert.equal(c.run('game.getRebirthInheritance().equipment.worn.length'),2);
});

test('Старые бонусы к медитации складываются с Ци один раз и переживают перенос через Память и Кольцо', () => {
    let c = hero('wandering_warrior', `
        game.prestige.bodyAscensions.wandering_warrior = 1;
        game.prestige.karmaUpgrades.artifactMemory = 1;
        const worn = game.generateArtifact('epic', 'treasure');
        worn.effects = {qi: 5.2, statXpSpeed: 3.1};
        worn.enhance = 1;
        worn.transcend = 1;
        const spare = game.generateArtifact('epic', 'treasure');
        spare.name = 'Изобильная Печать Медитации';
        spare.effects = {stoneIncome: 9, statXpSpeed: 4.5};
        game.addArtifact(worn);
        game.addArtifact(spare);
        game.equipArtifact(worn.id);
        game.beginRebirth(false);
    `);
    for (const nextLife of [false, true]) {
        if (nextLife) rebirth(c);
        c = reload(c);
        assert.ok(c.run('game.equippedArtifacts.treasure === game.artifacts[0]'));
        assert.deepEqual(JSON.parse(c.run('JSON.stringify(game.artifacts.map(a => a.effects))')),
            [{qi: 8.3}, {stoneIncome: 9, qi: 4.5}]);
        assert.equal(c.run('game.artifacts[1].name'), 'Изобильная Печать Ци');
        assert.equal(c.run("game.getArtifactBonus('qi')"), 8.3 * 1.2 * 2);
    }
});

test('Кольцо и Память заполняют свои места разными вещами при любом приоритете брони, включая перезагрузку', () => {
    for (const armorFirst of [false,true]) {
        let c=hero('wandering_warrior',`
            game.prestige.bodyAscensions.wandering_warrior=1;
            game.prestige.karmaUpgrades.artifactMemory=1;
            game.prestige.moonArmorPriority=true;
        `);
        equippedPair(c);
        c.run("for(let i=0;i<10;i++)game.addArtifact(game.generateArtifact('uncommon','accessory'));game.beginRebirth(false)");
        assert.ok(c.run('game.prioritizeLifeArmor('+armorFirst+')'));
        const ids=c.run('const gear=game.getRebirthInheritance().equipment;[...gear.worn,...gear.ring].map(a=>a.id).join()');
        assert.equal(c.run('gear.ring.length'),10);
        assert.equal(c.run('gear.ring.some(a=>a.id===sword.id)'),armorFirst);
        c=reload(c);
        rebirth(c);
        c=reload(c);
        assert.equal(c.run('game.artifacts.map(a=>a.id).join()'),ids);
        assert.equal(c.run('new Set(game.artifacts.map(a=>a.id)).size'),11);
        assert.equal(c.run('Object.values(game.equippedArtifacts).filter(Boolean).length'),1);
        assert.equal(c.run('!!game.equippedArtifacts.armor'),armorFirst);
    }
});

test('Кольцо Воина учитывает звёзды и выбирает вещи сначала по слиянию, потом по заточке и качеству', () => {
    const c=hero('wandering_warrior',`
        for(let i=0;i<32;i++)game.addArtifact(game.generateArtifact('uncommon','accessory'));
        const fused=game.generateArtifact('common','armor');fused.transcend=1;
        const sharpened=game.generateArtifact('common','weapon');sharpened.enhance=3;
        const rare=game.generateArtifact('rare','treasure');
        for(const a of [rare,sharpened,fused])game.addArtifact(a);
    `);
    for(const level of [0,1,2,3]) {
        c.run('game.prestige.bodyAscensions.wandering_warrior='+level);
        assert.equal(c.run('game.getRebirthInheritance().equipment.ring.length'),level*10);
    }
    rebirth(c);
    assert.equal(c.run('game.artifacts.length'),30);
    assert.ok(c.run('game.artifacts[0]===fused && game.artifacts[1]===sharpened && game.artifacts[2]===rare'));
});

function assertInvalid(c, change, field) {
    assert.throws(() => c.run(`{
        const data = JSON.parse(JSON.stringify(getSaveableState()));
        ${change};
        _validateImportedSave(data);
    }`), error => error.message.includes('«'+field+'»'), change);
}

test('Импорт отклоняет несколько даров, неизвестные поля и завышенные значения', () => {
    const c=hero('peasant');
    for (const gift of [
        [], {unexpected:true}, {combatPower:0}, {combatPower:0.5}, {combatPower:21},
        {recommendation:true,travelCredit:30}, {travelCredit:31}, {firstFormation:1},
        {familiarId:'missing'}, {familiarId:'body_masters_legacy'},
        {trainingId:'iron_body'}, {trainingId:'iron_body',trainingTarget:1},
        {trainingId:'iron_body',trainingTarget:5}, {trainingId:'iron_body',trainingTarget:2.5},
        {trainingId:'body_masters_legacy',trainingTarget:3},
    ]) assertInvalid(c,'data.bodyLegacy='+JSON.stringify(gift),'bodyLegacy');
    assertInvalid(c,'data.prestige.moonArmorPriority=1','prestige.moonArmorPriority');
    assertInvalid(c,'data.prestige.hiddenTechMemory={fake:3}','prestige.hiddenTechMemory');
    assertInvalid(c,'data.flags.hiddenMemorySpent={fake:true}','flags.hiddenMemorySpent');
    assertInvalid(c,'data.flags.hiddenTraining={fake:1}','flags.hiddenTraining');
});

test('Импорт проверяет выбор брони и доступность именно изученной техники с уровнем от двух', () => {
    const c=hero('wanderer_disciple',`
        game.learnTechnique('basic_breathing');game.techLevels.basic_breathing=3;
        game.learnTechnique('iron_body');
        game.learnTechnique('body_masters_legacy');game.techLevels.body_masters_legacy=2;
        game.beginRebirth(false);
    `);
    assertInvalid(c,"data.pendingRebirth.armorFirst='true'",'pendingRebirth.armorFirst');
    for (const id of ['absent','wood_rejuvenation','iron_body','body_masters_legacy']) {
        assertInvalid(c,`data.pendingRebirth.legacyTechniqueId='${id}'`,'pendingRebirth.legacyTechniqueId');
    }
});

test('Импорт отклоняет дублированную рекомендацию и некорректную оплату похода', () => {
    const c=hero('peasant',"game.joinSect('jade_purity');game.stones=100;game.startExpedition('spirit_forest')");
    assertInvalid(c,'data.sect.recommended=true;data.bodyLegacy={recommendation:true}','sect.recommended');
    assertInvalid(c,'data.sect.recommended=1','sect.recommended');
    for(const entry of [{cost:-5,credit:0},{cost:10,credit:31},{cost:0,credit:2.5},{cost:1},null]) {
        assertInvalid(c,'data.expedition.entry='+JSON.stringify(entry),'expedition.entry');
    }
});
