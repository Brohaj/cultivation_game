'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('../../tests/test-support');
const {createTechniqueSelector,prepareHiddenSet} = require('../../tools/playtest-techniques');
const {createStrategy} = require('../../tools/playtest-strategy');
const {install} = require('./genius-model.cjs');

const hidden='hidden_hermit', genius='sect_genius';
const first='solitude_breath', second='dao_heart_mirror';

function setup({advanced=true, slots=2, sect=hidden}={}) {
    const ctx=createContext();
    const g=ctx.run("Math.random=()=>.5; game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    ctx.run('saveGame=updateUI=function(){}');
    install(ctx,{prioritySecond:true});
    Object.assign(g,{realmIndex:8, subLevel:1, years:210, birthYear:0, totalBreakthroughs:10});
    Object.assign(g.prestige,{lastBody:genius,totalRebirths:7,qualifiedRebirths:7,
        bodyLives:{[genius]:2},bodyAscensions:{[genius]:2},mirrorLessons:['moon_lake']});
    g.prestige.permanentMilestones.push('joined_sect');
    g.flags.wonCombat=true;
    g.checkMilestones();
    g.prestige.karmaUpgrades.techSlots=slots-2;
    assert.equal(g.getMaxTechSlots(),slots);
    assert.ok(g.joinSect(sect));
    const [base,extra]=g.getSectTechniques();
    function promote() {
        g.sect.contribution=2000;
        g._syncSectRank();
        assert.ok(g.hasTechnique(extra.id));
        if(sect===hidden) assert.ok(g.chooseMirror('moon_lake'));
    }
    if(advanced)promote();
    for(const id of ['void_perception','six_paths_breathing','wood_rejuvenation'])
        assert.ok(g.learnTechnique(id));
    g.daoLevel=g.getRequiredDaoLevel();
    const policy={mode:'adaptive',techniques:[],maxSlots:null,prepareHidden:true,sectDefense:true};
    const pinSect=game=>game.prestige.lastBody===genius&&game.sect?.id===sect;
    function plan(pin=pinSect) {
        const select=createTechniqueSelector(ctx,policy,{keep:true,pinSect:pin});
        const bot=createStrategy(ctx,{policy,sect,select,history:{record(){}}});
        return {select,equip:bot.equipTechniques};
    }
    function checkSlots() {
        assert.equal(new Set(g.equippedTechniques).size,g.equippedTechniques.length);
        assert.ok(g.equippedTechniques.length<=Math.min(policy.maxSlots??Infinity,g.getMaxTechSlots()));
        assert.ok(g.equippedTechniques.every(id=>g.hasTechnique(id)));
    }
    return {ctx,g,base,extra,promote,policy,plan,checkSlots};
}

test('До выдачи продвинутого свитка Гений занимает одно место школы и сохраняет свободный выбор второго',()=>{
    const {g,plan,checkSlots}=setup({advanced:false});
    assert.ok(!g.hasTechnique(second));
    const {select,equip}=plan();
    const before=JSON.stringify(g);
    const picked=select();
    assert.equal(JSON.stringify(g),before);
    assert.deepEqual([...picked.pinned],[first]);
    assert.equal(picked.chosen.length,2);
    assert.ok(picked.chosen.some(id=>id!==first&&g.hasTechnique(id)));
    equip();
    checkSlots();
    assert.equal(g.equippedTechniques.length,2);
    assert.ok(g.isTechEquipped(first)&&!g.isTechEquipped(second));
});

test('Выдача Зеркала при занятых местах не обходит минутный интервал перестановки',()=>{
    const {g,ctx,promote,plan,checkSlots}=setup({advanced:false});
    assert.equal(ctx.run('GAME_SECONDS_PER_YEAR'),5);
    assert.ok(g.unequipTechnique(first));
    const {equip}=plan();
    equip();
    assert.equal(g.equippedTechniques.length,2);
    assert.ok(g.isTechEquipped(first));
    const before=[...g.equippedTechniques];
    promote();
    assert.ok(g.hasTechnique(second)&&!g.isTechEquipped(second));
    g.years+=11;
    equip();
    assert.deepEqual([...g.equippedTechniques],before);
    assert.equal(g.getMirrorSect(),null);
    g.years++;
    equip();
    checkSlots();
    assert.ok(g.isTechEquipped(first)&&g.isTechEquipped(second));
    assert.equal(g.getMirrorSect(),'moon_lake');
});

test('После подготовки защиты Скрытой и закрепления Зеркала остаются оба свитка школы',()=>{
    const {g,ctx,plan,checkSlots}=setup();
    for(const id of ['void_perception','six_paths_breathing'])
        g.techLevels[id]=ctx.run('TECHNIQUES').find(t=>t.id===id).maxLevel;
    g.flags.hiddenRecovery={realm:9,sub:1};
    const {select,equip}=plan();
    const {chosen,reason}=select();
    assert.notEqual(reason,'age');
    assert.deepEqual(chosen,[first,second]);
    prepareHiddenSet(g,ctx.run('TECHNIQUES'),chosen);
    assert.ok(!chosen.includes(first)&&!chosen.includes(second));
    g.techXP[first]=50;
    g.techXP[second]=60;
    equip();
    checkSlots();
    assert.ok(g.isTechEquipped(first)&&g.isTechEquipped(second));
    assert.equal(g.techXP[first],50);
    assert.equal(g.techXP[second],60);
    assert.equal(g.getMirrorSect(),'moon_lake');
    assert.ok(!g.hasTechnique('moon_elixir_body'));
    assert.equal(g.getGeniusMasteryBonus(),0);
    g.flags.ascendedTechniques={[second]:true};
    assert.equal(g.getGeniusMasteryBonus(),.04);
    g.flags.ascendedTechniques[first]=true;
    assert.equal(g.getGeniusMasteryBonus(),.08);
});

test('При лимите в одно или ноль мест закрепление не добавляет слотов и не дублирует технику',()=>{
    const {policy,plan,checkSlots}=setup();
    for(const cap of [1,0]){
        policy.maxSlots=cap;
        const {select,equip}=plan();
        const {chosen}=select();
        assert.equal(chosen.length,cap);
        assert.equal(new Set(chosen).size,cap);
        equip();
        checkSlots();
    }
});

test('Свободное место учитывает угрозу смерти, не снимая техники школы',()=>{
    const {g,plan,checkSlots}=setup({slots:3});
    g.years=g.maxAge()-5;
    const {select,equip}=plan();
    const {chosen,reason}=select();
    assert.equal(reason,'age');
    assert.deepEqual(chosen,[first,second,'wood_rejuvenation']);
    equip();
    checkSlots();
    assert.ok(g.isTechEquipped(first)&&g.isTechEquipped(second)&&g.isTechEquipped('wood_rejuvenation'));
});

test('Обычный подбор сохраняет прежний выбор. В другом теле условие удержания отключено',()=>{
    const {ctx,g,plan,policy}=setup();
    const normal=createTechniqueSelector(ctx,policy,{keep:true});
    const {select}=plan();
    assert.deepEqual(plan(null).select(),normal());
    assert.equal(normal().pinned,undefined);
    assert.ok(!normal().chosen.includes(first)||!normal().chosen.includes(second));
    assert.deepEqual([...select().pinned],[first,second]);
    g.prestige.lastBody='peasant';
    assert.deepEqual(select(),normal());
});
test('У Алого Пламени боевой свиток со стороны не вытесняет собственные техники перед броском',()=>{
    const {g,base,extra,plan,checkSlots}=setup({sect:'crimson_flame'});
    assert.ok(g.learnTechnique('thunder_fist'));
    g.techLevels.thunder_fist=10;
    g.flags.demonFailsafeUsed=true;
    g.qi=g.qiNeeded();
    assert.ok(g.canBreakthrough());
    plan(null).equip();
    assert.ok(g.isTechEquipped('thunder_fist')&&!g.isTechEquipped(base.id));
    plan().equip();
    checkSlots();
    assert.ok(g.isTechEquipped(base.id)&&g.isTechEquipped(extra.id));
});
