'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('../../tests/test-support');
const {measureInput} = require('../../tools/playtest-input');
const install = require('./karma-respec.cjs');

function setup(level=2,route='cult') {
    const ctx = createContext();
    ctx.run('renderFormations=renderSects=saveGame=function(){}');
    const g = ctx.run('game');
    const state = {life:{},route,meta:{}};
    Object.assign(g,{realmIndex:5,subLevel:1,daoLevel:8,stones:50000,years:200,birthYear:100,
        sect:{id:'abyss_cult',rank:1,contribution:0}});
    Object.assign(g.prestige,{lastBody:'wandering_warrior',totalRebirths:3,
        karmaUpgrades:{formationRespec:level},unlockedFormations:ctx.run('CULT_FORMATIONS.map(t=>t.id)')});
    const bot = install(ctx,state);
    return {ctx,g,state,bot};
}

test('Зачёт основан на реальных платежах с учётом скидки, бесплатных уровней и округления',()=>{
    const {g,state} = setup();
    g.prestige.lastBody='merchant_son';
    g.bodyLegacy={firstFormation:true};
    assert.ok(g.selectFormation('qiPillar'));
    assert.equal(g.formations.qiPillar,1);
    g.daoLevel=20;
    const before = g.stones;
    for (let i=1;i<20;i++) assert.ok(g.buyFormation('qiPillar'));
    assert.ok(!g.buyFormation('qiPillar'));
    const paid = before-g.stones;
    const left = g.stones;
    const other = g.getFormationUpgradeCost('bodyPagoda');
    assert.ok(g.replaceFormation('qiPillar','wardCircle'));
    assert.equal(g.stones,left);
    assert.equal(state.life.formationSpent,paid);
    const credit = Math.floor(paid/2);
    assert.equal(state.life.formationCredit,credit);
    assert.equal(state.life.formationUsed,0);
    assert.equal(g.getFormationUpgradeCost('bodyPagoda'),other);
    assert.ok(!g.replaceFormation('wardCircle','bodyPagoda'));
    const start = g.stones;
    for(let i=0;i<16;i++) assert.ok(g.buyFormation('wardCircle'));
    assert.ok(!g.buyFormation('wardCircle'));
    assert.equal(state.life.formationUsed,credit);
    assert.equal(state.life.formationNewSpent,start-g.stones);
    assert.equal(start-g.stones+credit,8790*.8);
});

test('Дао, остаток скидки, другой чертёж, нехватка камней и смена жизни',()=>{
    const {g,state} = setup();
    g.selectFormation('bodyPagoda');
    g.selectFormation('qiPillar');
    for(let i=0;i<3;i++) g.buyFormation('bodyPagoda');
    assert.ok(g.replaceFormation('bodyPagoda','wardCircle'));
    assert.equal(state.life.formationCredit,195);
    const row=state.life;
    g.stones=0; g.daoLevel=0;
    assert.equal(g.buyFormation('wardCircle'),false);
    assert.equal(row.formationUsed,0);
    g.daoLevel=2;
    assert.equal(g.buyFormation('qiPillar'),false);
    assert.ok(g.buyFormation('wardCircle'));
    assert.equal(row.formationUsed,80);
    assert.equal(g.getFormationUpgradeCost('wardCircle'),15);
    assert.equal(g.buyFormation('wardCircle'),false);
    assert.equal(row.formationUsed,80);
    g.stones=15;
    assert.ok(g.buyFormation('wardCircle'));
    assert.equal(g.stones,0);
    assert.equal(row.formationUsed,195);
    assert.equal(row.formationNewSpent,15);
    assert.equal(g.getFormationUpgradeCost('wardCircle'),180);
    state.life={}; g.reset(true);
    assert.equal(g.getFormationUpgradeCost('wardCircle'),80);
    assert.equal(state.life.formationUsed,0);
    assert.equal(row.formationUsed,195);
});

test('Первый уровень разрешает единственную замену с нулевым зачётом, без покупки замена недоступна',()=>{
    for (const level of [0,1]) {
        const {g,state} = setup(level);
        g.selectFormation('bodyPagoda'); g.buyFormation('bodyPagoda');
        const old=g.stones;
        assert.equal(g.replaceFormation('bodyPagoda','wardCircle'),!!level);
        assert.equal(g.stones,old);
        assert.equal(g.getFormationUpgradeCost('wardCircle'),80);
        assert.equal(state.life.formationCredit,0);
        assert.equal(state.life.formationFrom,level?'bodyPagoda':'');
        assert.equal(g.replaceFormation('wardCircle','qiPillar'),false);
    }
});

test('Не выдаёт скидку после запрещённой замены или на бесплатный первый уровень',()=>{
    const {g,state}=setup();
    g.bodyLegacy={firstFormation:true};
    g.selectFormation('qiPillar');
    g.prestige.unlockedFormations=['qiPillar','wardCircle'];
    assert.equal(g.replaceFormation('qiPillar','bladeArena'),false);
    g.pendingRebirth={};
    assert.equal(g.replaceFormation('qiPillar','wardCircle'),false);
    assert.equal(state.life.formationFrom,'');
    g.pendingRebirth=null;
    assert.ok(g.replaceFormation('qiPillar','wardCircle'));
    assert.equal(state.life.formationCredit,0);
    assert.equal(g.getFormationUpgradeCost('wardCircle'),80);
});

test('Время учитывается при выборе, замене и оплате каждого уровня, даже если жизнь прервалась на клике',()=>{
    const {g,state,bot} = setup();
    g.tickTimer=1; g._paused=false;
    let seconds=0;
    g.prestige.unlockedFormations=g.prestige.unlockedFormations.filter(id=>id!=='wardCircle');
    const input=measureInput(g,1,()=>{
        seconds++;
        if (g.flags.formationRespecUsed) throw new Error('смена года');
    });
    for (let i=0;i<3;i++) input.play(bot.act);
    assert.equal(g.formations.absorptionAltar,3);
    g.prestige.unlockedFormations.push('wardCircle');
    g.realmIndex=8;
    assert.throws(()=>input.play(bot.act),/смена года/);
    assert.equal(state.life.formationTo,'wardCircle');
    assert.equal(state.life.formationFrom,'absorptionAltar');
    assert.equal(state.life.formationCredit,247);
    assert.equal(state.life.formationUsed,0);
    assert.equal(input.stats.byAction.replaceFormation,1);
    assert.equal(input.stats.byAction.buyFormation,3);
    assert.equal(seconds,7);
    assert.throws(()=>input.play(()=>g.buyFormation('wardCircle')),/смена года/);
    assert.equal(state.life.formationUsed,80);
    assert.equal(input.stats.byAction.buyFormation,4);
});

test('Без подмены подготовки, при свободном четвёртом месте или уже готовой защите',()=>{
    for (const route of ['spring','fortune','lakeFlame','lakeCult','smith','mirror','other']) {
        const {g,bot}=setup(2,route);
        g.prestige.totalRebirths=1;
        bot.act();
        assert.equal(g.selectedFormations.length,0);
    }
    const {g,bot,state}=setup();
    g.prestige.karmaUpgrades.formationSlot=1;
    bot.act();
    assert.equal(g.selectedFormations.length,0);
    delete g.prestige.karmaUpgrades.formationSlot;
    g.selectFormation('wardCircle');
    bot.act();
    assert.equal(g.selectedFormations.length,1);
    assert.equal(state.life.formationTo,'');
});

test('Бот меняет занятую формацию ради доступной дуэли, Круга или походов за Дао',()=>{
    for (const [route,school,from,to] of [
        ['flame','crimson_flame','bodyPagoda','bladeArena'],
        ['smith','crimson_flame','bodyPagoda','bladeArena'],
        ['lakeFlame','crimson_flame','wisdomLibrary','bladeArena'],
        ['lakeCult','abyss_cult','wisdomLibrary','wardCircle'],
        ['mirror','hidden_hermit','wisdomLibrary','realmGate'],
    ]) {
        const {g,state,bot}=setup(2,route);
        state.meta={smithTransfer:4,receivedLife:4};
        g.sect.id='jade_purity';
        bot.act();
        assert.equal(g.formations[from],1);
        g.sect.id=school;
        g.realmIndex=8;
        g.daoLevel=5;
        if (to==='bladeArena') {
            bot.act();
            assert.equal(state.life.formationTo,'');
            g.equippedTechniques=['flame_tempering'];
            g.strength=120;
        }
        bot.act();
        assert.equal(state.life.formationFrom,from);
        assert.equal(state.life.formationTo,to);
        assert.ok(state.life.formationUsed>0);
        assert.ok(g.formations[to]>0 && g.formations[to]<=g.daoLevel);
    }
});
