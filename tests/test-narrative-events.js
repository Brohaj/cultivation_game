// События помнят прежнюю встречу, выбор героя и разницу между жизнью и мировым годом.
const assert = require('node:assert/strict');
const test = require('node:test');
const { createContext } = require('./test-support');

function player(saved) {
    const ctx = createContext(saved);
    if (saved) assert.equal(ctx.run('applyLoadedState(loadGame())'), true);
    else ctx.run('game.realmIndex=3; game.years=110;');
    ctx.run(`
        const scene=id=>EVENTS.find(e=>e.id===id);
        const available=id=>!!scene(id).condition(game);
        const lines=[];
        addLog=text=>lines.push(text);
        function visit(id) {
            if (!available(id)) throw new Error('Событие недоступно: '+id);
            lines.length=0;
            game.executeEvent(scene(id));
            return lines.join(' ');
        }
    `);
    return ctx;
}

function reload(ctx) {
    ctx.run('saveGame()');
    return player(ctx.saved());
}

test('Торговца хоронят один раз за жизнь. За прилавком остаётся знакомый узел', () => {
    let ctx=player();
    assert.equal(ctx.run("available('apothecary_return')"),false);
    assert.match(ctx.run("visit('herbalist_gift')"),/короткий конец/);
    assert.match(ctx.run("visit('mortal_funeral')"),/голос старика/);
    ctx=reload(ctx);
    assert.equal(ctx.run("available('mortal_funeral')"),false);
    assert.doesNotMatch(ctx.run("game.years+=9; visit('apothecary_return')"),/Внук/);
    assert.match(ctx.run("game.years++; visit('apothecary_return')"),/Внук/);
    assert.doesNotMatch(ctx.run("visit('herbalist_gift')"),/старый торговец/);
    ctx=reload(ctx);
    const street=ctx.run("visit('apothecary_return')");
    assert.doesNotMatch(street,/Внук|провожали в последний путь/);
    assert.notEqual(ctx.run("visit('apothecary_return')"),street);
    assert.equal(ctx.run("available('mortal_funeral')"),false);
    ctx.run("Math.random=()=>0; game.rebirth('peasant',false); game.realmIndex=3;");
    assert.equal(ctx.run("available('mortal_funeral')"),true);
    assert.equal(ctx.run("available('apothecary_return')"),false);
});

test('Без раннего подарка нет выдуманной покупки, через век за прилавком уже другие люди', () => {
    const ctx=player();
    assert.doesNotMatch(ctx.run("visit('mortal_funeral')"),/покупали|голос старика/);
    assert.match(ctx.run("game.years+=100; visit('apothecary_return')"),/Лица за прилавком вы не узнали/);
});

test('На Перевале Костей письмо хранит имя купца и через 30 лет, и через три века', () => {
    for (const [delay, roll, gift] of [[30, 0.1, /тремя пилюлями/], [300, 0.9, /карт[аы].*тайника/]]) {
        let ctx = player();
        ctx.run('game.strength=100; Math.random=()=>0.1; visit("caravan_guard")');
        const name = ctx.run('game.flags.caravan_ally_name');
        assert.ok(name);
        ctx = reload(ctx);
        assert.equal(ctx.run('game.years+=29; available("caravan_ally_return")'), false);
        const text = ctx.run(`game.years=game.flags.caravan_ally_year+${delay};
            Math.random=()=>${roll}; visit("caravan_ally_return")`);
        assert.match(text, /Перевал Костей.*приказчик.*письмо/);
        assert.ok(text.includes(name));
        assert.match(text, gift);
        assert.equal(ctx.run('available("caravan_ally_return")'), false);
    }
});

test('Бандиты помнят избиение без выкупа. С пустым кошельком можно потерять ци', () => {
    let ctx=player();
    ctx.run("game.qi=100; game.stones=0; Math.random=()=>0.999; visit('bandit_attack');");
    assert.equal(ctx.run('game.qi'),85);
    ctx=reload(ctx);
    assert.equal(ctx.run("game.years+=29; available('bandit_revenge')"),false);
    const text=ctx.run("Math.random=()=>0.999; game.years++; visit('bandit_revenge')");
    assert.match(text,/на этот раз камни захватил/);
    assert.doesNotMatch(text,/0 камней|Плати снова/);
    assert.equal(ctx.run('game.qi'),73);
    assert.equal(ctx.run("available('bandit_revenge')"),false);
});

test('После выкупа бандиты помнят плату. Старое сохранение не приписывает её герою', () => {
    const ctx=player();
    ctx.run("game.stones=8; Math.random=()=>0.999; visit('bandit_attack'); game.years+=30;");
    assert.equal(ctx.run('game.stones'),1);
    assert.match(ctx.run("visit('bandit_revenge')"),/вдвое больше.*−1 камень/);
    assert.equal(ctx.run('game.stones'),0);
    ctx.run("delete game.flags.bandit_toll; delete game.flags.bandit_revenge_done; Math.random=()=>0;");
    assert.match(ctx.run("visit('bandit_revenge')"),/Плати за проход/);
});

test('Обычная торговля сохраняется после встречи с Чжоу Вэем, но он не повторяет приветствие', () => {
    const ctx=player();
    assert.match(ctx.run("visit('zhou_wei_caravan')"),/на три секты/);
    assert.equal(ctx.run("available('zhou_wei_caravan')"),false);
    ctx.run("game.realmIndex=5; game.stones=100; game.completedAdventures.push('lost_caravan');");
    assert.match(ctx.run("visit('merchant_caravan_news')"),/отыскали наш караван/);
    assert.equal(ctx.run("game.stones"),85);
    assert.doesNotMatch(ctx.run("visit('merchant_caravan_news')"),/Чжоу Вэй/);
    assert.equal(ctx.run("game.stones"),70);
});

test('Пока караван пропал, мимо проезжают ученики Чжоу Вэя без него', () => {
    for (const list of ['adventureRumors','activeAdventures']) {
        const ctx=player();
        ctx.run(`game.${list}=[{id:'lost_caravan'}]`);
        assert.match(ctx.run("visit('zhou_wei_caravan')"),/ученики алхимика.*нет вестей/);
        assert.equal(ctx.run("available('zhou_wei_caravan')"),false);
    }
});

test('Чжоу Вэй узнаёт героя и помнит каждую из пяти развязок каравана', () => {
    for (const [outcome,echo] of Object.entries({
        true_name:/шепнули лису/, gift:/за проезд/, fight:/развеял морок/, escaped:/пилюль.*сварил/, waited:/Последняя корзина/
    })) {
        const ctx=player();
        ctx.run(`game.completedAdventures=['lost_caravan']; game.flags.fox_caravan_outcome='${outcome}';`);
        assert.match(ctx.run("visit('zhou_wei_caravan')"),echo);
        assert.equal(ctx.run("available('zhou_wei_caravan')"),false);
    }
});

test('Девять солнц появляются не чаще чем раз в 10 000 мировых лет, даже после перерождения', () => {
    let ctx=player();
    ctx.run('game.realmIndex=9; game.years=20300; game.birthYear=20000;');
    assert.equal(ctx.run("available('celestial_phenomenon')"),false);
    ctx.run("game.realmIndex=10; visit('celestial_phenomenon');");
    assert.equal(ctx.run("available('celestial_phenomenon')"),false);
    ctx=reload(ctx);
    ctx.run("Math.random=()=>0; game.rebirth('peasant',false); game.realmIndex=10;");
    assert.equal(ctx.run('game.prestige.lastNineSunsYear'),20300);
    assert.equal(ctx.run("game.years=30299; available('celestial_phenomenon')"),false);
    assert.equal(ctx.run("game.years=30300; available('celestial_phenomenon')"),true);
});

test('Грид различает обычную работу и слияние, не обещает наём и помнит встречу', () => {
    const ctx=player();
    ctx.run(`game.stones=20; game.equippedArtifacts.weapon={name:'Меч',enhance:6,transcend:0,effects:{}};
        const sword=game.equippedArtifacts.weapon;`);
    assert.match(ctx.run("visit('wandering_blacksmith_grid')"),/−10 камней.*\+7/);
    assert.equal(ctx.run('sword.enhance'),7);
    assert.match(ctx.run("visit('wandering_blacksmith_grid')"),/\+3 свитка Воли Дао/);
    assert.equal(ctx.run('game.daoScrolls'),3);
    for (const rank of [1,5]) {
        const text=ctx.run(`sword.transcend=${rank}; sword.enhance=0; visit('wandering_blacksmith_grid')`);
        assert.doesNotMatch(text,/PRI|PEN|в ученики/);
        assert.match(text,rank===1?/шва нет/:/Помнишь тот шов/);
        assert.equal(ctx.run('sword.transcend'),rank);
        assert.equal(ctx.run('game.stones'),10);
    }
});

test('Даже первая дань Культу Бездны приносит обещанный вклад', () => {
    const ctx=player();
    ctx.run("game.realmIndex=5; game.sect={id:'abyss_cult',rank:0,contribution:0};");
    assert.match(ctx.run("visit('demon_cultivator_ambush')"),/\+5 вклада/);
    assert.equal(ctx.run('game.sect.contribution'),5);
});

test('На пути Алхимии рецепт помнят, даже когда еда потеряла запах', () => {
    const ctx=player();
    ctx.run("game.realmIndex=7; game.sect={id:'moon_lake',rank:0,contribution:0}; game.daoLevel=12;");
    assert.match(ctx.run("visit('fallen_scroll_soup')"),/суп вы запомните/);
    assert.equal(ctx.run("available('fallen_scroll_soup')"),false);
    assert.match(ctx.run("game.years+=50; visit('fallen_scroll_soup')"),/Солить/);
    assert.match(ctx.run("game.years+=50; game.daoLevel=20; visit('fallen_scroll_soup')"),/поверить на слово/);
});

test('После утраты тени по пути Бездны её возвращение тоже замечают', () => {
    const ctx=player();
    ctx.run("game.realmIndex=7; game.sect={id:'abyss_cult',rank:0,contribution:0}; game.daoLevel=16;");
    assert.match(ctx.run("visit('shadow_lagging')"),/вернувшейся тени/);
});
