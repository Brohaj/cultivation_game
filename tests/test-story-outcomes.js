// Сюжет проверяем через выборы и игровые годы, включая смену секты и загрузку.
const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function player(setup = '') {
    const ctx = createContext();
    ctx.run(`Object.assign(game,{years:500,birthYear:400,realmIndex:5,subLevel:1,
        strength:100,spirit:100,stones:10000,artifactDust:1000,daoEssence:1000});
        Math.random=()=>0.5;${setup}`);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    loaded.run('applyLoadedState(loadGame()); Math.random=()=>0.5;');
    return loaded;
}

function choose(ctx, index) {
    assert.equal(ctx.run(`game.chooseAdventureOption(0,${index})`), true);
}

function finish(ctx) {
    ctx.run('game.years+=game.activeAdventures[0].stepDuration; game.tickAdventures();');
}

function countRumor(ctx, id) {
    return ctx.run(`game.adventureRumors.filter(r=>r.id==='${id}').length`);
}

function leaveTemple(choice) {
    const ctx = player();
    assert.equal(ctx.run("game.addAdventureRumor('abandoned_temple') && game.acceptAdventure('abandoned_temple')"),true);
    choose(ctx,1);
    choose(ctx,2);
    choose(ctx,choice);
    return ctx;
}

test('Девятый фонарь зажигают только после поклона, на девятый год, даже если герой вырос из храма', () => {
    for (const choice of [0,1]) {
        const ctx = leaveTemple(choice);
        ctx.run('game.years+=9; game.tickAdventures()');
        assert.equal(countRumor(ctx,'ninth_lantern'),0);
        assert.equal(ctx.run("game.addAdventureRumor('ninth_lantern')"),false);
    }
    let ctx = leaveTemple(2);
    assert.match(ctx.run('game.lastAdventureReward.ending'),/девять лет/);
    assert.equal(ctx.run('game.spirit'),103);
    ctx.run('game.years+=8; game.tickAdventures()');
    assert.equal(countRumor(ctx,'ninth_lantern'),0);
    ctx = reload(ctx);
    ctx.run('game.realmIndex=7; game.years++; game.tickAdventures(); game.tickAdventures()');
    assert.equal(countRumor(ctx,'ninth_lantern'),1);
    assert.equal(ctx.run("game._getAvailableAdventureRumors().some(a=>a.id==='ninth_lantern')"),false);
    assert.equal(ctx.run("game.acceptAdventure('ninth_lantern')"),true);
    choose(ctx,0);
    ctx.run('game.years+=2; game.tickAdventures()');
    assert.equal(ctx.run("game.hasTechnique('ninth_flame')"),false);
    ctx = reload(ctx);
    ctx.run('game.years++; game.tickAdventures(); game.tickAdventures()');
    assert.equal(ctx.run("game.techniques.filter(t=>t==='ninth_flame').length"),1);
    assert.equal(ctx.run("game.prestige.totalAdventures"),2);
    assert.match(ctx.run('game.lastAdventureReward.rewards.join()'),/Девятый огонь/);
    assert.ok(ctx.run('game.getTechBonus("qiRetention") > 0 && game.getTechBonus("daoSpeed") > 0'));
    assert.equal(ctx.run("game.getRewardTechniquePool().some(t=>t.id==='ninth_flame')"),false);
});

test('Фонарь можно доверить девочке. Приглашение ждёт конца другой истории и не повторяется в новой жизни', () => {
    const ctx = leaveTemple(2);
    ctx.run("game.addAdventureRumor('lost_caravan'); game.acceptAdventure('lost_caravan'); game.years+=10; game.tickAdventures()");
    assert.equal(countRumor(ctx,'ninth_lantern'),0);
    assert.equal(ctx.run("game.getRewardTechniquePool().some(t=>t.id==='ninth_flame')"),false);
    ctx.run("game.abandonAdventure(0); game.tickAdventures(); game.acceptAdventure('ninth_lantern')");
    const before = ctx.run("game.daoEssence");
    choose(ctx,1);
    ctx.run('game.tickAdventures()');
    assert.equal(ctx.run("game.daoEssence"),before+35);
    assert.equal(ctx.run("game.daoScrolls"),2);
    assert.equal(ctx.run("game.hasTechnique('ninth_flame')"),false);
    assert.equal(countRumor(ctx,'ninth_lantern'),0);
    ctx.run("game.reset(true); game.years+=300; game.tickAdventures()");
    assert.equal(countRumor(ctx,'ninth_lantern'),0);
    assert.equal(ctx.run("game.flags.lotus_invitation_year"),undefined);
});

test('Истёкшее приглашение хранителей не возвращается на следующем тике', () => {
    const ctx = leaveTemple(2);
    ctx.run("game.years+=9; game.tickAdventures(); game.years+=100; game.tickAdventures(); game.tickAdventures()");
    assert.equal(countRumor(ctx,'ninth_lantern'),0);
});

test('Прежнюю развязку поклона можно продолжить. Одна лишь запись о завершении храма не подходит', () => {
    const ctx = player(`game.completedAdventures=['abandoned_temple'];
        game.lastAdventureReward={id:'abandoned_temple',year:370,name:'Храм',rewards:[]};`);
    const unknown = reload(ctx);
    unknown.run("game.tickAdventures()");
    assert.equal(countRumor(unknown,'ninth_lantern'),0);
    ctx.run('game.lastAdventureReward.ending="В ответ на ваш поклон над храмом распустился призрачный лотос. Снизу, из долины, ему ответили огоньки. Там ещё помнили, в какую ночь зажигать фонари."');
    const remembered = reload(ctx);
    remembered.run("game.tickAdventures()");
    assert.equal(countRumor(remembered,'ninth_lantern'),1);
    const after = reload(remembered);
    after.run("game.years+=100; game.tickAdventures(); game.tickAdventures()");
    assert.equal(countRumor(after,'ninth_lantern'),0);
});

test('Бессрочные испытания не мешают новым слухам, одна активная история и 50 лет ожидания сохраняются', () => {
    const ctx = player(`game.expeditionCompletions={spirit_forest:10,heavenly_auction:10};
        game.syncEarnedDepths(); game.stones=0; game._syncAdventureDiscovery();
        Math.random=()=>0; for(let i=0;i<3;i++){game.years++;game.tickAdventureRumors();}`);
    for (const id of ['ascend_spirit_forest','ascend_heavenly_auction','lost_caravan']) {
        assert.equal(countRumor(ctx,id),1,id);
    }
    assert.equal(ctx.run("game.acceptAdventure('ascend_spirit_forest')"), false);
    assert.equal(ctx.run("game.acceptAdventure('lost_caravan')"), true);
    ctx.run('game.stones=10000;');
    assert.equal(ctx.run("game.acceptAdventure('ascend_spirit_forest')"), false);
    choose(ctx,0);
    choose(ctx,0);
    ctx.run('for(let i=0;i<49;i++){game.years++;game.tickAdventureRumors();}');
    assert.equal(ctx.run('game._temporaryRumorCount()'),0);
    ctx.run('for(let i=0;i<3;i++){game.years++;game.tickAdventureRumors();}');
    assert.equal(ctx.run('game._temporaryRumorCount()'),1);
    ctx.run('game.years+=100;game.tickAdventures();');
    assert.equal(ctx.run('game.adventureRumors.length'),2);
});

test('Зацепки обеих цепочек не теряются при пяти слухах, испытания не выпадают случайно', () => {
    const ctx = player(`game.joinSect('jade_purity');game.getCombatPower=()=>0;
        game.expeditionCompletions.spirit_forest=10;
        for(const a of game._getAvailableAdventureRumors().slice(0,5)) game.addAdventureRumor(a.id);
        game.flags.ancient_step=3;game.flags.sect_crisis_step=2;`);
    assert.equal(ctx.run('game.adventureRumors.length'),5);
    assert.equal(ctx.run('game._getAvailableAdventureRumors().some(a=>a.ascendCost)'),false);
    ctx.run(`EVENT_CHAINS.find(e=>e.chainId==='ancient'&&e.step===4).effect(game);
        EVENT_CHAINS.find(e=>e.chainId==='sect_crisis'&&e.step===3).effect(game);`);
    assert.equal(countRumor(ctx,'crane_peak'),1);
    assert.equal(countRumor(ctx,'elder_betrayal'),1);
});

test('После похода может появиться обычный слух, даже если висят пять неоплаченных испытаний', () => {
    const ctx = player(`game.expeditionCompletions={spirit_forest:10,beast_cave:10,forgotten_ruins:10,
        heavenly_auction:10,demon_abyss:10}; game.syncEarnedDepths(); game._syncAdventureDiscovery();
        game.adventureDiscovery.waitYears=3;Math.random=()=>0;game._rollExpeditionRumor();`);
    assert.equal(ctx.run('game.adventureRumors.length'),6);
    assert.equal(ctx.run('game._temporaryRumorCount()'),1);
});

test('Все вторые глубины открываются после первой и переживают загрузку, включая оба исхода Пещеры и Руин', () => {
    for (const [loc,choice,weak] of [['spirit_forest',0,false],['beast_cave',0,false],
        ['beast_cave',0,true],['forgotten_ruins',0,false],['forgotten_ruins',1,false]]) {
        let ctx = player(`game.expeditionCompletions.${loc}=20;game.syncEarnedDepths();`);
        assert.equal(countRumor(ctx,'ascend2_'+loc),0);
        assert.equal(ctx.run(`game.acceptAdventure('ascend_${loc}')`),true);
        choose(ctx,0);
        if (weak) ctx.run('game.getCombatPower=()=>0;');
        choose(ctx,choice);
        ctx=reload(ctx);
        finish(ctx);
        assert.equal(countRumor(ctx,'ascend2_'+loc),1,loc);
        ctx.run('game.syncEarnedDepths();game.tickAdventures();');
        assert.equal(countRumor(ctx,'ascend2_'+loc),1);
        assert.equal(ctx.run(`game.acceptAdventure('ascend2_${loc}')`),true);
        ctx.run('game.abandonAdventure(0);');
        assert.equal(countRumor(ctx,'ascend2_'+loc),1);
    }
});

test('Пороги 10/20, 8/16 и 7/13 не требуют лишнего похода после ухода и загрузки', () => {
    for (const [star,first,second] of [[null,10,20],[0,8,16],[3,7,13]]) {
        let ctx=player(`game.milestones.push('win_combat');game.expeditionCompletions.beast_cave=${first-1};`);
        if(star!==null) {
            ctx.run(`game.prestige.lastBody='wandering_warrior';game.prestige.bodyAscensions.wandering_warrior=${star};`);
            assert.equal(ctx.run("game.joinSect('crimson_flame')"),true);
        }
        ctx.run('game.syncEarnedDepths();');
        assert.equal(countRumor(ctx,'ascend_beast_cave'),0);
        ctx.run(`game.expeditionCompletions.beast_cave=${first};game.syncEarnedDepths();`);
        assert.equal(countRumor(ctx,'ascend_beast_cave'),1);
        ctx.run(`game.expeditionCompletions.beast_cave=${second};game.syncEarnedDepths();game.leaveSect();`);
        ctx=reload(ctx);
        assert.equal(ctx.run("game.acceptAdventure('ascend_beast_cave')"),true);
        choose(ctx,0);
        choose(ctx,0);
        finish(ctx);
        assert.equal(countRumor(ctx,'ascend2_beast_cave'),1);
        ctx=reload(ctx);
        assert.equal(ctx.run("game.acceptAdventure('ascend2_beast_cave')"),true);
    }
});

test('Вступление в Орден открывает уже заработанную Воином ★3 вторую глубину', () => {
    const ctx=player(`game.prestige.lastBody='wandering_warrior';game.prestige.bodyAscensions.wandering_warrior=3;
        game.milestones.push('win_combat'); game.ascendedLocations.forgotten_ruins=1;
        game.expeditionCompletions.forgotten_ruins=13; game.syncEarnedDepths();`);
    assert.equal(countRumor(ctx,'ascend2_forgotten_ruins'),0);
    assert.equal(ctx.run("game.joinSect('crimson_flame')"),true);
    assert.equal(countRumor(ctx,'ascend2_forgotten_ruins'),1);
});

const crisis = step => `EVENT_CHAINS.find(e=>e.chainId==='sect_crisis'&&e.step===${step})`;
test('Слух помнит встреченного противника после загрузки. Уход из школы закрывает след Лю', () => {
    let ctx=player(`game.joinSect('jade_purity'); game.strength=1; game.milestones.push('win_combat');
        game.flags.ancient_step=3; game.flags.ancient_year=450;
        ${crisis(1)}.effect(game); game.years+=15; ${crisis(2)}.effect(game); game.years+=15;`);
    const text = id => ctx.run(`(() => {
        const info=game.getAdventureRumorInfo(ADVENTURES.find(a=>a.id==='${id}'));
        return info.name+' '+info.description;
    })()`);
    assert.doesNotMatch(text('crane_peak'), /голем|страж|тоннел/i);
    assert.doesNotMatch(text('elder_betrayal'), /Лю|предател|ущелье/i);
    ctx.run("EVENT_CHAINS.find(e=>e.chainId==='ancient'&&e.step===4).effect(game)");
    assert.match(text('crane_peak'), /голем/i);
    assert.doesNotMatch(text('elder_betrayal'), /Лю/);
    ctx.run(`${crisis(3)}.effect(game)`);
    ctx=reload(ctx);
    assert.equal(countRumor(ctx,'elder_betrayal'),1);
    assert.match(text('elder_betrayal'), /Лю/);
    assert.match(text('crane_peak'), /голем/i);
    assert.ok(ctx.run('game.leaveSect()'));
    ctx=reload(ctx);
    assert.equal(ctx.run("game.joinSect('jade_purity')"),false);
    assert.equal(countRumor(ctx,'elder_betrayal'),0);
    assert.equal(ctx.run('game.flags.liu_trail_age'),undefined);
    assert.match(text('crane_peak'), /голем/i);
    ctx.run('game.reset(true)');
    assert.doesNotMatch(text('crane_peak'), /голем/i);
    assert.doesNotMatch(text('elder_betrayal'), /Лю/);
});

function pursue() {
    const ctx=player(`game.joinSect('jade_purity');game.milestones.push('win_combat');
        ${crisis(1)}.effect(game);game.years+=15;${crisis(2)}.effect(game);
        game.years+=15;game.getCombatPower=()=>0;${crisis(3)}.effect(game);`);
    assert.equal(ctx.run("game.acceptAdventure('elder_betrayal')"),true);
    choose(ctx,2);
    return ctx;
}

test('Оба побега оставляют Лю живым. Благодарность доступна только после настоящей победы', () => {
    for (const option of [0,1]) {
        let ctx=pursue();
        ctx.run('game.spirit=1;');
        choose(ctx,option);
        ctx=reload(ctx);
        ctx.run('game.years+=15;');
        assert.equal(ctx.run('game.hasClaimedLiuSword()'),false);
        assert.equal(ctx.run(`${crisis(4)}.condition(game)`),false);
        assert.equal(ctx.run(`${crisis(3)}.condition(game)`),true);
        ctx.run(`game.getCombatPower=()=>0;${crisis(3)}.effect(game);game.years+=15;`);
        assert.equal(ctx.run(`${crisis(4)}.condition(game)`),false);
        ctx.run(`game.getCombatPower=()=>1000;${crisis(3)}.effect(game);game.years+=5;`);
        assert.equal(ctx.run(`${crisis(4)}.condition(game)`),true);
        assert.equal(ctx.run('game.hasClaimedLiuSword()'),true);
        const stones=ctx.run('game.stones');
        ctx.run(`${crisis(4)}.effect(game);${crisis(4)}.effect(game);`);
        assert.equal(ctx.run('game.stones'),stones+100);
    }
});

test('Кризис не переходит в другую школу. Предательство закрывает оплаченную погоню без возврата камней', () => {
    let ctx=pursue();
    const paid=ctx.run('game.stones');
    ctx.run('game.years+=20;');
    assert.equal(ctx.run(`${crisis(3)}.condition(game)`),false);
    assert.ok(ctx.run('game.leaveSect()'));
    assert.equal(ctx.run('game.activeAdventures.length'),0);
    assert.equal(ctx.run("game.joinSect('jade_purity')"),false);
    assert.equal(ctx.run("game.joinSect('crimson_flame')"),true);
    ctx=reload(ctx);
    assert.equal(ctx.run(`${crisis(3)}.condition(game)`),false);
    assert.equal(ctx.run('game.activeAdventures.length'),0);
    assert.equal(ctx.run('game.leaveSect()'),false);
    assert.equal(ctx.run('game.flags.liu_pursuit'),undefined);
    assert.equal(ctx.run('game.stones'),paid);
    ctx.run('game.years+=20;game.tickAdventures()');
    assert.equal(ctx.run('game.activeAdventures.length'),0);
    assert.equal(countRumor(ctx,'elder_betrayal'),0);
    assert.equal(ctx.run(`${crisis(4)}.condition(game)`),false);

    // У оставшегося в школе ученика загрузка не повторяет платный шаг.
    ctx=reload(pursue());
    assert.equal(ctx.run('game.activeAdventures[0].currentStep'),1);
    assert.equal(ctx.run('game.stones'),paid);
    choose(ctx,1);
    assert.equal(ctx.run('game.sect.contribution'),100);
    ctx.run('game.years+=5');
    assert.equal(ctx.run(`${crisis(4)}.condition(game)`),true);
    assert.ok(ctx.run("game.leaveSect() && game.joinSect('crimson_flame')"));
    assert.equal(ctx.run(`${crisis(4)}.condition(game)`),false);
});

test('Оба способа победить Лю сохраняют нужный меч до свободного места, разбор не возвращает трофей', () => {
    for(const option of [0,1]) {
        let ctx=pursue();
        ctx.run(`game.artifacts=Array.from({length:ARTIFACT_MAX_INVENTORY},()=>game.generateArtifact('common'));
            game.getCombatPower=()=>1000;`);
        choose(ctx,option);
        assert.equal(ctx.run('game.flags.liu_defeated'),true);
        assert.equal(ctx.run('game.hasClaimedLiuSword()'),false);
        ctx=reload(ctx);
        ctx.run('game.artifacts.pop();game.years++;game.tickAdventures();game.tickAdventures();');
        assert.equal(ctx.run("game.artifacts.filter(a=>a.uniqueReward==='liu_sword').length"),1);
        assert.equal(ctx.run('game.artifacts.at(-1).name'),option?'Очищенный Меч Лю':'Меч Старейшины Лю');
        ctx.run('game.disassembleArtifact(game.artifacts.at(-1).id);');
        ctx=reload(ctx);
        ctx.run('game.tickAdventures();');
        assert.equal(ctx.run('game.grantLiuSword()'),null);
        assert.equal(ctx.run("game.artifacts.some(a=>a.uniqueReward==='liu_sword')"),false);
    }
});

test('Голем разрушен, обойдён или принял подношение. Повторная встреча помнит путь', () => {
    for(const [route,text] of [[0,/обломки/],[1,/тоннелю/],[2,/оставленные вами камни/]]) {
        let ctx=player(`game.flags.ancient_step=3;game.flags.ancient_year=450;
            game.addAdventureRumor('crane_peak');game.acceptAdventure('crane_peak');`);
        assert.equal(ctx.run("EVENT_CHAINS.find(e=>e.chainId==='ancient'&&e.step===4).condition(game)"),false);
        choose(ctx,route);
        choose(ctx,1);
        finish(ctx);
        ctx=reload(ctx);
        assert.match(ctx.run("EVENT_CHAINS.find(e=>e.chainId==='ancient'&&e.step===4).effect(game)"),text);
    }
});

test('Провал открытия двери и неудачный удар оставляют разные сцены и судьбы пленницы', () => {
    for(const [choice,pattern] of [[0,/открытая дверь/],[2,/Дверь по-прежнему закрыта.*Ответа нет/]]) {
        const ctx=player(`game.strength=1;game.spirit=1;game.ascendedLocations.forgotten_ruins=1;
            game.expeditionCompletions.forgotten_ruins=20;game.syncEarnedDepths();
            game.acceptAdventure('ascend2_forgotten_ruins');`);
        choose(ctx,choice);
        assert.match(ctx.run("ADVENTURES.find(a=>a.id==='ascend2_forgotten_ruins').steps[1].text(game.activeAdventures[0].flags)"),pattern);
        choose(ctx,0);
        finish(ctx);
        assert.equal(ctx.run('!!game.flags.council_prisoner_freed'),choice===0);
    }
});

test('Озеро сообщает о технике на обоих успешных путях и не обещает её после ничьей', () => {
    for(const route of [0,1,2]) for(const choice of [0,1]) {
        const ctx=player("game.addAdventureRumor('mirror_lake');game.acceptAdventure('mirror_lake');");
        choose(ctx,0);
        if(route===2) ctx.run('game.spirit=1;');
        choose(ctx,route===0?0:1);
        const preview=ctx.run(`ADVENTURES.find(a=>a.id==='mirror_lake').steps[2].choices[${choice}].description(game.activeAdventures[0].flags)`);
        assert.equal(/техник/i.test(preview),route!==2);
        choose(ctx,choice);
        assert.equal(ctx.run("game.hasTechnique('mirror_soul_art')"),route!==2);
    }
});

test('Приключение и отдельная награда Древа сообщают о фактическом Дао при 0, 628,5 и 629 из 630', () => {
    for(const progress of [0,628.5,629]) {
        const ctx=player(`game.realmIndex=3;game.joinSect('jade_purity');game.daoLevel=5;
            game.daoProgress=${progress};game.expeditionCompletions.spirit_forest=10;
            game.syncEarnedDepths();game.acceptAdventure('ascend_spirit_forest');Math.random=()=>0;`);
        choose(ctx,0);
        choose(ctx,0);
        finish(ctx);
        const text=ctx.run("game.lastAdventureReward.rewards.join('|')");
        if(progress===0) {
            assert.match(text,/\+63 постижение Дао \(Древнее Древо\)/);
            assert.equal((text.match(/постижение Дао/g)||[]).length,2);
            assert.ok(ctx.run('game.daoProgress')>63);
        } else {
            assert.equal(ctx.run('game.daoProgress'),629);
            assert.match(text,/достигнут предел/);
            if(progress===628.5) assert.match(text,/\+0,5 постижение Дао \(Древнее Древо\)/);
            else assert.doesNotMatch(text,/постижение Дао/);
        }
    }
});

test('Торговец списывает 30 камней только за принятый предмет', () => {
    const ctx=player(`game.stones=30;game.artifacts=Array.from({length:ARTIFACT_MAX_INVENTORY},()=>game.generateArtifact('common'));
        var seller=MANHUA_ENCOUNTERS.find(e=>e.id==='artifact_merchant');`);
    assert.equal(ctx.run('seller.condition(game)'),false);
    ctx.run('game.executeEvent(seller);');
    assert.equal(ctx.run('game.stones'),30);
    ctx.run('game.artifacts.pop();');
    assert.equal(ctx.run('seller.condition(game)'),true);
    ctx.run('game.executeEvent(seller);');
    assert.equal(ctx.run('game.stones'),0);
    assert.equal(ctx.run('game.artifacts.length'),40);
    assert.equal(ctx.run('game.artifacts.at(-1).tier'),'uncommon');
});

test('Откат от демона учитывает сохранённое долголетие и не снимает ускорение времени', () => {
    for (const [age,last,limit] of [[1800,'wood_rejuvenation',2283],[1800,'oblivion_memory',1575],[1565,'oblivion_memory',1575]]) {
        const ctx=player(`game.realmIndex=7;game.years=1800;game.birthYear=1800-${age};
            game.joinSect('jade_purity');game.daoLevel=17;game.flags.demonFailsafeUsed=true;
            game.strength=game.spirit=game.luck=1;game.qi=game.qiNeeded();
            game.equippedTechniques=['iron_body','${last}'];
            game.techniques=[...game.equippedTechniques];game.techLevels.${last}=10;
            var messages=[],refreshes=0;addLog=m=>messages.push(m);game.refreshTimers=()=>refreshes++;
            var rolls=[.99999,.99999,0,0];Math.random=()=>rolls.shift()??0;`);
        assert.equal(ctx.run('game.equippedTechniques.length'),ctx.run('game.getMaxTechSlots()'));
        assert.equal(ctx.run('game.breakthrough().result'),'demon');
        assert.equal(ctx.run('game.realmIndex'),5);
        assert.deepEqual([...ctx.run('game.equippedTechniques')],['iron_body',last]);
        assert.equal(ctx.run('game.maxAge()'),limit);
        assert.equal(ctx.run("game.milestones.includes('survived_demon')"),age<limit);
        if (age >= limit) assert.match(ctx.run('messages.join(" ")'),/Предел жизни рухнул до 1575/);
        if (limit - age === 10) assert.match(ctx.run('messages.join(" ")'),/Осталось всего 10 лет/);
        assert.equal(ctx.run('refreshes'),0);
    }
});

test('Книга не подменяет Дыхание техникой выбранного тела, даже после смены тела или загрузки', () => {
    for (const [body,tech] of [['wanderer_disciple','iron_body'], ['wandering_warrior','thunder_fist'],
        ['ancient_reincarnation','thunder_fist']]) {
        let ctx=player(`game.realmIndex=10;game.years=11000;
            game.prestige.qualifiedRebirths=game.prestige.totalRebirths=10;
            game.prestige.permanentMilestones=['win_combat','age_10000'];
            game.prestige.karmaUpgrades={pastLifeBook:1,pathMemory:3};
            game.learnTechnique('${tech}');game.learnTechnique('wood_rejuvenation');
            game.beginRebirth(false);`);
        assert.equal(ctx.run(`game.isBodyUnlocked('${body}')`),true);
        assert.equal(ctx.run(`game.chooseInheritedTechnique('${tech}','peasant')`),true);
        ctx.run(`selectBody('${body}')`);
        assert.equal(ctx.run('game.pendingRebirth.pastLifeTechniqueId'),'basic_breathing');
        assert.equal(ctx.run(`game.chooseInheritedTechnique('${tech}','${body}')`),false);
        const html=ctx.run('renderInheritedTechniqueChoice()');
        assert.ok(!html.includes(`value="${tech}"`));
        assert.match(html,/value="wood_rejuvenation"/);
        assert.equal(ctx.run(`game.chooseInheritedTechnique('wood_rejuvenation','${body}')`),true);
        ctx.run(`selectBody('peasant');selectBody('${body}');`);
        assert.equal(ctx.run('game.pendingRebirth.pastLifeTechniqueId'),'wood_rejuvenation');
        // Ранее сохранённое пересечение техники и тела не должно лишить героя Дыхания.
        ctx.run(`game.pendingRebirth.pastLifeTechniqueId='${tech}';`);
        ctx=reload(ctx);
        assert.equal(ctx.run(`game.rebirth('${body}',false)`),true);
        ctx.run('game.learnStartingTechnique()');
        assert.equal(ctx.run(`game.techniques.filter(t=>t==='${tech}').length`),1);
        assert.equal(ctx.run('game.startingTechniqueId'),'basic_breathing');
        assert.equal(ctx.run("TECHNIQUES.find(t=>t.id==='basic_breathing').tier"),'common');
    }
});

function moonMaster() {
    const ctx=player(`game.realmIndex=9;game.years=11000;game.birthYear=1300;
        game.selectSpiritualRoot('common');game.spiritualRoot.elements=['wood'];
        game.milestones.push('ten_breakthroughs');game.joinSect('moon_lake');
        game.sect.contribution=1000000;game._syncSectRank(false);
        game.learnTechnique('wood_rejuvenation');game.techLevels.wood_rejuvenation=10;
        game.unequipTechnique('moon_cleansing');game.equipTechnique('wood_rejuvenation');
        game.techLevels.moon_elixir_body=10;
        var armor=game.generateArtifact('rare','armor');armor.effects={lifespan:7};
        game.addArtifact(armor);game.equipArtifact(armor.id);`);
    return ctx;
}

test('Озеро предупреждает о потере лет с учётом корня, брони и оставшейся древесной техники', () => {
    const ctx=moonMaster();
    const before=ctx.run('game.maxAge()');
    const after=ctx.run('game.getMaxAgeAfterLeavingSect()');
    assert.ok(after<before);
    assert.equal(after,Math.floor(21000*(1+0.03*10*1.5*1.25+0.07)));
    assert.ok(ctx.run('_sectLeaveAgeWarning()').includes(`с ${before} до ${after}`));
    ctx.run(`game.years=game.birthYear+${after};`);
    assert.match(ctx.run('_sectLeaveAgeWarning()'),/умрёте/);
    ctx.run('game.leaveSect();');
    assert.equal(ctx.run('game.maxAge()'),after);
    assert.equal(ctx.run('_sectLeaveAgeWarning()'),'');
});

test('Выход из Лунного Озера сбрасывает вознесение техники одинаково с загрузкой и без неё', () => {
    for (const withReload of [false,true]) {
        let ctx=moonMaster();
        assert.equal(ctx.run("game.ascendTechnique('moon_elixir_body')"),true);
        ctx.run('game.techXP.moon_elixir_body=17;game.leaveSect();');
        assert.equal(ctx.run('game.techXP.moon_elixir_body'),undefined);
        assert.equal(ctx.run('game.techLevels.moon_elixir_body'),undefined);
        if (withReload) ctx=reload(ctx);
        assert.equal(ctx.run("game.joinSect('moon_lake')"),false);
        assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'epic');
        assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.description===TECHNIQUES_ORIGINAL_DESCRIPTIONS.moon_elixir_body'),true);
        assert.ok(ctx.run("game.rebirth('peasant',false)"));
        assert.ok(ctx.run("game.realmIndex=9;game.milestones.push('ten_breakthroughs');game.joinSect('moon_lake')"));
        ctx.run("game.sect.contribution=1000000;game._syncSectRank(false);");
        assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'epic');
        assert.equal(ctx.run('game.techLevels.moon_elixir_body'),1);
        assert.equal(ctx.run('game.techXP.moon_elixir_body'),0);
        assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.description===TECHNIQUES_ORIGINAL_DESCRIPTIONS.moon_elixir_body'),true);
    }
});

test('Неуспешный импорт сохраняет вознесённую технику Озера. Другой профиль и новая жизнь получают исходную', () => {
    const ctx=moonMaster();
    const other=JSON.stringify(JSON.stringify(require('./test-synthetic-player')()));
    assert.equal(ctx.run("game.ascendTechnique('moon_elixir_body')"),true);
    ctx.run('saveGame();var store=localStorage.setItem;localStorage.setItem=()=>{throw Error("quota")};');
    const before=ctx.saved();
    const age=ctx.run('game.maxAge()');
    assert.equal(ctx.run(`importSave(${other})`),false);
    assert.deepEqual(ctx.saved(),before);
    assert.equal(ctx.run('game.maxAge()'),age);
    assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'legendary');
    assert.equal(ctx.run('TECHNIQUES.includes(SECT_TECHNIQUES.moon_elixir_body)'),true);
    ctx.run('localStorage.setItem=store;');
    assert.equal(ctx.run(`importSave(${other})`),true);
    assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'epic');
    assert.equal(ctx.run(`importSave(${JSON.stringify(JSON.stringify(before))})`),true);
    assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'legendary');
    assert.equal(ctx.run("game.rebirth('peasant',false)"),true);
    assert.equal(ctx.run('SECT_TECHNIQUES.moon_elixir_body.tier'),'epic');
    assert.equal(ctx.run("game.hasTechnique('moon_elixir_body')"),false);
});

test('Сюжетные провалы на Махаяне всё ещё открывают обход Пика и погоню за Лю', () => {
    const ctx=player(`game.realmIndex=9;game.joinSect('jade_purity');game.getCombatPower=()=>0;
        game.flags.ancient_step=3;game.flags.sect_crisis_step=2;
        EVENT_CHAINS.find(e=>e.chainId==='ancient'&&e.step===4).effect(game);
        ${crisis(3)}.effect(game);game.tickAdventures();`);
    assert.equal(countRumor(ctx,'crane_peak'),1);
    assert.equal(countRumor(ctx,'elder_betrayal'),1);
});

test('После загрузки погоня за Лю вне своей школы не блокирует другие истории', () => {
    for (const foreign of [false,true]) {
        let ctx=pursue();
        if(foreign) ctx.run("game.sect={id:'crimson_flame',rank:0,contribution:0};");
        else ctx.run('game.sect=null;delete game.flags.sect_crisis_sect;');
        ctx=reload(ctx);
        assert.equal(ctx.run('game.activeAdventures.length'),0);
        ctx.run("game.addAdventureRumor('lost_caravan');game.acceptAdventure('lost_caravan');game.leaveSect();game.joinSect('jade_purity');");
        assert.equal(ctx.run('game.activeAdventures[0].id'),'lost_caravan');
        ctx.run('game.abandonAdventure(0);game.tickAdventures();');
        assert.equal(ctx.run('game.activeAdventures[0].id'),'elder_betrayal');
        assert.equal(ctx.run('game.activeAdventures[0].currentStep'),1);
    }
});
