const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

function player(saved) {
    const ctx = createContext(saved);
    ctx.run(`
        const log = [];
        addLog = (text, type, options) => log.push({text, type, ...options});
        Math.random = () => 0;
        if (loadGame()) applyLoadedState(loadGame());
        else game.selectSpiritualRoot('common');
    `);
    return ctx;
}

test('Один юбилей на возраст героя, с годом мира и номером жизни. Перерождение обновляет отметки', () => {
    let ctx = player();
    ctx.run(`
        game.prestige.totalRebirths = 1;
        game.birthYear = 300;
        game.years = 349;
        game.passYear();
        saveGame();
    `);
    const first = ctx.saved().prestige.personalHistory.find(e => e.kind === 'age');
    assert.deepEqual(first, { year: 350, life: 2, kind: 'age', text: ctx.run('CHRONICLE_LIFE.milestones[50]') });
    assert.ok(ctx.run('log.some(e => e.type === "year" && e.important)'));
    ctx = player(ctx.saved());
    ctx.run('game._logLifeUpdate(50)');
    assert.equal(ctx.run('log.filter(e => e.type === "year").length'), 0);
    ctx.run(`
        game.years = 500; game.realmIndex = 4;
        game.rebirth('peasant', false);
        game.years = game.birthYear + 50;
        game._logLifeUpdate(50);
    `);
    assert.equal(ctx.run('game.prestige.personalHistory.filter(e => e.kind === "age").length'), 2);
    assert.equal(ctx.run('game.prestige.personalHistory.at(-1).life'), 3);
    ctx.run('game.reset()');
    assert.equal(ctx.run('game.prestige.personalHistory.length'), 0);
    assert.equal(ctx.run('game.flags.personalAges'), undefined);
});

test('Миниатюры учитывают прожитое, не повторяются, исчерпание не сдвигает игровые броски', () => {
    const ctx = player();
    ctx.run(`
        let rolls = 0;
        Math.random = () => { rolls++; return 0; };
        game.flags.discipleLetterAuthorName = 'Ли Мэй';
        for (let age = 50; age <= 10000; age += 50) {
            game.years = age;
            game._logLifeUpdate(age);
            if (age === 150) game._logLifeUpdate(age);
        }
    `);
    assert.equal(ctx.run('rolls'), 200 - 6);
    const ids = ctx.run('game.flags.personalAges.memories');
    assert.equal(ids.length, new Set(ids).size);
    assert.equal(ids.length, ctx.run('CHRONICLE_LIFE.memories.filter(m => !m.when || m.when(game)).length'));
    const memories = ctx.run('game.prestige.personalHistory.filter(e => e.kind === "memory")');
    assert.equal(memories.length, ids.length);
    assert.match(memories[0].text, /Ли Мэй/);
    assert.equal(ids.includes('prisoner'), false);
});

test('Письмо меняется от жизни к жизни. О канате пишет только участник урока, даже среди тёзок', () => {
    const ctx = player();
    const letters = ctx.run('CHRONICLE_LIFE.letters');
    for (const life of [1, 2, 3]) {
        ctx.run(`
            game.prestige.totalRebirths = ${life - 1};
            game.reset(true);
            game.realmIndex = 7; game.years = 100 * ${life}; game.stones = 50000;
            game.sect = {id:'jade_purity', rank:4, contribution:100000};
            for (let i = 0; i < 2; i++) game.hireDisciple(game.getDiscipleCandidates()[0].id);
            for (const d of game.disciplesState.roster) d.name = 'Ли Мэй';
            game.disciplesState.roster[0].quality = 'rare';
            game.triggerDiscipleHelpEvent(game.disciplesState.roster[${life === 3 ? 0 : 1}].id);
            game.sectMissions = [{templateId:'prove_spirit', check:{spirit:1}, reward:{stones:7}, cooldown:0}];
            game.years++; game.tickDisciples();
            saveGame();
        `);
        const mail = ctx.saved().prestige.personalHistory.filter(e => e.kind === 'letter');
        assert.equal(mail.length, life);
        const { text } = mail.at(-1);
        assert.ok(text.includes(life === 3 ? 'канат' : letters[(life - 1) % letters.length]));
        assert.equal(text.includes('канат'), life === 3);
        assert.ok(ctx.run('log.findLast(e => e.text.startsWith("Письмо от ")).important'));
    }
    const loaded = player(ctx.saved());
    loaded.run(`
        const [author, other] = game.disciplesState.roster;
        game.dismissDisciple(other.id);
        author.birthYear = game.years - author.maxAge;
        game.years++; game.tickDisciples();
    `);
    assert.equal(loaded.run('game.prestige.personalHistory.some(e => e.kind === "parting")'), false);
    assert.match(loaded.run('game.prestige.personalHistory.find(e => e.kind === "memorial").text'), /Ли Мэй.*старое письмо/);
});

test('Журнал хранит последние 200 записей без повторной вставки, новый год допускает то же событие', () => {
    const ctx = player();
    ctx.run(`
        for (let year = 1; year <= 201; year++) {
            game.years = year;
            game.recordPersonalEvent('memory', 'Обычай');
            game.recordPersonalEvent('memory', 'Обычай');
        }
        saveGame();
    `);
    const history = ctx.saved().prestige.personalHistory;
    assert.equal(history.length, 200);
    assert.equal(history[0].year, 2);
    assert.equal(history.at(-1).year, 201);
});

test('Естественная смерть записана один раз до открытия выбора тела', () => {
    const ctx = player();
    ctx.run('game.years = game.maxAge() - 1; game.passYear(); game.beginRebirth(true);');
    const save = ctx.saved();
    const deaths = save.prestige.personalHistory.filter(e => e.kind === 'death');
    assert.equal(deaths.length, 1);
    assert.equal(deaths[0].year, save.years);
    assert.equal(deaths[0].life, 1);
    assert.ok(save.pendingRebirth.naturalDeath);
});

test('Старое сохранение восстанавливает только датированную запись первого вознесения', () => {
    const ctx = player();
    ctx.run('game.years = 2000; saveGame()');
    const old = ctx.saved();
    delete old.prestige.personalHistory;
    old.flags.discipleLetterAuthorName = 'Ли Мэй';
    old.prestige.firstAscension = { year: 1800, life: 1, keepsake: 'Старое письмо' };
    const loaded = player(old);
    loaded.run('saveGame()');
    assert.deepEqual(loaded.saved().prestige.personalHistory, [
        { year: 1800, life: 1, kind: 'ascension', text: 'Старое письмо' }
    ]);
});

test('Отклик и дар Весны отмечены в ленте. В журнале у дара одна дата, возвраты ци туда не попадают', () => {
    const ctx = player();
    ctx.run(`
        game.realmIndex = 5; game.years = 200;
        game.flags.ancient_tree_seed = true;
        game.plantSpringSeed();
        game.recordSpringTrial({id:'ascend_beast_cave', flags:{offered:true}});
        game.rebirth('peasant', false);
        game.selectSpiritualRoot('common');
        game.findSpringWillow();
        game.findSpringWillow();
        game.recordSpringTrial({id:'ascend2_spirit_forest', flags:{gifted_qi:true}});
        game.refundSpringQi(100);
    `);
    assert.equal(ctx.run('game.qi'), 0);
    assert.ok(ctx.run("game.rebirth('peasant', false)"));
    ctx.run(`
        game.selectSpiritualRoot('common');
        game.refundSpringQi(100);
        saveGame();
    `);
    const entries = ctx.saved().prestige.personalHistory.filter(e => e.kind === 'spring');
    assert.ok(entries.some(e => e.life === 1 && e.text.includes('оставили семя')));
    assert.ok(entries.some(e => e.life === 1 && e.text.includes('жилка на запястье дрогнула')));
    assert.ok(entries.some(e => e.life === 2 && e.text.includes('Число колец')));
    assert.deepEqual(entries.filter(e => e.text.includes('Вечная Весна I · Земля')).map(e => e.life), [2]);
    assert.deepEqual(entries.filter(e => e.text.includes('Вечная Весна II · Огонь')).map(e => e.life), [2]);
    assert.equal(entries.some(e => e.text.includes('вернула 35 ци')), false);
    assert.equal(ctx.run('game.qi'), 35);
    for (const fragment of ['жилка на запястье дрогнула', 'Вечная Весна I · Земля', 'Вечная Весна II · Огонь', 'вернула 35 ци']) {
        assert.ok(ctx.run(`log.some(e => e.important && e.text.includes('${fragment}'))`), fragment);
    }
});

test('Провал, первая защита, решение о сделке и последствия отката различимы после загрузки', () => {
    const ctx = player();
    ctx.run(`
        Object.assign(game, { realmIndex:7, subLevel:1, years:800, birthYear:600,
            strength:22, spirit:18, luck:12 });
        game.prestige.totalRebirths = game.prestige.qualifiedRebirths = 3;
        game.joinSect('abyss_cult');
        game.daoLevel = 17;
        function attempt(demon) {
            const rolls = [.999999, demon ? 0 : .999999];
            Math.random = () => rolls.shift() ?? 0;
            game.qi = game.qiNeeded();
            return game.breakthrough().result;
        }
    `);
    assert.equal(ctx.run('attempt(false)'), 'fail');
    assert.equal(ctx.run('game.prestige.personalHistory.some(e => e.kind === "demon")'), false);
    assert.equal(ctx.run('attempt(true)'), 'fail');
    assert.equal(ctx.run('attempt(true)'), 'abyssChoice');
    assert.ok(ctx.run('log.some(e => e.important && e.text.includes("На третьем счёте"))'));
    const pending = ctx.saved();
    for (const [decision, outcome] of [
        ['accepted', /Договорились.*40% итоговой кармы/],
        ['devoured', /поглотили демона.*−25%/],
        ['suppressed', /подавили демона.*Откат на 2 ступени.*Сила .*Уровень Дао 17 → 16.*Ци исчерпана/]
    ]) {
        const loaded = player(pending);
        assert.ok(loaded.run(`game.resolveAbyssChoice('${decision}')`));
        const encounters = loaded.saved().prestige.personalHistory.filter(e => e.kind === 'demon');
        assert.equal(encounters.length, 2);
        assert.match(encounters[0].text, /На третьем счёте.*без отката/);
        assert.match(encounters[1].text, outcome);
        const important = loaded.run('log.filter(e => e.important).map(e => e.text).join(" ")');
        assert.match(important, outcome);
    }
});
