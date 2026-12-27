const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');
const {chooseTrip, moonCost, brewMoonPills} = require('../tools/playtest-economy');
const {catalog, normalizePolicy} = require('../tools/playtest-policy');
const {createStrategy} = require('../tools/playtest-strategy');

function lake() {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game");
    Object.assign(g, {realmIndex:5, subLevel:1, years:101, strength:300, stones:300,
        sect:{id:'moon_lake',rank:1,contribution:180}});
    g.daoLevel = g.getRequiredDaoLevel()-1;
    return {ctx,g,locations:ctx.run('LOCATIONS')};
}

test('Озеро выбирает Руины за Дао, не платит за Аукцион и не меняет состояние при оценке', () => {
    const {ctx,g,locations} = lake();
    ctx.run('Math.random=()=>{throw Error("Бросок в прогнозе")}');
    assert.equal(chooseTrip(g,locations).id,'forgotten_ruins');
    assert.equal(chooseTrip(g,locations.filter(l=>l.id==='heavenly_auction')),undefined);
    assert.equal(g.stones,300);
    assert.ok(!g.expedition);
    g.daoProgress = g.daoNeeded()-1;
    assert.equal(chooseTrip(g,locations),undefined);
});
test('Фарм ограничен опасностью, бюджетом и сроком жизни. За расходниками доступен Аукцион', () => {
    const {g,locations} = lake();
    const market = locations.filter(l=>l.id==='heavenly_auction');
    g.daoLevel++;
    const farm = {farm:true};
    assert.equal(chooseTrip(g,market,{dust:150},farm).id,'heavenly_auction');
    assert.equal(chooseTrip(g,market,{dust:150,stones:210},farm),undefined);
    g.strength=1;
    assert.equal(chooseTrip(g,locations.filter(l=>l.id==='forgotten_ruins'),{dust:10},farm),undefined);
    g.years = g.birthYear+g.maxAge()-2;
    assert.equal(chooseTrip(g,market,{dust:150},farm),undefined);
});
test('В резерв всего заказа вычитаем уже очищенные пилюли только один раз', () => {
    const {ctx,g} = lake();
    const batches=ctx.run('MOON_BATCHES');
    const order=[batches.breath,batches.ascend];
    assert.deepEqual(moonCost(g,order),{pills:170,dust:820,essence:715});
    g.refinedPills=12;
    assert.deepEqual(moonCost(g,order),{pills:110,dust:760,essence:715});
    g.prestige.lastBody='alchemist_heir';
    assert.deepEqual(moonCost(g,order),{pills:88,dust:760,essence:715});
});
test('Бот покупает вторую дозу по новой цене и не начинает очистку на неоплаченную третью', () => {
    const {g}=lake();
    g.realmIndex=6;
    g.daoLevel=g.getRequiredDaoLevel();
    g.flags.moonReserve=['return'];
    g.pills=125;
    g.artifactDust=5*25+50+80+120-1;
    brewMoonPills(g);
    assert.equal(g.flags.fullMoonUses,2);
    assert.equal(g.pills,60);
    assert.equal(g.refinedPills,0);
    assert.equal(g.artifactDust,179);
});
test('Формации из JSON сохраняют приоритет и пропускают закрытые чертежи', () => {
    const {g,ctx}=lake();
    const choices=catalog(ctx);
    assert.throws(()=>normalizePolicy({formations:['unknown']},choices),/unknown/);
    assert.throws(()=>normalizePolicy({formations:['wardCircle','wardCircle']},choices),/Повтор/);
    const policy=normalizePolicy({formations:['wardCircle','alchemyFurnace','qiPillar']},choices);
    g.prestige.unlockedFormations=['alchemyFurnace','qiPillar','breakthroughAltar'];
    g.years=100;
    g.birthYear=0;
    createStrategy(ctx,{sect:'moon_lake', policy,history:{record(){}}}).act();
    assert.deepEqual([...g.selectedFormations],['alchemyFurnace','qiPillar']);
});

test('Бот на пути в Скрытую секту не завершает бету во временном Нефрите', () => {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game");
    Object.assign(g,{years:301,birthYear:0,realmIndex:9,subLevel:4});
    g.prestige.totalRebirths=2;
    g.daoLevel=g.getRequiredDaoLevel();
    g.qi=g.qiNeeded();
    const policy=normalizePolicy({bodies:[]},catalog(ctx));
    const bot=createStrategy(ctx,{sect:'hidden_hermit',policy,history:{record(){}}});
    assert.equal(bot.act(),'retire');
    assert.equal(g.sect.id,'jade_purity');
    assert.equal(g.realmIndex,9);
    g.prestige.totalRebirths=3;
    bot.act();
    assert.equal(g.sect.id,'hidden_hermit');
    assert.equal(g.daoLevel,0);
});

function defenseBot(sect,extra={}) {
    const ctx=createContext();
    const g=ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.learnStartingTechnique(); game");
    Object.assign(g,{years:301,birthYear:0,realmIndex:8,subLevel:3,spirit:60});
    g.prestige.totalRebirths=3;
    g.milestones.push('win_combat');
    assert.ok(g.joinSect(sect));
    g._ensureSectAdvancedTechnique(3);
    g.daoLevel=g.getRequiredDaoLevel();
    g.flags.demonFailsafeUsed=true;
    const policy=normalizePolicy({sectDefense:true,bodies:[],maxSlots:1,...extra},catalog(ctx));
    const bot=createStrategy(ctx,{sect,policy,history:{record(){}}});
    return {bot,g};
}

test('Бот с защитой Пламени сохраняет строгий список техник и выбирает Закалку только в адаптивном режиме',()=>{
    const strict=defenseBot('crimson_flame',{techniques:['basic_breathing']});
    strict.bot.equipTechniques();
    assert.deepEqual([...strict.g.equippedTechniques],['basic_breathing']);
    const {bot,g}=defenseBot('crimson_flame');
    bot.equipTechniques();
    assert.ok(g.getFlameBattle().enabled);
});
test('Зеркало активируется только для открытого урока прошлой жизни',()=>{
    const {bot,g}=defenseBot('hidden_hermit');
    bot.act();
    assert.ok(!g.flags.mirrorChoice);
    g.prestige.mirrorLessons=['jade_purity'];
    g.years+=12;
    bot.act();
    assert.equal(g.getMirrorSect(),'jade_purity');
});
test('Нефритовый бот тратит полную подготовку на печать и не платит за неё дважды',()=>{
    const {bot,g}=defenseBot('jade_purity');
    g.qi=g.qiNeeded();
    g.jadeMeditationTicks=g.getJadePreparation().maxTicks;
    bot.act();
    assert.deepEqual([...g.flags.sealedRealms],[8]);
    assert.ok(!g.getJadeSeal().canSeal);
});
