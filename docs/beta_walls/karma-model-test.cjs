'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createContext}=require('../../tests/test-support');
const {observe,install,fresh,costs}=require('./karma-model.cjs');
const {planRebirth}=require('../../tools/playtest-rebirth');
function fixture() {
    const ctx=createContext();
    const g=ctx.run('game.reset(); game.selectSpiritualRoot("common"); game.stop(); game');
    const state={life:fresh(1)};
    observe(ctx,state);
    g.getEraKarmaDiscount=()=>0;
    return {ctx,g,state,k:g.prestige.karmaUpgrades};
}

test('Цены и уровни исследования соответствуют игровому каталогу без подмен',()=>{
    const {ctx,g}=fixture();
    const shop=ctx.run('KARMA_UPGRADES');
    assert.equal(shop.length,18);
    assert.equal(shop.reduce((s,u)=>s+u.maxLevel,0),61);
    assert.equal(g.getUpgradeCost('ancestorLegacy'),Infinity);
    g.prestige.karma=5000;
    g.prestige.permanentMilestones.push('realm_4','three_techniques','first_formation');
    for (const [id,prices] of Object.entries(costs)) {
        const n=g.prestige.karma;
        for(const price of prices) {
            assert.equal(g.getUpgradeCost(id),price);
            assert.ok(g.buyKarmaUpgrade(id));
        }
        assert.equal(g.prestige.karma,n-prices.reduce((a,b)=>a+b));
        assert.equal(g.buyKarmaUpgrade(id),false);
    }
    g.applyKarmaUpgrades();
    assert.deepEqual([g.realmIndex,g.subLevel,g.daoLevel],[3,1,0]);
    const game=createContext();
    assert.equal(game.run('KARMA_UPGRADES.length'),18);
    assert.equal(game.run('game.getUpgradeCost("ancestorLegacy")'),Infinity);
    assert.equal(game.run('game.getUpgradeCost("daoCall")'),30);
});

test('Условия доступа и скидки эпохи сохраняются',()=>{
    const {g}=fixture();
    g.prestige.karma=120;
    for (const id of ['pastLifeBook','formationRespec','daoCall']) assert.equal(g.buyKarmaUpgrade(id),false);
    assert.equal(g.prestige.karma,120);
    g.getEraKarmaDiscount=()=>.2;
    assert.ok(g.buyKarmaUpgrade('memory'));
    assert.equal(g.prestige.karma,108);
    assert.equal(g.getUpgradeCost('memory'),20);
});

test('На каждом уровне памяти распределяется ровно шесть очков на уровень',()=>{
    const {g,k}=fixture();
    const stats=['strength','spirit','luck'];
    for(let n=1;n<=4;n++) for(const focus of ['even',...stats]) {
        g.strength=g.spirit=g.luck=1;
        k.memory=n;
        g.flags.karmaChoices={focus};
        g.applyKarmaUpgrades();
        const a=stats.map(key=>g[key]-1);
        assert.equal(a.reduce((a,b)=>a+b),6*n);
        assert.deepEqual(a,stats.map(key=>n*(n===1||focus==='even'?2:key===focus?4:1)));
    }
});

test('След прежнего Дао выбирает одну школу, без стартовых уровней и без превышения рекорда',()=>{
    const {g,state,k}=fixture();
    const jade='jade_purity',flame='crimson_flame';
    g.daoMemoryRecords={[jade]:20,[flame]:20};
    g.flags.karmaChoices={school:jade};
    g.realmIndex=6;
    g.sect={id:jade};
    for(let i=0;i<4;i++) {
        k.daoCall=i;
        g.applyKarmaUpgrades();
        assert.equal(g.daoLevel,0);
        assert.equal(g.getDaoMemoryLimit(),8+4*i);
        assert.equal(g.getDaoMemoryLimit(flame),8);
    }
    g.daoMemoryRecords[jade]=11;
    assert.equal(g.getDaoMemoryLimit(),11);
    assert.equal(g.getDaoPracticeMemory(10),1.5);
    assert.equal(g.getDaoPracticeMemory(11),1);
    g.daoLevel=9;
    const preview=Object.create(g);
    assert.ok(preview.getDaoTrainingGain(30)>0);
    assert.equal(state.life.extraDao,0,'Предпросмотр похода не учитывается как практика');
    assert.ok(g.getDaoTrainingGain(1)>0);
    assert.ok(state.life.extraDao);
    g.sect.id='hidden_hermit';
    g.prestige.daoLevels[jade]=20;
    g.daoMemoryRecords.hidden_hermit=17;
    g.flags.karmaChoices.school='hidden_hermit';
    assert.equal(g.getDaoPracticeMemory(11),3);
    assert.equal(g.getDaoPracticeMemory(20),1);
});

test('Течение ци действует только при медитации и пересчитывается после потери уровня Дао',()=>{
    const {g,k}=fixture();
    g.realmIndex=3;
    g.subLevel=1;
    const reference=g.getMeditationQiPerSec(false);
    const ordinary=g.getMeditationQiPerSec();
    for(const [level,bonus] of [0,.05,.1,.15,.25,.35].entries()) {
        k.enlightenment=level;
        g.flags.karmaChoices={flow:'even'};
        assert.equal(g.getQiUpgradeMultiplier(),1+bonus);
        g.flags.karmaChoices.flow='dao';
        g.daoLevel=1;
        assert.equal(g.getQiUpgradeMultiplier(),1+bonus*2);
        assert.equal(g.getMeditationQiPerSec(false),reference);
        g.daoLevel=0;
        assert.equal(g.getMeditationQiPerSec(),ordinary);
        assert.equal(g.getQiUpgradeMultiplier(),1);
    }
    g.realmIndex=2;
    assert.equal(g.getQiUpgradeMultiplier(),1.35);
});

test('В исследовании работает игровой выбор. Журнал учитывает только доступные эффекты',()=>{
    for (const budget of [0,500]) {
        const ctx=createContext(), g=ctx.run('game.reset(); game.selectSpiritualRoot("common"); game.stop(); game');
        const policy={karma:[],bodies:['peasant'],inherit:[],ascendBodies:false};
        const meta={}, soul={karmaReserve:()=>0};
        const original=[g.applyKarmaUpgrades,g.getDaoMemoryLimit,g.getQiUpgradeMultiplier,g.getFormationUpgradeCost];
        const bot=install(ctx,{policy,soul},meta,'flame','trial');
        assert.deepEqual([g.applyKarmaUpgrades,g.getDaoMemoryLimit,g.getQiUpgradeMultiplier,g.getFormationUpgradeCost],original);
        g.prestige.daoLevels={jade_purity:18,crimson_flame:12};
        g.prestige.permanentMilestones.push('realm_4');
        g.beginRebirth(false);
        g.prestige.karma=budget;
        bot.prepare(false,[]);
        const result=planRebirth(g,policy,soul);
        bot.record(result);
        const r=meta.karmaLives[1];
        const expected=budget?{focus:'strength',flow:'dao',school:'crimson_flame'}:{focus:'even',flow:'even',school:''};
        assert.deepEqual({focus:r.focus,flow:r.flow,school:r.school},expected);
        assert.deepEqual(result.karmaChoices,expected);
        assert.equal(g.daoLevel,0);
    }
});
