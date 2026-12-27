// Пожертвование выполняет только свой квест: обе награды, границы и старые сейвы.
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

let passed = 0;
let failed = 0;
function test(name, fn) {
    try { fn(); passed++; console.log('PASS ' + name); }
    catch (error) { failed++; console.error('FAIL ' + name + '\n' + error.stack); }
}
function json(ctx, code) { return JSON.parse(ctx.run('JSON.stringify(' + code + ')')); }

function donationContext(setup = '') {
    const ctx = createContext();
    ctx.run([
        "game.realmIndex=3;game.subLevel=1;game.years=100;",
        "game.sect={id:'moon_lake',rank:0,contribution:0};",
        "game.pills=100;game.stones=0;game.daoEssence=0;Math.random=()=>.5;",
        "game.flags={};game.checkMilestones=()=>{};",
        "var uiUpdates={sect:0,all:0};",
        "renderSects=()=>uiUpdates.sect++;updateUI=()=>uiUpdates.all++;",
        setup,
        "var excludes=SECTS.find(s=>s.id==='moon_lake').missions.filter(id=>id!=='donate_pills_sect');",
        "game.sectMissions=[game._generateOneMission(excludes)];"
    ].join('\n'));
    return ctx;
}

test('Частичная сдача даёт только вклад; последняя пилюля автоматически выдаёт награду задания', () => {
    const ctx = donationContext();
    assert.equal(ctx.run('game.sectMissions[0].check.pillsDonated'), 6);
    assert.equal(ctx.run('game.donatePills(2)'), true);
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]'), [98,10,0,0]);
    ctx.run('game.donatePills(3);');
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]'), [95,25,0,0]);
    ctx.run('game.donatePills(1);');
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]'), [94,73,19,20]);
    assert.equal(ctx.run('game.flags.sectMissionsCompleted'), 1);
    assert.ok(ctx.run('uiUpdates.sect > 0 && uiUpdates.all > 0'));
});

test('Кнопка поручения сдаёт ровно остаток за один раз и ничего не тратит при нехватке', () => {
    const ctx = donationContext();
    ctx.run('game.donatePills(2);game.pills=3;');
    const before = json(ctx, '[game.pills,game.flags.pillsDonated,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]');
    assert.equal(ctx.run('game.getSectPillDonationRemaining(0)'), 4);
    assert.equal(ctx.run('game.donatePillsForMission(0)'), false);
    assert.deepEqual(json(ctx, '[game.pills,game.flags.pillsDonated,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]'), before);
    ctx.run('game.pills=4;');
    assert.equal(ctx.run('game.donatePillsForMission(0)'), true);
    assert.deepEqual(json(ctx, '[game.pills,game.flags.pillsDonated,game.sect.contribution,game.stones,game.flags.sectMissionsCompleted,game.sectMissions[0].cooldown]'), [0,6,73,19,1,20]);
    assert.equal(ctx.run('game.donatePillsForMission(0)'), false);
    assert.equal(ctx.run('game.stones'), 19);
});

test('Сдача сверх требования учитывает все пилюли, но задание оплачивается один раз', () => {
    const ctx = donationContext();
    ctx.run('game.donatePills(8);');
    assert.deepEqual(json(ctx, '[game.pills,game.flags.pillsDonated,game.sect.contribution,game.stones]'), [92,8,83,19]);
    const dao = ctx.run('game.daoProgress');
    assert.equal(ctx.run('game.completeSectMission(0)'), false);
    assert.equal(ctx.run('game._completePillDonationMissions()'), 0);
    ctx.run('game.donatePills(2);');
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.flags.sectMissionsCompleted]'), [90,93,19,1]);
    assert.equal(ctx.run('game.daoProgress'), dao);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 20);
});

test('Другие готовые задания не выполняются автоматически', () => {
    const ctx = donationContext();
    ctx.run("game.sectMissions.push({templateId:'prove_spirit',check:{spirit:1},reward:{stones:100},cooldown:0});game.donatePills(6);");
    assert.equal(ctx.run('game.canCompleteSectMission(1)'), true);
    assert.equal(ctx.run('game.stones'), 19);
    assert.equal(ctx.run('game.sectMissions[1].templateId'), 'prove_spirit');
    assert.equal(ctx.run('game.completeSectMission(1)'), true);
    assert.equal(ctx.run('game.stones'), 119);
});

test('После кулдауна новый квест не наследует пожертвования предыдущего', () => {
    const ctx = donationContext();
    ctx.run("game._getAvailableMissionTemplates=()=>['donate_pills_sect'];game.donatePills(6);for(let year=0;year<20;year++){game.years++;game.tickSectMission();}");
    assert.equal(ctx.run('game.sectMissions[0].pillsDonatedAtStart'), 6);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 0);
    assert.equal(ctx.run('game.canCompleteSectMission(0)'), false);
    assert.equal(ctx.run('game.flags.sectMissionsCompleted'), 1);
    ctx.run('game.donatePills(5);');
    assert.equal(ctx.run('game.stones'), 19);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 0);
    ctx.run('game.donatePills(1);');
    assert.equal(ctx.run('game.stones'), 38);
    assert.equal(ctx.run('game.flags.sectMissionsCompleted'), 2);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 20);
});

test('Частичная сдача сохраняется; загрузка и завершение не требуют нового полного платежа', () => {
    const ctx = donationContext();
    ctx.run('game.donatePills(3);saveGame();');
    const loaded = createContext(ctx.saved());
    loaded.run('applyLoadedState(loadGame());Math.random=()=>.5;game.donatePills(3);saveGame();');
    assert.deepEqual(json(loaded, '[game.pills,game.sect.contribution,game.stones,game.flags.sectMissionsCompleted]'), [94,73,19,1]);
    const again = createContext(loaded.saved());
    again.run('applyLoadedState(loadGame());game.years++;game.tickSectMission();game.donatePills(1);');
    assert.deepEqual(json(again, '[game.pills,game.sect.contribution,game.stones,game.flags.sectMissionsCompleted]'), [93,78,19,1]);
    assert.equal(again.run('game.sectMissions[0].cooldown'), 19);
});

test('Готовый квест старого сейва автоматически закрывается на тике с полным кулдауном', () => {
    const ctx = donationContext();
    ctx.run('game.flags.pillsDonated=6;game.pills=94;game.sect.contribution=30;saveGame();');
    const loaded = createContext(ctx.saved());
    loaded.run('applyLoadedState(loadGame());Math.random=()=>.5;game.years++;game.tickSectMission();saveGame();');
    assert.deepEqual(json(loaded, '[game.pills,game.sect.contribution,game.stones,game.sectMissions[0].cooldown]'), [94,73,19,20]);
    const again = createContext(loaded.saved());
    again.run('applyLoadedState(loadGame());game.years++;game.tickSectMission();');
    assert.deepEqual(json(again, '[game.sect.contribution,game.stones,game.flags.sectMissionsCompleted,game.sectMissions[0].cooldown]'), [73,19,1,19]);
});

test('Кнопка старого готового поручения не списывает пилюли и не выдаёт награду повторно', () => {
    const ctx = donationContext();
    ctx.run('game.flags.pillsDonated=6;game.pills=94;game.sect.contribution=30;');
    assert.equal(ctx.run('game.getSectPillDonationRemaining(0)'), 0);
    assert.equal(ctx.run('game.donatePillsForMission(0)'), true);
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.flags.sectMissionsCompleted,game.sectMissions[0].cooldown]'), [94,73,19,1,20]);
    assert.equal(ctx.run('game.donatePillsForMission(0)'), false);
    assert.equal(ctx.run('game.stones'), 19);
});

test('Повышение от самого пожертвования учитывается в награде задания', () => {
    const ctx = donationContext('game.sect.contribution=120;');
    ctx.run('game.donatePills(6);');
    // 120 + 30 сдачи = Внутренний; квест 43 × 1.25 = 53, а не прежние 43.
    assert.equal(ctx.run('game.sect.contribution'), 203);
    assert.equal(ctx.run('game.sect.rank'), 1);
    assert.equal(ctx.run('game.stones'), 19);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 20);
});

test('Повышение только от задания синхронизирует ранг и перерисовывает секту', () => {
    const ctx = donationContext('game.sect.contribution=90;');
    ctx.run('game.donatePills(6);');
    assert.equal(ctx.run('game.sect.contribution'), 163);
    assert.equal(ctx.run('game.sect.rank'), 1);
    assert.equal(ctx.run('game.getSectRankIndex()'), 1);
    assert.ok(ctx.run('uiUpdates.sect > 0'));
});

test('Автоматическое задание открывает технику Ядрового ученика при пересечении порога', () => {
    const ctx = donationContext('game.realmIndex=4;game.sect.rank=1;game.sect.contribution=630;');
    assert.equal(ctx.run('game.sectMissions[0].check.pillsDonated'), 8);
    ctx.run('game.donatePills(8);');
    assert.equal(ctx.run('game.sect.contribution'), 755);
    assert.equal(ctx.run('game.sect.rank'), 2);
    assert.equal(ctx.run("game.hasTechnique(SECT_TECHNIQUES[SECTS.find(s=>s.id==='moon_lake').advancedTechnique].id)"), true);
});

test('У Главы сохраняются камни и эссенция пожертвования плюс конвертированная награда задания', () => {
    const ctx = donationContext('game.realmIndex=7;game.sect.rank=4;game.sect.contribution=12000;');
    assert.equal(ctx.run('game.sectMissions[0].check.pillsDonated'), 12);
    ctx.run('game.donatePills(12);');
    assert.deepEqual(json(ctx, '[game.pills,game.stones,game.daoEssence,game.sect.contribution]'), [89,147,12,12240]);
    assert.equal(ctx.run('game.flags.sectMissionsCompleted'), 1);
    assert.equal(ctx.run('game.sectMissions[0].cooldown'), 20);
});

test('Отказ при недостатке пилюль или нулевой сдаче не выдаёт наград', () => {
    const ctx = donationContext();
    const before = json(ctx, '[game.pills,game.sect.contribution,game.stones,game.flags,game.sectMissions]');
    assert.equal(ctx.run('game.donatePills(101)'), false);
    assert.equal(ctx.run('game.donatePills(0)'), false);
    assert.deepEqual(json(ctx, '[game.pills,game.sect.contribution,game.stones,game.flags,game.sectMissions]'), before);
});

test('Карточка пожертвования сдаёт остаток напрямую и сохраняет кнопку обычного поручения', () => {
    const ctx = createContext();
    const html = ctx.run([
        "game.realmIndex=3;game.sect={id:'moon_lake',rank:0,contribution:0};game.flags.pillsDonated=2;game.pills=4;",
        "var mission=SECT_MISSION_TEMPLATES.donate_pills_sect.generate(game,SECT_DIFFICULTY.medium);",
        "game.sectMissions=[{templateId:'donate_pills_sect',description:mission.description,check:mission.check,reward:mission.reward,pillsDonatedAtStart:0},",
        "{templateId:'prove_spirit',description:'Испытание',check:{spirit:1},reward:{stones:1}}];",
        "var rendered=[];",
        "document.createElement=()=>({..._testElement(),appendChild(el){rendered.push(el);}});",
        "document.getElementById=()=>({..._testElement(),appendChild(el){rendered.push(el);}});",
        "renderSects();rendered.map(el=>el.innerHTML).join(' ');"
    ].join('\n'));
    assert.match(html, /onclick="game\.donatePillsForMission\(0\)"[^>]*>Пожертвовать 4<\/button>/);
    assert.match(html, /Пожертвовано пилюль[^<]*2 \/ 6/);
    assert.doesNotMatch(html, /openSectDonations\(\)/);
    assert.doesNotMatch(html, /onclick="completeSectMissionUI\(0\)"/);
    assert.match(html, /onclick="completeSectMissionUI\(1\)"/);
});

test('До ранга учитывает автозачёт и повышение от самих пилюль без побочных эффектов', () => {
    const ctx = donationContext('game.sect.contribution=90;');
    const before = ctx.run('JSON.stringify([game.pills,game.flags,game.sect,game.sectMissions,game.stones])');
    ctx.run('var rolls=0;Math.random=()=>{rolls++;return .5};');
    assert.equal(ctx.run('game.getSectDonationToRank("pills")'), 6);
    assert.equal(ctx.run('game.getSectDonationPreview("pills",5).mission'), null);
    assert.equal(ctx.run('game.getSectDonationPreview("pills",6).mission.contribution'), 43);
    assert.equal(ctx.run('JSON.stringify([game.pills,game.flags,game.sect,game.sectMissions,game.stones])'), before);
    assert.equal(ctx.run('rolls'), 0);
    ctx.run('game.sect.contribution=120');
    assert.equal(ctx.run('game.getSectDonationPreview("pills",6).mission.contribution'), 53);
    assert.equal(ctx.run('game.donatePills(game.getSectDonationToRank("pills"))'), true);
    assert.deepEqual(json(ctx,'[game.pills,game.sect.contribution,game.sect.rank,game.stones]'), [94,203,1,19]);
});

test('Сумма до ранга минимальна для каждой валюты и учитывает дробный бонус тела', () => {
    const ctx = donationContext(`game.realmIndex=6;game.sect.contribution=746;
        game.prestige.lastBody='sect_genius';game.prestige.bodyAscensions={sect_genius:1};`);
    ctx.run('game.sectMissions=[];game.stones=100;game.artifactDust=999;game.daoEssence=999;');
    for (const [kind,needed] of [['stones',14],['pills',1],['dust',2],['essence',1]]) {
        assert.equal(ctx.run(`game.getSectDonationToRank('${kind}')`),needed,kind);
        assert.ok(ctx.run(`game.getSectDonationPreview('${kind}',${needed}).contribution`) >= 4);
        assert.ok(ctx.run(`(game.getSectDonationPreview('${kind}',${needed - 1})?.contribution || 0) < 4`));
    }
    assert.equal(ctx.run('game.donateStones(14)'), true);
    assert.deepEqual(json(ctx,'[game.stones,game.sect.contribution,game.sect.rank]'),[86,750,2]);
});

test('Гений Секты ★3 получает ровно 21 вклад за 47 камней и становится Старейшиной', () => {
    const ctx = donationContext(`game.realmIndex=6;game.sect.rank=2;game.sect.contribution=2979;
        game.prestige.lastBody='sect_genius';game.prestige.bodyAscensions={sect_genius:3};game.stones=47;`);
    assert.equal(ctx.run('game.getSectDonationPreview("stones",46).contribution'),20);
    assert.equal(ctx.run('game.getSectDonationPreview("stones",47).contribution'),21);
    assert.equal(ctx.run('game.getSectDonationToRank("stones")'),47);
    assert.equal(ctx.run('game.donateStones(47)'),true);
    assert.deepEqual(json(ctx,'[game.stones,game.sect.contribution,game.sect.rank]'),[0,3000,3]);
});

test('Камни можно сдавать поштучно при ненулевом вкладе. Закрытая ступень не предлагает повышение', () => {
    const ctx = donationContext('game.stones=100;game.sect.contribution=148;');
    assert.equal(ctx.run('game.getSectDonationToRank("stones")'),20);
    assert.equal(ctx.run('game.donateStones(9)'),false);
    assert.equal(ctx.run('game.donateStones(25)'),true);
    assert.deepEqual(json(ctx,'[game.stones,game.sect.contribution,game.sect.rank]'),[75,150,1]);
    assert.equal(ctx.run('game.getSectDonationToRank("stones")'),0);
    ctx.run('game.sect.contribution=750;');
    assert.equal(ctx.run('game.getSectDonationToRank("pills")'),0);
    ctx.run('game.realmIndex=4;');
    assert.equal(ctx.run('game.getSectRankIndex()'),2);
});

test('Число розыгрышей совпадает с полными десятками. Предпросмотр не бросает кубики', () => {
    const ctx = donationContext('game.daoEssence=100;game.artifactDust=100;game.daoScrolls=0;');
    ctx.run('var rolls=0;Math.random=()=>{rolls++;return .15};');
    assert.equal(ctx.run('game.getSectDonationPreview("essence",19).rolls'),1);
    assert.equal(ctx.run('game.getSectDonationPreview("dust",29).rolls'),2);
    assert.equal(ctx.run('rolls'),0);
    assert.equal(ctx.run('game.donateEssence(19)'),true);
    assert.equal(ctx.run('game.donateDust(29)'),true);
    assert.deepEqual(json(ctx,'[rolls,game.daoScrolls,game.daoEssence,game.artifactDust]'),[3,1,81,71]);
});

test('На пределе вклада камни и бесполезные остатки запрещены, полезные награды остаются', () => {
    const ctx = donationContext('game.realmIndex=7;game.sect.rank=4;game.sect.contribution=12000;game.stones=100;game.daoEssence=100;game.artifactDust=100;game.daoScrolls=0;');
    ctx.run('Math.random=()=>0;');
    assert.equal(ctx.run('game.getSectDonationTerms("stones")'),null);
    for (const call of ['donateStones(100)','donateEssence(1)','donateDust(11)']) assert.equal(ctx.run('game.'+call),false);
    assert.deepEqual(json(ctx,'[game.stones,game.daoEssence,game.artifactDust]'),[100,100,100]);
    assert.equal(ctx.run('game.donateEssence(10) && game.donateDust(20)'),true);
    assert.equal(ctx.run('game.daoScrolls'),3);
    assert.equal(ctx.run('game.getSectDonationPreview("pills",12).mission.pills'),1);
    assert.equal(ctx.run('game.donatePillsForMission(0)'),true);
    assert.deepEqual(json(ctx,'[game.pills,game.stones,game.daoEssence,game.artifactDust]'),[89,247,102,80]);
});

test('Невалидная сумма, нехватка, смерть и перерождение не списывают ресурсы', () => {
    const ctx = donationContext('game.stones=100;game.daoEssence=100;game.artifactDust=100;');
    for (const action of ['donatePills','donateStones','donateEssence','donateDust']) {
        for (const value of ['0','-1','1.25','NaN','Infinity','"10"','101']) {
            assert.equal(ctx.run(`game.${action}(${value})`),false);
        }
        assert.equal(ctx.run(`game.gameOver=true;game.${action}(10)`),false);
        assert.equal(ctx.run(`game.gameOver=false;game.pendingRebirth={};game.${action}(10)`),false);
        ctx.run('game.pendingRebirth=null;');
    }
    assert.deepEqual(json(ctx,'[game.pills,game.stones,game.daoEssence,game.artifactDust,game.sect.contribution]'),[100,100,100,100,0]);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
