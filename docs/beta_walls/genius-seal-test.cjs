'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createContext}=require('../../tests/test-support');
const {createTechniqueSelector}=require('../../tools/playtest-techniques');
const {createStrategy}=require('../../tools/playtest-strategy');
const {install}=require('./genius-model.cjs');
const sealPlan=require('./genius-seal.cjs');

const hidden='hidden_hermit',seal='body_sect_prodigy';
const breath='solitude_breath',mirror='dao_heart_mirror';
const pair=[breath,mirror];

function setup(stars=2,hybrid=false) {
    const ctx=createContext();
    const g=ctx.run("Math.random=()=>.5; game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    ctx.run('saveGame=updateUI=function(){}');
    install(ctx,{prioritySecond:true});
    Object.assign(g,{realmIndex:8,subLevel:1,years:210,birthYear:0,totalBreakthroughs:10});
    Object.assign(g.prestige,{lastBody:'sect_genius',totalRebirths:7,qualifiedRebirths:7,
        bodyLives:{sect_genius:stars},bodyAscensions:{sect_genius:stars},mirrorLessons:['moon_lake']});
    g.prestige.permanentMilestones.push('joined_sect');
    g.flags.wonCombat=true;
    g.checkMilestones();
    g.prestige.karmaUpgrades.techSlots=2;
    assert.equal(g.getMaxTechSlots(),4);
    for(const id of [seal,'void_perception','six_paths_breathing','wood_rejuvenation','thunder_fist'])
        assert.ok(g.learnTechnique(id));
    g.daoLevel=g.getRequiredDaoLevel();
    const meta={};
    const hold2=game=>game.prestige.lastBody==='sect_genius'&&game.sect?.id===hidden&&
        game.getBodyAscensionLevel('sect_genius')>=2;
    const pinSect=sealPlan(meta,hybrid?hold2:null);
    const policy={mode:'adaptive',techniques:[],prepareHidden:true,sectDefense:true};
    const normal=createTechniqueSelector(ctx,policy,{keep:true});
    const select=createTechniqueSelector(ctx,policy,{keep:true,pinSect});
    const {equipTechniques:equip}=createStrategy(ctx,{policy,sect:hidden,select,history:{record(){}}});
    function promote() {
        assert.ok(!g.hasTechnique(mirror));
        g.sect.contribution=2000;
        g._syncSectRank();
        assert.ok(g.hasTechnique(mirror));
    }
    function master(...ids) {
        const catalog=ctx.run('TECHNIQUES');
        for(const id of ids)g.techLevels[id]=catalog.find(t=>t.id===id).maxLevel;
    }
    return {g,ctx,meta,select,normal,promote,master,equip};
}

test('Гений удерживает Печать до выдачи Зеркала даже без выбранного отражения',()=>{
    const {g,select,normal,promote,equip}=setup();
    assert.deepEqual(select().pinned,[seal]);
    assert.ok(g.joinSect(hidden));
    assert.ok(g.unequipTechnique(seal));
    assert.ok(g.equipTechnique(breath));
    assert.deepEqual(select().pinned,[seal]);
    equip();
    assert.ok(g.isTechEquipped(seal));
    assert.equal(g.equippedTechniques.length,4);
    promote();
    assert.ok(!g.flags.mirrorChoice&&!g.isTechEquipped(mirror));
    assert.deepEqual(select(),normal());
    assert.ok(g.chooseMirror('moon_lake'));
    assert.deepEqual(select(),normal());
});

test('Для пары нужны четыре активных освоенных техники, включая ранее вознесённую',()=>{
    const {g,select,normal,promote,master,equip}=setup();
    assert.ok(g.joinSect(hidden));
    promote();
    assert.ok(g.chooseMirror('moon_lake'));
    master(...g.equippedTechniques.slice(1),breath,mirror);
    assert.equal(g.getHiddenMastery(),3);
    assert.deepEqual(select(),normal());
    g.flags.ascendedTechniques={[seal]:true};
    assert.equal(g.getHiddenMastery(),4);
    assert.deepEqual(select().pinned,pair);
    equip();
    assert.ok(pair.every(id=>g.isTechEquipped(id)));
    assert.equal(g.getGeniusMasteryBonus(),.08);
    assert.equal(g.getMirrorSect(),'moon_lake');
    assert.equal(g.equippedTechniques.length,4);
});

test('Порог до Зеркала запоминается до конца жизни даже при снижении мастерства',()=>{
    const {g,select,normal,promote,master,equip}=setup(0);
    assert.ok(g.joinSect(hidden));
    master(...g.equippedTechniques);
    assert.equal(g.getHiddenMastery(),4);
    assert.deepEqual(select().pinned,[seal]);
    assert.ok(g.unequipTechnique('void_perception'));
    assert.ok(g.equipTechnique(breath));
    assert.equal(g.getHiddenMastery(),3);
    promote();
    assert.deepEqual(select().pinned,pair);
    equip();
    assert.ok(pair.every(id=>g.isTechEquipped(id)));
    assert.ok(g.getHiddenMastery()<4);
    assert.deepEqual(select().pinned,pair);
    assert.equal(g.getGeniusMasteryBonus(),0);
    g.prestige.totalRebirths++;
    assert.deepEqual(select(),normal());
});

test('При выдаче Зеркала закрепление ждёт 60 секунд с предыдущей перестановки',()=>{
    const {g,ctx,master,promote,equip}=setup();
    assert.equal(ctx.run('GAME_SECONDS_PER_YEAR'),5);
    assert.ok(g.joinSect(hidden));
    assert.ok(g.unequipTechnique(seal));
    equip();
    const before=[...g.equippedTechniques];
    assert.ok(g.isTechEquipped(seal));
    assert.equal(before.length,4);
    master(...before);
    promote();
    assert.equal(g.getHiddenMastery(),4);
    assert.ok(!g.isTechEquipped(mirror));
    g.years+=11;
    equip();
    assert.deepEqual([...g.equippedTechniques],before);
    g.years++;
    equip();
    assert.ok(pair.every(id=>g.isTechEquipped(id)));
    assert.equal(g.equippedTechniques.length,4);
});

test('При выдаче Зеркала сразу на III звезде приоритета Печати уже нет',()=>{
    const {g,select,normal,master}=setup(3);
    assert.ok(g.joinSect(hidden));
    assert.ok(g.hasTechnique(mirror));
    assert.deepEqual(select(),normal());
    master(...g.equippedTechniques);
    assert.deepEqual(select().pinned,pair);
    g.prestige.lastBody='peasant';
    assert.deepEqual(select(),normal());
});

test('В другой секте Печать не закрепляется',()=>{
    const {g,select,normal}=setup();
    assert.ok(g.joinSect('jade_purity'));
    assert.deepEqual(select(),normal());
});

test('Гибрид закрепляет Печать и затем пару при четырёх освоенных только в первую жизнь Гением',()=>{
    const {g,meta,select,normal,promote,master}=setup(0,true);
    meta.receivedLife=g.prestige.totalRebirths+1;
    assert.ok(g.joinSect(hidden));
    assert.deepEqual(select().pinned,[seal]);
    promote();
    assert.deepEqual(select(),normal());
    master(...g.equippedTechniques);
    assert.deepEqual(select().pinned,pair);
    g.prestige.totalRebirths++;
    assert.deepEqual(select(),normal());
    assert.deepEqual(Object.keys(meta.sealLog),[String(meta.receivedLife)]);
});

test('Гибрид при повторах с нулём и I звездой свободен, со II удерживает каждый выданный свиток',()=>{
    const {g,meta,select,normal,promote,equip}=setup(0,true);
    meta.receivedLife=g.prestige.totalRebirths;
    assert.ok(g.joinSect(hidden));
    assert.deepEqual(select(),normal());
    g.prestige.totalRebirths++;
    g.prestige.bodyAscensions.sect_genius=1;
    assert.deepEqual(select(),normal());
    g.prestige.totalRebirths++;
    g.prestige.bodyAscensions.sect_genius=2;
    assert.deepEqual(select().pinned,[breath]);
    promote();
    assert.equal(g.getHiddenMastery(),0);
    assert.deepEqual(select().pinned,pair);
    equip();
    assert.ok(pair.every(id=>g.isTechEquipped(id)));
    assert.deepEqual(meta.sealLog,{});
});
