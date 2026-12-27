const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

const ageAt71 = 5425 + (9625 - 5425) / 4;
const ageAt94 = 34125;
const ageAfterDevour = Math.floor(ageAt94 * .75);

function hero() {
    const ctx = createContext();
    const g = ctx.run(`
        game.reset();
        const start = () => {
            game.selectSpiritualRoot('common'); game.stop();
            Object.assign(game, { realmIndex:9, subLevel:4, years:game.birthYear + 300,
                strength:22, spirit:18, luck:12 });
            game.prestige.totalRebirths = Math.max(3, game.prestige.totalRebirths);
            game.prestige.qualifiedRebirths = Math.max(3, game.prestige.qualifiedRebirths);
            game.prestige.karma=100;
            game.milestones.push('win_combat', 'ten_breakthroughs');
        };
        const join = id => {
            if (!game.joinSect(id)) throw new Error('Вступление в ' + id);
            game.sect.contribution=getSectRanks(id)[2].contribution;
            game._syncSectRank();
        };
        const snapshot = () => JSON.parse(JSON.stringify(getSaveableState()));
        const reload = () => {
            const s=snapshot(); _validateImportedSave(s); applyLoadedState(s); game.stop();
        };
        const master = () => {
            game.prestige.karmaUpgrades.techSlots=3;
            for(const id of ['basic_breathing','thunder_fist','stone_meditation']) game.learnTechnique(id);
            for(const id of game.equippedTechniques) game.techLevels[id]=TECHNIQUES.find(t=>t.id===id).maxLevel;
        };
        start(); game;
    `);
    return {g, run:ctx.run};
}

function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}

test('Скрытая учитывает только чужие рекорды, переключает скорость внутри тика и не открывает прорыв раньше времени', () => {
    const {g,run} = hero();
    run(`join('hidden_hermit');game.daoMemoryRecords.hidden_hermit=28;
        game.prestige.daoLevels={jade_purity:11,moon_lake:6,hidden_hermit:28}`);
    assert.equal(g.getHiddenDaoLimit(),11);
    g.daoLevel=10;
    const base=g.getDaoTrainingPerYear(false);
    near(g.getDaoTrainingPerYear(),base*3);
    g.daoProgress=g.daoNeeded()-base*3/50;
    near(g.getDaoTrainingGain(1/25),base*4/50);
    g.daoLevel=11;
    near(g.getDaoTrainingPerYear(),base);
    g.qi=g.qiNeeded();
    assert.equal(g.breakthrough().result,'blocked');
    g.prestige.daoLevels.jade_purity=4;
    g.daoLevel=6;
    near(g.getDaoTrainingPerYear(),base*1.5);
    g.daoLevel=0;
    near(g.getDaoTrainingPerYear(),base*3);
    assert.equal(g.addDaoProgress(10),10);
});

test('Рекорды 12 и 20 влияют на расчёты только в Скрытой, включая пилюли и условный риск', () => {
    const {g,run} = hero();
    run("join('hidden_hermit')");
    g.strength=100;
    g.daoLevel=28;
    for (const [level,bonus] of [[11,0],[12,1],[19,1],[20,2]]) {
        run(`for (const id of Object.keys(MIRROR_PATHS)) game.prestige.daoLevels[id]=${level}`);
        near(g.getSectBonus('qi'),.2+bonus*.1);
        assert.equal(g.getCombatPower(),Math.floor(100*(1+bonus*.15)));
        assert.equal(g.getPillQi(1),Math.floor(500*(1+bonus*.15)));
        near(g.getDemonProtection(),bonus*.05);
        near(g.getEffectiveDemonChance(),g.getDemonChance()-bonus*.05);
    }
    g.leaveSect();
    near(g.getDemonProtection(),0);
    near(g.getSectBonus('qi'),0);
    assert.equal(g.getPillQi(1),500);
});

test('Отражение требует реального обучения в прежней жизни, ранга и одного активного места', () => {
    const {g,run} = hero();
    run("join('jade_purity');game.leaveSect();join('hidden_hermit');reload()");
    assert.equal(g.getMirrorChoices().length,0);
    assert.equal(g.chooseMirror('jade_purity'),false);
    run("game.reset(true);start();game.joinSect('hidden_hermit')");
    assert.equal(g.chooseMirror('jade_purity'),false);
    run("game.sect.contribution=1350;game._syncSectRank()");
    assert.deepEqual([...g.getMirrorChoices()],['jade_purity']);
    assert.equal(g.chooseMirror('moon_lake'),false);
    assert.equal(g.chooseMirror('jade_purity'),true);
    assert.equal(g.getMirrorSect(),'jade_purity');
    assert.equal(g.hasTechnique('jade_barrier'),false);
    assert.equal(g.equippedTechniques.length,2);
    assert.equal(g.getTechBonus('techXpSpeed'),0);
    g.techLevels.dao_heart_mirror=10;
    near(g.getTechBonus('qiRetention'),.02*5*1.8*.9);
    assert.equal(g.unequipTechnique('dao_heart_mirror'),true);
    assert.equal(g.getMirrorSect(),null);
    near(g.getTechBonus('qiRetention'),0);
    run('reload()');
    assert.ok(g.equipTechnique('dao_heart_mirror'));
    assert.equal(g.chooseMirror('jade_purity'),false);
    assert.equal(g.getMirrorSect(),'jade_purity');
    assert.ok(g.leaveSect());
    run('reload()');
    assert.equal(g.joinSect('hidden_hermit'),false);
    assert.equal(g.getMirrorSect(),null);
    run('game.reset(true);start();join("hidden_hermit")');
    assert.equal(g.getMirrorSect(),null);
    assert.equal(g.chooseMirror('jade_purity'),true);
});

test('Зеркало использует уровень, качество и Ветер, отражает все четыре школы и не изменяет каталог', () => {
    for (const [school,key,effect] of [['moon_lake','lifespan',.04*1.8],['jade_purity','qiRetention',.02*1.8],
        ['crimson_flame','strength',.03*2.75],['abyss_cult','combatPower',.06*2.75]]) {
        const {g,run}=hero();
        run(`game.prestige.mirrorLessons=['${school}'];join('hidden_hermit');game.spiritualRoot.elements=['wind']`);
        g.techLevels.dao_heart_mirror=3;
        const old=g.getTechBonus('techXpSpeed');
        assert.ok(old>0);
        const text=run('_mirrorChoicePanel()');
        assert.match(text,/90% силы/);
        assert.ok(text.includes(g.getMirrorTechnique(school).name));
        near(g.getTechBonus('techXpSpeed'),old);
        assert.ok(g.chooseMirror(school));
        near(g.getTechBonus(key),effect*3*.9*1.25);
        assert.equal(g.getTechBonus('techXpSpeed'),0);
        assert.ok(run(`modifierSources('technique','${key}').some(t=>t.label==='Зеркало Сердца Дао')`));
        assert.equal(run('SECT_TECHNIQUES.dao_heart_mirror.effects.techXpSpeed'),.03);
        if (school==='moon_lake') {
            assert.equal(g.getMoonRecipe('return').available,true);
            assert.equal(g.getMoonRecipe('soul').available,false);
            assert.ok(g.getMaxAgeAfterLeavingSect()<g.maxAge());
        } else if (school==='crimson_flame') {
            const battle=g.getFlameBattle();
            assert.equal(battle.enabled,true);
            g.unequipTechnique('dao_heart_mirror');
            near(battle.chance,g.getFlameBattle().chance*.75);
        } else if (school==='jade_purity') {
            assert.equal(g.getJadeSeal().cost,15);
        }
    }
});

test('Три освоенные техники снимают ступень отката до расчётов характеристик, возраста и Дао', () => {
    const {g,run}=hero();
    run(`join('hidden_hermit');master();game.daoLevel=28;game.daoProgress=111;
        game.unequipTechnique('thunder_fist');game.unequipTechnique('basic_breathing')`);
    assert.equal(g.getHiddenMastery(),3);
    const preview=g.getDemonSetback();
    assert.equal(preview.lost,2);
    assert.equal(preview.realmIndex,7);
    assert.equal(preview.daoLoss,1);
    assert.equal(preview.maxAge,ageAt71);
    assert.equal(preview.strength,19);
    assert.equal(g.flags.hiddenRecovery,undefined);
    assert.equal(g.getHiddenRealmLoss(1),1);
    assert.equal(g.getHiddenRealmLoss(0),0);
    g.unequipTechnique('stone_meditation');
    assert.equal(g.getDemonSetback().lost,3);
    g.equipTechnique('stone_meditation');
    g._applyDemonSetback();
    assert.equal(g.realmIndex,7);
    assert.equal(g.subLevel,1);
    assert.equal(g.daoLevel,27);
    assert.equal(g.daoProgress,0);
    assert.equal(g.maxAge(),preview.maxAge);
    assert.equal(g.strength,preview.strength);
    near(g.getSectBonus('qi'),.5);
    assert.equal(g.getDemonSetback().lost,1);
});

test('Защита пяти техник выдерживает загрузку после падения ранга. Дао сохраняется и при повторном откате', () => {
    const {g,run}=hero();
    run(`game.prestige.mirrorLessons=['moon_lake'];join('hidden_hermit');game.chooseMirror('moon_lake');
        master();game.daoLevel=28;game.daoProgress=111;`);
    const oldAge=g.maxAge();
    const before=g.getSectBonus('qi');
    assert.equal(g.getHiddenMastery(),5);
    const preview=g.getDemonSetback();
    assert.equal(preview.strength,20);
    assert.equal(preview.daoLoss,0);
    assert.equal(preview.maxAge,oldAge);
    assert.equal(g.flags.hiddenGuardUsed,undefined);
    g._applyDemonSetback();
    assert.equal(g.realmIndex,7);
    assert.equal(g.maxAge(),oldAge);
    assert.equal(g.daoLevel,28);
    assert.equal(g.daoProgress,0);
    near(g.getSectBonus('qi'),before+.5);
    assert.ok(g.getMaxAgeAfterLeavingSect()<oldAge);
    run('reload()');
    assert.equal(g.getHiddenMastery(),5);
    assert.equal(g.getMirrorSect(),'moon_lake');
    near(g.getTechBonus('lifespan'),.04*10*1.8*.9);
    assert.equal(g.maxAge(),oldAge);
    assert.equal(g.getDemonSetback().daoLoss,0);
    run('game.realmIndex=9;game.subLevel=3;game.qi=game.qiNeeded();Math.random=()=>0');
    assert.equal(g.breakthrough().result,'success');
    assert.equal(g.flags.hiddenRecovery,undefined);
    near(g.getSectBonus('qi'),before);
    assert.ok(g.getDemonSetback().maxAge<oldAge);
    assert.equal(g.getDemonSetback().daoLoss,0);
    assert.equal(g.getDemonSetback().hiddenGuard,undefined);
    g._applyDemonSetback();
    assert.equal(g.daoLevel,28);
    assert.ok(g.maxAge()<oldAge);
});

test('Четыре техники смягчают потери, Весна IV с пятью не тратит защиту школы', () => {
    const {g,run}=hero();
    run(`join('hidden_hermit');master();game.daoLevel=28;game.unequipTechnique('thunder_fist')`);
    const fall=g.getDemonSetback();
    assert.equal(fall.daoLoss,0);
    assert.equal(fall.strength,20);
    assert.ok(fall.maxAge<g.maxAge());
    run(`game.equipTechnique('thunder_fist');for(const id of ['home','lake','gift','herd','memory','open','breath']) game._markSpring(id)`);
    const oldAge=g.maxAge();
    g._applyDemonSetback();
    assert.equal(g.flags.hiddenGuardUsed,undefined);
    assert.equal(g.maxAge(),oldAge);
    assert.equal(g.realmIndex,9);
    assert.equal(g.subLevel,1);
    near(g.getSectBonus('qi'),.7);
    g.leaveSect();
    assert.equal(g.flags.hiddenRecovery,undefined);
});

test('Четыре техники сохраняют уровни Дао при каждом откате, но остаток шкалы обнуляется', () => {
    const {g,run}=hero();
    run(`join('hidden_hermit');master();game.daoLevel=28;game.unequipTechnique('thunder_fist')`);
    for (let i=0;i<2;i++) {
        g.realmIndex=9;
        g.subLevel=4;
        g.daoProgress=100;
        g._applyDemonSetback();
        assert.equal(g.realmIndex,7);
        assert.equal(g.daoLevel,28);
        assert.equal(g.daoProgress,0);
        assert.equal(g.maxAge(),ageAt71);
        assert.equal(g.flags.hiddenGuardUsed,undefined);
    }
    g.equipTechnique('thunder_fist');
    assert.equal(g.getDemonSetback().hiddenGuard,true);
});

test('Вознесение за эссенцию сохраняет мастерство после сброса уровня, пока техника изучена и активна', () => {
    const {g,run}=hero();
    run(`join('hidden_hermit');master();game.daoLevel=28;game.daoEssence=2000`);
    assert.equal(g.ascendTechnique('dao_heart_mirror'),true);
    assert.equal(g.techLevels.dao_heart_mirror,1);
    assert.equal(g.getHiddenMastery(),5);
    assert.match(run("formatTechEffects(SECT_TECHNIQUES.dao_heart_mirror,1)"),/Освоена для Пути Свободы/);
    assert.equal(g.getDemonSetback().hiddenGuard,true);
    assert.equal(g.unequipTechnique('dao_heart_mirror'),true);
    assert.equal(g.getHiddenMastery(),4);
    assert.doesNotMatch(run("formatTechEffects(SECT_TECHNIQUES.dao_heart_mirror,1)"),/Освоена для Пути Свободы/);
    assert.equal(g.getDemonSetback().hiddenGuard,undefined);
    run('reload()');
    assert.equal(g.getHiddenMastery(),4);
    assert.equal(g.equipTechnique('dao_heart_mirror'),true);
    assert.equal(g.getHiddenMastery(),5);
    g._applyDemonSetback();
    near(g.getSectBonus('qi'),.7);
    assert.equal(g.unequipTechnique('dao_heart_mirror'),true);
    near(g.getSectBonus('qi'),.6);
    assert.equal(g.leaveSect(),true);
    assert.equal(g.flags.ascendedTechniques.dao_heart_mirror,undefined);
    run("game.realmIndex=9;reload()");
    assert.equal(g.joinSect('hidden_hermit'),false);
    assert.equal(g.getHiddenMastery(),0);
    assert.equal(g.hasTechnique('dao_heart_mirror'),false);
    run(`game.reset(true);start();join('hidden_hermit');
        for(const id of ['basic_breathing','thunder_fist','stone_meditation']) {
            game.learnTechnique(id);
            game.techLevels[id]=TECHNIQUES.find(t=>t.id===id).maxLevel;
        }`);
    assert.equal(g.getHiddenMastery(),3);
    assert.equal(g.techLevels.dao_heart_mirror,1);
});

test('Шестая активная техника не поднимает защиту выше пяти освоенных техник', () => {
    const {g,run}=hero();
    run(`join('hidden_hermit');master();game.daoLevel=28;game.prestige.karmaUpgrades.techSlots=4;
        game.learnTechnique('iron_body');game.techLevels.iron_body=8;`);
    assert.equal(g.equippedTechniques.length,6);
    assert.equal(g.getHiddenMastery(),5);
    assert.equal(g.getDemonSetback().strength,20);
    g._applyDemonSetback();
    near(g.getSectBonus('qi'),.7);
    g.leaveSect();
    assert.equal(g.getHiddenMastery(),0);
    assert.equal(g.getHiddenRealmLoss(3),3);
});

test('Качество из Книги не даёт мастерства. Вознесение до вступления работает только в этой жизни', () => {
    const {g,run}=hero();
    run(`game.prestige.karmaUpgrades.pastLifeBook=2;game.learnStartingTechnique();
        game.techLevels.basic_breathing=5;game.daoEssence=50`);
    assert.ok(g.ascendTechnique('basic_breathing'));
    g.beginRebirth(false);
    assert.ok(g.chooseInheritedTechnique('basic_breathing','peasant'));
    assert.ok(g.rebirth('peasant',false));
    run("start();game.learnStartingTechnique();reload();join('hidden_hermit')");
    assert.equal(g._getAscendedTiers().basic_breathing,'uncommon');
    assert.equal(g.getHiddenMastery(),0);
    assert.ok(g.leaveSect());
    assert.equal(g.joinSect('hidden_hermit'),false);
    run("game.reset(true);start();game.learnStartingTechnique()");
    assert.equal(g._getAscendedTiers().basic_breathing,undefined);
    g.techLevels.basic_breathing=5;
    g.daoEssence=49;
    assert.equal(g.ascendTechnique('basic_breathing'),false);
    assert.equal(g.flags.ascendedTechniques,undefined);
    g.daoEssence=50;
    assert.equal(g.ascendTechnique('basic_breathing'),true);
    run("join('hidden_hermit');reload()");
    assert.equal(g.getHiddenMastery(),1);
    for (const bad of ["s.flags.ascendedTechniques={not_real:true}", "s.flags.ascendedTechniques.basic_breathing=1",
        "s.techniques=[]","s.techAscendedTiers={}"]) {
        assert.throws(()=>run(`{const s=snapshot();${bad};_validateImportedSave(s)}`),/Некорректное поле/);
    }
    run("game.reset(true);start();game.learnStartingTechnique();join('hidden_hermit')");
    assert.equal(g.getHiddenMastery(),0);
    assert.equal(g.flags.ascendedTechniques,undefined);
});

test('Ожидающий решения демон не даёт снять Зеркало, импорт требует активную технику в пределах слотов', () => {
    const {g,run}=hero();
    run(`game.prestige.mirrorLessons=['abyss_cult'];join('hidden_hermit');game.chooseMirror('abyss_cult');
        game.flags.demonFailsafeUsed=true;game.daoLevel=28;game.qi=game.qiNeeded();
        const rolls=[.999,0];Math.random=()=>rolls.shift()??0;`);
    assert.equal(g.breakthrough().result,'abyssChoice');
    assert.equal(g.unequipTechnique('dao_heart_mirror'),false);
    assert.equal(g.leaveSect(),false);
    run('reload()');
    for(const bad of ['s.techniques=[]','s.equippedTechniques=[]',"s.equippedTechniques.unshift('stone_meditation')",
        "s.prestige.mirrorLessons=['hidden_hermit']","s.flags.mirrorChoice='moon_lake'"]) {
        assert.throws(()=>run(`{const s=snapshot();${bad};_validateImportedSave(s)}`),/Некорректное поле/);
    }
    assert.equal(g.resolveAbyssChoice('accepted'),false);
    assert.equal(g.resolveAbyssChoice('devoured'),true);
    assert.equal(g.getDevourBonus(),.15);
    assert.equal(g.unequipTechnique('dao_heart_mirror'),true);
    assert.equal(g.maxAge(),ageAfterDevour);
});

test('Зеркальное поглощение уменьшает и сохранённый предел жизни, восстановление не обходит цену', () => {
    const {g,run}=hero();
    run(`game.prestige.mirrorLessons=['abyss_cult'];join('hidden_hermit');master();
        game.flags.demonFailsafeUsed=true;game.daoLevel=28;`);
    assert.ok(run("breakthroughTipRows('tip-failure').some(row=>row.label==='Пять освоенных техник')"));
    g._applyDemonSetback();
    assert.equal(g.maxAge(),ageAt94);
    g.chooseMirror('abyss_cult');
    run('const rolls=[.999,0];Math.random=()=>rolls.shift()??0;game.qi=game.qiNeeded()');
    assert.equal(g.breakthrough().result,'abyssChoice');
    assert.equal(g.resolveAbyssChoice('devoured'),true);
    assert.equal(g.getHiddenAgeFloor(),ageAfterDevour);
    assert.equal(g.maxAge(),ageAfterDevour);
    run('reload()');
    assert.equal(g.maxAge(),ageAfterDevour);
});
