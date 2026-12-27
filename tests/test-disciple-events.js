// Помощь ученику и первое письмо в хронике. Проверки выплаты, адресата и сохранения.
const assert=require('node:assert/strict');
const {createContext}=require('./test-support');
let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log('PASS '+name);}catch(error){failed++;console.error('FAIL '+name+'\n'+error.stack);}}
function json(ctx,code){return JSON.parse(ctx.run('JSON.stringify('+code+')'));}
function setup(count=1){
    const ctx=createContext();ctx.run(`game.realmIndex=7;game.years=100;game.birthYear=16;game.stones=100000;game.daoEssence=25;
        game.sect={id:'jade_purity',rank:4,contribution:100000};game.spirit=120;game.strength=80;game.qi=111;
        game.learnTechnique('basic_breathing');Math.random=()=>0;
        for(let i=0;i<${count};i++)game.hireDisciple(game.getDiscipleCandidates()[0].id);`);
    return ctx;
}
function firstId(ctx){return ctx.run('game.disciplesState.roster[0].id');}
function ledger(ctx,id){return ctx.run(`(()=>{const d=game.disciplesState.roster.find(d=>d.id==='${id}');let total=d.xp;
    for(let n=1;n<d.level;n++)total+=game.getDiscipleXpNeeded({...d,level:n});return total;})()`);}
function hero(ctx){return json(ctx,`({qi:game.qi,dao:game.daoProgress,strength:game.strength,spirit:game.spirit,luck:game.luck,
    activityXP:game.activityXP,techXP:game.techXP,techLevels:game.techLevels,realm:game.realmIndex})`);}

test('Помощь недоступна без ученика и в походе, письмо не занимает случайную встречу',()=>{
    const empty=createContext();
    assert.equal(empty.run("EVENTS.filter(e=>e.id==='disciple_help_in_courtyard').length"),1);
    assert.equal(empty.run("EVENTS.some(e=>e.id==='disciple_training_letter')"),false);
    assert.equal(empty.run('game.canTriggerDiscipleHelpEvent()'),false);
    const ctx=setup();ctx.run('game.expedition={locationId:"spirit_forest"};');
    assert.equal(ctx.run('game.canTriggerDiscipleHelpEvent()'),false);
});

test('Помощь обучает выбранного существующего ученика на 5 XP ровно раз за жизнь',()=>{
    const ctx=setup(2),id=ctx.run('game.disciplesState.roster[1].id'),other=firstId(ctx),beforeHero=hero(ctx);
    const before=ledger(ctx,id),otherBefore=ledger(ctx,other),wallet=ctx.run('game.stones');
    assert.ok(ctx.run(`game.triggerDiscipleHelpEvent('${id}')`));assert.equal(ledger(ctx,id),before+5);assert.equal(ledger(ctx,other),otherBefore);
    assert.equal(ctx.run('game.disciplesState.roster.length'),2);assert.equal(ctx.run('game.stones'),wallet);assert.deepEqual(hero(ctx),beforeHero);
    assert.equal(ctx.run(`game.triggerDiscipleHelpEvent('${id}')`),false);assert.equal(ledger(ctx,id),before+5);
    const saved=ctx.saved(),reloaded=createContext(saved);reloaded.run('applyLoadedState(loadGame());');
    assert.equal(reloaded.run('game.canTriggerDiscipleHelpEvent()'),false);assert.equal(ledger(reloaded,id),before+5);
});

function prepareErrands(ctx) {
    ctx.run(`
        globalThis.letters=[];
        addLog=(text,type)=>{if(text.startsWith("Письмо от "))letters.push({text,type});};
        game.sectMissions=Array.from({length:3},()=>({
            templateId:"prove_spirit", check:{spirit:1}, reward:{stones:7}, cooldown:0
        }));
        Math.random=()=>0;
    `);
}

test('Два ученика выполнили поручения, письмо только одно и не меняет доход и обучение',()=>{
    const ctx=setup(2),id=firstId(ctx);
    prepareErrands(ctx);
    ctx.run('game.daoEssence=0; game.disciplesState.roster[0].quality="rare";');
    const before=ledger(ctx,id);
    assert.equal(ctx.run('game.years++;game.tickDisciples().missionsCompleted'),2);
    const letters=json(ctx,'letters');
    assert.equal(letters.length,1);
    assert.equal(letters[0].type,'event');
    assert.ok(letters[0].text.includes(ctx.run('game.disciplesState.roster[0].name')));
    assert.doesNotMatch(letters[0].text,/XP|оплат|эссенц|карточк/i);
    assert.equal(ctx.run('game.daoEssence'),0);
    assert.equal(ctx.run('game.flags.discipleTrainingOffer'),undefined);
    assert.equal(ledger(ctx,id),before+6);
    ctx.run('saveGame()');
    const loaded=createContext(ctx.saved());loaded.run('applyLoadedState(loadGame());');
    prepareErrands(loaded);
    assert.equal(loaded.run('game.years++;game.tickDisciples().missionsCompleted'),2);
    assert.deepEqual(json(loaded,'letters'),[]);
    assert.equal(loaded.run('game.daoEssence'),0);
});

test('До первого успеха ученика нет письма, в том числе за ручную сдачу и неудачную попытку',()=>{
    const ctx=setup();
    prepareErrands(ctx);
    assert.equal(ctx.run('game.completeSectMission(0)'),true);
    ctx.run('Math.random=()=>0.999;game.years++;game.tickDisciples()');
    assert.equal(ctx.run('game.flags.discipleLetterEventSeen'),undefined);
    assert.deepEqual(json(ctx,'letters'),[]);
    ctx.run('Math.random=()=>0;game.years++;game.tickDisciples()');
    assert.equal(ctx.run('letters.length'),1);
    assert.equal(ctx.run('game.daoEssence'),25);
});

test('Повышения уровня в обычной практике и при помощи не пишутся в хронику',()=>{
    const ctx=setup(),id=firstId(ctx);
    ctx.run('globalThis.entries=[]; addLog=(text,type)=>entries.push({text,type});');
    const d='game.disciplesState.roster[0]';
    assert.equal(ctx.run(`game._addDiscipleLearningXp(${d},game.getDiscipleXpNeeded(${d}))`),true);
    assert.equal(ctx.run(d+'.level'),2);
    assert.equal(ctx.run(`game._grantDiscipleEventXP('${id}',game.getDiscipleXpNeeded(${d}))`),true);
    assert.equal(ctx.run(d+'.level'),3);
    assert.deepEqual(json(ctx,'entries'),[]);
});

for(const action of ['dismiss','leave','death','rebirth-choice'])test(`Ученик не получает письмо или помощь после ${action}`,()=>{
    const ctx=setup(),id=firstId(ctx);
    prepareErrands(ctx);
    if(action==='dismiss')ctx.run(`game.dismissDisciple('${id}');`);
    if(action==='leave')assert.ok(ctx.run("game.milestones.push('win_combat');game.leaveSect()"));
    if(action==='death')ctx.run('game.gameOver=true;');
    if(action==='rebirth-choice')ctx.run('game.pendingRebirth={karmaEarned:10,naturalDeath:false};');
    ctx.run('game.years++;game.tickDisciples()');
    assert.equal(ctx.run('game.triggerDiscipleHelpEvent()'),false);
    assert.deepEqual(json(ctx,'letters'),[]);
    assert.equal(ctx.run('game.daoEssence'),25);
});

test('Освоивший практику ученик может написать письмо за поручение, но не получить опыт сверх предела',()=>{
    const ctx=setup(),id=firstId(ctx);
    prepareErrands(ctx);
    ctx.run(`game._grantDiscipleEventXP('${id}',1000000); game.years++;game.tickDisciples()`);
    assert.equal(ctx.run('game.disciplesState.roster[0].level'),10);
    assert.equal(ctx.run('game.canTriggerDiscipleHelpEvent()'),false);
    assert.equal(ctx.run('letters.length'),1);
});

test('Новая жизнь очищает флаги помощи и письма',()=>{
    const ctx=setup();
    prepareErrands(ctx);
    ctx.run('game.triggerDiscipleHelpEvent();game.years++;game.tickDisciples()');
    assert.equal(ctx.run('game.flags.discipleLetterEventSeen'),true);
    ctx.run('game.reset(true)');
    assert.equal(ctx.run('game.flags.discipleHelpEventSeen'),undefined);
    assert.equal(ctx.run('game.flags.discipleLetterEventSeen'),undefined);
});

console.log(`${passed} disciple event checks passed, ${failed} failed`);process.exitCode=failed?1:0;
