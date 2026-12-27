// Развязка принадлежит конкретному выбору и появляется лишь после завершения этапа.
const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function player(saved) {
    const ctx = createContext(saved);
    if (saved) ctx.run('applyLoadedState(loadGame())');
    else ctx.run(`
        Object.assign(game, {years:500, birthYear:400, realmIndex:5, subLevel:1,
            strength:1000, spirit:1000, luck:1000, stones:10000, daoEssence:10000, artifactDust:10000});
        game.joinSect('jade_purity');
    `);
    ctx.run('const historyLines=[]; addLog=text=>historyLines.push(text); Math.random=()=>0.5;');
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    return player(ctx.saved());
}

function start(ctx, id) {
    assert.equal(ctx.run(`game.addAdventureRumor('${id}') && game.acceptAdventure('${id}')`), true, id);
}

function finishWait(ctx) {
    ctx.run(`if (game.activeAdventures[0]?.stepDuration) {
        game.years+=game.activeAdventures[0].stepDuration;
        game.tickAdventures();
    }`);
}

function play(ctx, ...choices) {
    for (const choice of choices) {
        assert.equal(ctx.run(`game.chooseAdventureOption(0,${choice})`), true);
        finishWait(ctx);
    }
}

test('Каждый успешный финальный выбор обычной и сюжетной истории даёт свою развязку один раз', () => {
    const stories = createContext().run('ADVENTURES.filter(a=>!a.ascendCost)');
    const endings = new Set();
    for (const story of stories) {
        // Берём по одному пути к каждому шагу, включая ранний выход до последнего шага.
        const routes = new Map([[0, []]]);
        for (const [stepIndex, step] of story.steps.entries()) {
            for (const [index, choice] of step.choices.entries()) {
                const route = [...routes.get(stepIndex), index];
                const {nextStep, ending} = choice.success;
                if (nextStep !== undefined) {
                    if (!routes.has(nextStep)) routes.set(nextStep, route);
                    continue;
                }
                const label = story.id + '/' + route.join('-');
                assert.ok(ending, label);
                const ctx = player();
                if (story.id === 'crane_peak') ctx.run('game.flags.ancient_step=3');
                if (story.id === 'elder_betrayal') ctx.run('game.flags.sect_crisis_step=2');
                if (story.id === 'ninth_lantern') ctx.run('game.completedAdventures.push("abandoned_temple"); game.flags.lotus_invitation_year=game.years;');
                ctx.run(`while (game.realmIndex<14 && !ADVENTURES.find(a=>a.id==='${story.id}').condition(game)) game.realmIndex++;`);
                start(ctx, story.id);
                play(ctx, ...route);
                const text = ctx.run('game.lastAdventureReward.ending');
                assert.equal(typeof text, 'string', label);
                assert.ok(text.trim().length > 0 && !endings.has(text), label);
                endings.add(text);
                ctx.run('game.tickAdventures()');
                assert.equal(ctx.run('historyLines.filter(t=>t===game.lastAdventureReward.ending).length'), 1, label);
                assert.equal(ctx.run('game.lastAdventureReward.rewards.includes(game.lastAdventureReward.ending)'), false);
                assert.equal(ctx.run('game.prestige.totalAdventures'), 1, label);
            }
        }
    }
    assert.ok(stories.length >= 18 && endings.size >= 41);
});

test('Лис помнит имя, подарок, победу, побег или ожидание после загрузки. У каждого пути своё эхо', () => {
    const echoes = new Set();
    for (const [first, last, expected] of [[1,1,'true_name'],[0,1,'gift'],[2,0,'fight'],[0,0,'escaped'],[0,2,'waited']]) {
        let ctx = player();
        start(ctx, 'lost_caravan');
        play(ctx, first);
        if (expected === 'escaped') ctx.run('game.strength=1');
        assert.equal(ctx.run(`game.chooseAdventureOption(0,${last})`), true);
        if (expected === 'waited') {
            assert.equal(ctx.run('game.flags.fox_caravan_outcome'), undefined);
            assert.equal(ctx.run('!!game.lastAdventureReward'), false);
            ctx = reload(ctx);
            finishWait(ctx);
        }
        const ending = ctx.run('game.lastAdventureReward.ending');
        assert.equal(ctx.run('historyLines.filter(t=>t===game.lastAdventureReward.ending).length'), 1, expected);
        ctx = reload(ctx);
        assert.equal(ctx.run('game.lastAdventureReward.ending'), ending);
        assert.equal(ctx.run('game.flags.fox_caravan_outcome'), expected);
        assert.equal(ctx.run("const echo=EVENTS.find(e=>e.id==='fox_demon_echo'); echo.condition(game)"), true);
        echoes.add(ctx.run('echo.effect(game)'));
        assert.equal(ctx.run('echo.condition(game)'), false);
    }
    assert.equal(echoes.size, 5);
});

test('Ранее завершённый караван без отметки исхода сохраняет нейтральное эхо и старую карточку', () => {
    const ctx = player();
    ctx.run(`game.completedAdventures.push('lost_caravan');
        game.lastAdventureReward={id:'lost_caravan', name:'Караван', year:1, rewards:['+1 камень']};
        const container=_testElement();
        document.getElementById=id=>id==='adventures-list' ? container : null;
        renderAdventures();`);
    assert.equal(ctx.run('container.children[0].children.length'), 2);
    assert.match(ctx.run("EVENTS.find(e=>e.id==='fox_demon_echo').effect(game)"), /Лис подмигнул и скрылся за коньком крыши/);
    ctx.run(`game.lastAdventureReward.ending='<b>Это текст из сохранения</b>';
        container.children=[];renderAdventures();`);
    assert.equal(ctx.run('container.children[0].children[1].textContent'), '<b>Это текст из сохранения</b>');
    assert.equal(ctx.run('container.children[0].children[1].innerHTML'), '');
    assert.equal(ctx.run('historyLines.length'), 0);
});

test('Восемь оттисков видны только после обезвреживания рун, пленницу не выдают раньше разговора', () => {
    for (const [route, stat, noticed] of [[0, 35, true], [0, 34, false], [1, 32, false], [1, 31, false]]) {
        let ctx = player();
        ctx.run(`game.strength=game.spirit=${stat}; game.expeditionCompletions.forgotten_ruins=10;`);
        start(ctx, 'ascend_forgotten_ruins');
        play(ctx, route);
        ctx = reload(ctx);
        const scene = ctx.run(`ADVENTURES.find(a=>a.id==='ascend_forgotten_ruins')
            .steps[1].text(game.activeAdventures[0].flags)`);
        assert.equal(/восемь оттисков/.test(scene), noticed);
    }
    const before = createContext().run(`(() => {
        const a=ADVENTURES.find(a=>a.id==='ascend2_forgotten_ruins');
        return [a.rumor, a.description, a.steps[0].text,
            ...a.steps[0].choices.flatMap(c=>[c.text,c.description])].join(' ');
    })()`);
    assert.match(before, /стучат трижды/);
    assert.doesNotMatch(before, /пленниц|женщин|узниц|голосовала|Мастер Юнь/i);
});

function visitCouncil(ctx, route) {
    ctx.run('game.ascendedLocations.forgotten_ruins=1; game.expeditionCompletions.forgotten_ruins=20;');
    start(ctx, 'ascend2_forgotten_ruins');
    play(ctx, route, 0);
    assert.equal(ctx.run("game.techniques.filter(id=>id==='void_perception').length"), 1);
    return ctx.run('game.lastAdventureReward.ending');
}

test('Тайна Совета раскрывается и знающему технику. Библиотека помнит только действительно освобождённую узницу', () => {
    for (const route of [0,1,2]) {
        let ctx = player();
        if (route !== 0) ctx.run("game.learnTechnique('void_perception')");
        const ending = visitCouncil(ctx, route);
        assert.match(ending, /Восприятие Пустоты/);
        assert.match(ending, /Юнь/);
        assert.match(ending, route === 0 ? /постигли/ : /узнаёте/);
        ctx = reload(ctx);
        start(ctx, 'mirror_library');
        play(ctx, 0, 1, 0);
        assert.equal(ctx.run('game.lastAdventureReward.ending.includes("которой вы открыли дверь")'), route === 0);
    }
});

test('Если Библиотека была первой, печать узнают в архиве. Прерванное ожидание не освобождает узницу', () => {
    const ctx = player();
    start(ctx, 'mirror_library');
    play(ctx, 0, 0);
    ctx.run('game.ascendedLocations.forgotten_ruins=1; game.expeditionCompletions.forgotten_ruins=20;');
    start(ctx, 'ascend2_forgotten_ruins');
    play(ctx, 0);
    ctx.run('game.chooseAdventureOption(0,0); game.abandonAdventure(0);');
    assert.equal(ctx.run('game.flags.council_prisoner_freed'), undefined);
    assert.equal(ctx.run('game.lastAdventureReward.id'), 'mirror_library');
    ctx.run("game.acceptAdventure('ascend2_forgotten_ruins')");
    play(ctx, 2, 0);
    assert.match(ctx.run('game.lastAdventureReward.ending'), /Зеркальной Библиотеке/);
    assert.equal(ctx.run('game.flags.council_prisoner_freed'), undefined);
});
