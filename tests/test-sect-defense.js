const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');
const { measureInput } = require('../tools/playtest-input');
const { runPlaytest } = require('../tools/playtest');
const { createStrategy } = require('../tools/playtest-strategy');

function hero(sect, tech) {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        Object.assign(game,{realmIndex:8,subLevel:3,years:290,birthYear:100,spirit:60,luck:20,strength:260,stones:6000});
        game.prestige.totalRebirths=game.prestige.qualifiedRebirths=3;
        game.milestones.push('win_combat', 'ten_breakthroughs');
        game.totalBreakthroughs=40; game.joinSect('${sect}');
        game.daoLevel=23; game.daoProgress=80; game.qi=game.qiNeeded();
        game.flags.demonFailsafeUsed=true;
        const fail = (win=true) => {
            game.qi=game.qiNeeded();
            const rolls=[.999999,...(game.getQiRetention() ? [.999999] : []),0,win ? 0 : .999999];
            Math.random=()=>rolls.shift()??0;
            return game.breakthrough();
        };
        ${tech ? `game._ensureSectAdvancedTechnique(3); game.equippedTechniques=['${tech}'];` : ''}
    `);
    return ctx;
}
test('Печать стоит всю подготовку. Первая встреча бесплатна, повторная печать на той же ступени исключена', () => {
    const c = hero('jade_purity','jade_barrier');
    assert.equal(c.run('game.bindJadeSeal()'),false);
    c.run('game.jadeMeditationTicks=game.getJadePreparation().maxTicks; delete game.flags.demonFailsafeUsed');
    assert.equal(c.run('game.bindJadeSeal()'),true);
    assert.equal(c.run('game.jadeMeditationTicks'),0);
    assert.equal(c.run('fail().defense'),undefined);
    assert.equal(c.run('game.getJadeSeal().ready'),true);
    assert.equal(c.run('fail().defense'),'jade');
    assert.equal(c.run('game.realmIndex===8 && game.subLevel===3 && !game.qi && game.daoLevel===23 && !game.daoProgress'),true);
    assert.equal(c.run('game.qi=game.qiNeeded();game.jadeMeditationTicks=game.getJadePreparation().maxTicks;game.bindJadeSeal()'),false);
    assert.equal(c.run('fail().result'),'demon');
});
test('Выход из Нефрита уничтожает печать и сохраняет расход на эту ступень', () => {
    const c = hero('jade_purity','jade_barrier');
    assert.ok(c.run('game.jadeMeditationTicks=game.getJadePreparation().maxTicks;game.bindJadeSeal()'));
    assert.ok(c.run('game.leaveSect()'));
    assert.equal(c.run('game.flags.jadeSeal'),undefined);
    assert.ok(c.run('game.flags.sealedRealms.includes(8)'));
});
test('Закалка проверяет мощь, расходует победы походов и даёт 5 пунктов ровно на одну попытку', () => {
    const c=hero('crimson_flame','flame_tempering');
    const base=c.run('game.getFlameBattle().difficulty');
    for (const [ratio,chance] of [[.5,.1],[.75,.3],[1,.5],[1.25,.7],[1.5,.85]]) {
        const actual=c.run(`game.getCombatPower=()=>${base*ratio};game.getFlameBattle().chance`);
        assert.ok(Math.abs(actual-chance)<1e-8);
    }
    c.run('game.recordFlameHunt({dangerLevel:5})');
    assert.equal(c.run('game.getFlameBattle().hunts'),0);
    c.run('for(let i=0;i<5;i++) game.recordFlameHunt({dangerLevel:500})');
    assert.equal(c.run('game.getFlameBattle().hunts'),3);
    assert.equal(c.run('fail().defense'),'flame');
    assert.equal(c.run('game.getFlameBattle().hunts'),0);
    assert.ok(c.run('Math.abs(game.getBreakthroughChance()-game.getBreakthroughChance(false)-.05)<1e-8 && !game.qi'));
    assert.equal(c.run('fail(false).result'),'demon');
    assert.equal(c.run('game.flags.flameVictory'),undefined);
});
test('Поглощение сохраняет ступень, снижает предел и даёт ци без уменьшения риска и скорости Дао', () => {
    const c=hero('abyss_cult');
    assert.equal(c.run('fail().result'),'abyssChoice');
    c.run('const q=game.getQiMultiplier(),d=game.getDaoSpeedMultiplier(),p=game.getEffectiveDemonChance(),a=game.maxAge()');
    assert.ok(c.run("game.resolveAbyssChoice('devoured')"));
    assert.ok(c.run('game.realmIndex===8 && game.subLevel===3 && game.maxAge()===Math.floor(a*.75)'));
    assert.ok(c.run('game.getQiMultiplier()===q*1.25 && game.getDaoSpeedMultiplier()===d && game.getEffectiveDemonChance()===p'));
    assert.ok(c.run('game.leaveSect() && game.getDevourBonus()===.25'));
    assert.equal(c.run("game.resolveAbyssChoice('accepted')"),false);
    const loaded=createContext(c.saved());
    assert.equal(loaded.run("applyLoadedState(loadGame()); game.getDevourBonus()"),.25);
});
test('Цена принятия демона сохраняется после ухода. Зеркало даёт только ослабленное поглощение', () => {
    const c=hero('abyss_cult');
    assert.ok(c.run('fail(); game.resolveAbyssChoice("accepted");game.leaveSect()'));
    assert.ok(c.run('const d=game.getDaoSpeedMultiplier();delete game.flags.abyssDemonChoice;Math.abs(game.getDaoSpeedMultiplier()*.85-d)<1e-8'));
    const h=hero('hidden_hermit','dao_heart_mirror');
    assert.ok(h.run('game.prestige.mirrorLessons=["abyss_cult"];game.chooseMirror("abyss_cult")'));
    assert.equal(h.run('fail().result'),'abyssChoice');
    assert.equal(h.run('game.resolveAbyssChoice("accepted")'),false);
    assert.equal(h.run('game.resolveAbyssChoice("devoured");game.getDevourBonus()'),.15);
});
test('Счётчик пропускает повторы, примерки, вложенные и автоматические команды', () => {
    const c=hero('jade_purity','jade_barrier'),g=c.run('game');
    g.start();
    let seconds=0;
    const input=measureInput(g,1,()=>{seconds++;g.setActivity('body');});
    input.play(()=>{g.setActivity('meditation');g.setActivity('dao');g.setActivity('body');g.getJadeSeal();g.equipTechnique('unknown');});
    assert.equal(seconds,1);
    assert.equal(input.stats.byAction.setActivity,1);
    assert.equal(input.stats.clicks,2);
});
test('Нулевая задержка не меняет ход игры, задержка в секунду воспроизводима и учитывает лимит', () => {
    const opts={seed:42,years:112, strategy:{artifactSets:true}};
    const ref=runPlaytest(opts).result;
    const {input,...withLog}=runPlaytest({...opts,decisionSeconds:0}).result;
    assert.ok(input.clicks>12);
    assert.deepEqual(withLog,ref);
    const play=()=>runPlaytest({...opts,decisionSeconds:1}).result;
    const a=play(),b=play();
    assert.deepEqual(a,b);
    assert.equal(a.elapsed,opts.years);
    assert.equal(a.lives.reduce((sum,l)=>sum+l.years,0),opts.years);
    assert.notEqual(a.input.clicks,a.input.paused);
});

test('Снятие обнуляет только незавершённый опыт этой техники. Уровень, тир и другая шкала остаются', () => {
    const c = createContext(), g = c.run('game');
    g.learnTechnique('basic_breathing');
    g.learnTechnique('iron_body');
    g.techLevels.basic_breathing = 3;
    g.techXP.basic_breathing = 12.5;
    g.techXP.iron_body = 42;
    const tier = c.run("TECHNIQUES.find(t=>t.id==='basic_breathing').tier");
    g.gameOver = true;
    assert.equal(g.unequipTechnique('basic_breathing'),false);
    assert.equal(g.techXP.basic_breathing,12.5);
    g.gameOver = false;
    assert.ok(g.unequipTechnique('basic_breathing'));
    assert.ok(g.equipTechnique('basic_breathing'));
    assert.equal(g.techXP.basic_breathing,0);
    assert.equal(g.techLevels.basic_breathing,3);
    assert.equal(c.run("TECHNIQUES.find(t=>t.id==='basic_breathing').tier"),tier);
    assert.equal(g.techXP.iron_body,42);
});

test('Бот выдерживает минуту между сменами комплекта. Сам подбор без изменений не запускает ожидание', () => {
    const ctx = createContext(), g = ctx.run('game');
    for (const id of ['basic_breathing','iron_body','stone_meditation']) g.learnTechnique(id);
    const policy = { mode:'strict', maxSlots:null, techniques:['basic_breathing','iron_body'] };
    const bot = createStrategy(ctx, {policy,history:{record(){}}});
    const check = (year, fraction, id) => {
        g.years = year;
        g.getYearTimerProgress = () => fraction;
        bot.equipTechniques();
        assert.ok(g.isTechEquipped(id));
    };
    check(100,0,'basic_breathing');
    policy.techniques[0]='stone_meditation';
    check(100,.4,'stone_meditation');
    policy.techniques[0]='basic_breathing';
    check(100,.4,'stone_meditation');
    check(112,.2,'stone_meditation');
    check(112,.4,'basic_breathing');
    policy.techniques[0]='stone_meditation';
    check(124,.4,'stone_meditation');
});
