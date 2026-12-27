// Тексты проверяем на реальных шагах поручений, событий, постижения Дао и загрузки.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');

const schools = ['jade_purity', 'crimson_flame', 'moon_lake', 'abyss_cult', 'hidden_hermit'];

function player(sectId = 'jade_purity', save = null) {
    const ctx = createContext(save);
    ctx.run(`
        globalThis.log = [];
        addLog = (text, type) => log.push({text, type});
        Math.random = () => 0;
        if (loadGame()) applyLoadedState(loadGame());
        else {
            game.realmIndex = 9; game.subLevel = 4;
            game.years = 100; game.birthYear = 16;
            game.sect = {id: '${sectId}', rank: 4, contribution: 100000};
            game.spirit = game.strength = 5000; game.stones = 50000;
        }
        function sectHtml() {
            const nodes = [];
            document.createElement = () => ({..._testElement(), appendChild(el) { nodes.push(el); }});
            document.getElementById = () => ({..._testElement(), appendChild(el) { nodes.push(el); }});
            renderSects();
            return nodes.map(el => el.innerHTML).join(' ');
        }
        log.length = 0;
    `);
    return ctx;
}

test('У пяти школ разные улики, свидетели и последствия победы над Лю', () => {
    const scenes = [new Set(), new Set(), new Set(), new Set()];
    for (const school of schools) {
        const ctx = player(school);
        ctx.run(`game.getRewardLuckBonus = () => 0;
            const crisis = step => EVENT_CHAINS.find(e => e.chainId === 'sect_crisis' && e.step === step);`);
        for (const [step, elapsed] of [[1, 0], [2, 15], [3, 15], [4, 5]]) {
            assert.equal(ctx.run(`game.years += ${elapsed}; crisis(${step}).condition(game)`), true);
            const text = ctx.run(`log.length = 0; game.executeEvent(crisis(${step}));
                log.slice(1).find(e => e.type === '${step === 3 ? 'danger' : 'reward'}').text`);
            scenes[step - 1].add(text);
            const scene = ctx.run("log.map(e => e.text).join(' ')");
            if (step < 3) assert.doesNotMatch(scene, /(?<!\p{L})Лю(?!\p{L})/u, school);
            if (step === 3) assert.match(scene, /старейшина Лю/, school);
            if (school === 'crimson_flame' && step === 2) assert.match(text, /места для засад.*дни выхода/);
            if (school === 'abyss_cult' && step === 2) assert.match(text, /имена учеников.*крал ци/);
        }
        assert.equal(ctx.run('game.flags.sect_crisis_step'), 99);
        assert.equal(ctx.run('game.stones'), 50100);
        assert.equal(ctx.run('game.spirit'), 5003);
    }
    assert.deepEqual(scenes.map(set => set.size), [5, 5, 5, 5]);
});

test('Карточка показывает мотив совета, хроника отвечает на него даже со старой записью', () => {
    const requests = new Set(), outcomes = new Set();
    for (const id of ['hall_master_treasury', 'hall_master_artifact', 'hall_master_wisdom']) {
        for (const school of schools) {
            const ctx = player(school);
            // У части школ высший ранг доступен уже за границей демоверсии.
            const request = ctx.run(`
                game.realmIndex = 11;
                const skip = game._getAvailableMissionTemplates().filter(t => t !== '${id}');
                const mission = game._generateOneMission(skip);
                game.sectMissions = [mission];
                mission.text;
            `);
            assert.equal(ctx.run('mission.templateId'), id);
            requests.add(request);
            ctx.run('mission.text = "Секта поручает Главе Зала возглавить экспедицию."');
            assert.ok(ctx.run('sectHtml()').includes(request));
            assert.equal(ctx.run('game.completeSectMission(0)'), true);
            const text = ctx.run('log.findLast(e => e.type === "reward").text');
            assert.ok(text.startsWith(ctx.run(`SECT_COUNCIL_STORIES[game.sect.id]['${id}'].outcome`)));
            assert.doesNotMatch(text, /Главе Зала|undefined/);
            outcomes.add(text.split(' +')[0]);
        }
    }
    assert.equal(requests.size, 15);
    assert.equal(outcomes.size, 15);
});

test('Сдача поручений больше не повторяет просьбу, в том числе в старом сохранении', () => {
    const ctx = player('crimson_flame');
    assert.equal(ctx.run(`Object.values(SECT_MISSION_TEMPLATES).every(m =>
        m.outcome || SECTS.every(s => SECT_COUNCIL_STORIES[s.id][m.id]?.outcome))`), true);
    ctx.run(`game.sectMissions = [{templateId:'arena_challenge', text:'Докажите свою силу!',
        check:{combatPower:1}, reward:{stones:1, pills:4}, cooldown:0}]; saveGame();`);
    const loaded = player(null, ctx.saved());
    assert.equal(loaded.run('game.completeSectMission(0)'), true);
    assert.match(loaded.run('log[0].text'), /Победа за вами! \+1 камень, \+4 пилюли/);
    assert.doesNotMatch(loaded.run('log[0].text'), /Докажите/);
});

test('Запустение меняет приём и турнир в пределах своей эпохи, награды сохраняются', () => {
    for (const year of [11999, 12000, 24999, 25000]) {
        const ctx = player();
        const ruins = year >= 12000 && year < 25000;
        ctx.run(`game.years = ${year}; game.sect = null; game.milestones.push('win_combat');`);
        assert.equal(ctx.run("game.joinSect('crimson_flame')"), true);
        assert.equal(ctx.run('log.some(e => e.text.includes("Кузница сгорела"))'), ruins);
        const arena = ctx.run(`EVENTS.find(e => e.id === 'crimson_arena').effect(game)`);
        assert.equal(arena.includes('в золе'), ruins);
        assert.equal(ctx.run('game.stones'), 50055);
        assert.equal(ctx.run('game.strength'), 5001);
    }
});

test('Только знакомый с рецептом алхимик вспоминает суп на двадцатом уровне', () => {
    for (const found of [false, true]) {
        const ctx = player('moon_lake');
        if (found) ctx.run(`game.realmIndex = 7; EVENTS.find(e => e.id === 'fallen_scroll_soup').effect(game);`);
        ctx.run('game.realmIndex = 9; game.daoLevel = 19; game.addDaoProgress(game.daoNeeded());');
        const pressure = ctx.run('log.find(e => e.type === "event").text');
        assert.match(pressure, found ? /лотосовых корней.*чем пахнет суп/ : /забыли, как пахнет еда/);
    }
});

test('На Махаяне Дао 29–32 не повторяет последнего прозрения в хронике и карточке', () => {
    const ctx = player();
    ctx.run('game.daoLevel = 27; game.addDaoProgress(game.getDaoProgressRoom());');
    assert.equal(ctx.run('game.daoLevel'), 32);
    assert.equal(ctx.run('log.filter(e => e.type === "breakthrough").length'), 5);
    assert.equal(ctx.run('log.filter(e => e.text === DAO_LEVEL_DESCRIPTIONS.water[27]).length'), 1);
    assert.equal(ctx.run('log.filter(e => e.type === "breakthrough" && e.text.includes(DAO_RANK_NAMES.water[27])).length'), 1);
    assert.doesNotMatch(ctx.run('sectHtml()'), /Единство с Водой|undefined/);
});

function learners() {
    const ctx = player();
    ctx.run(`
        for (let i=0; i<2; i++) game.hireDisciple(game.getDiscipleCandidates()[0].id);
        game.disciplesState.roster[0].name = 'Ли Мэй';
        game.disciplesState.roster[0].quality = 'rare';
        game.disciplesState.roster[1].name = 'Чэнь Юэ';
        game.sectMissions = [{templateId:'prove_spirit', check:{spirit:1}, reward:{stones:7}, cooldown:0}];
        log.length = 0;
    `);
    return ctx;
}

test('Письмо помнит урок только своего автора, даже после загрузки', () => {
    for (const index of [0, 1]) {
        const ctx = learners();
        ctx.run(`game.triggerDiscipleHelpEvent(game.disciplesState.roster[${index}].id);`);
        const loaded = player(null, ctx.saved());
        assert.equal(loaded.run('game.years++; game.tickDisciples().missionsCompleted'), 1);
        const letter = loaded.run('log.find(e => e.text.startsWith("Письмо от ")).text');
        assert.equal(letter.includes('канат'), index === 0);
        assert.equal(loaded.run('game.flags.discipleLetterAuthorName'), 'Ли Мэй');
        assert.doesNotMatch(letter, /я .*провёл/);
    }
});

test('Урок помнит письмо, расставание и смерть различаются и не предполагают род по имени', () => {
    const ctx = learners();
    ctx.run('game.years++; game.tickDisciples()');
    const loaded = player(null, ctx.saved());
    loaded.run('const [author, other] = game.disciplesState.roster;');
    assert.match(loaded.run('game.triggerDiscipleHelpEvent(author.id)'), /письмо про шаги/);
    assert.match(loaded.run('_discipleDismissPendingId = other.id; _discipleCard(other)'), /останется учиться в секте/);
    assert.equal(loaded.run('game.dismissDisciple(other.id)'), true);
    assert.match(loaded.run('log.at(-1).text'), /Чэнь Юэ остаётся учиться в секте/);
    loaded.run('author.birthYear = game.years - author.maxAge; game.years++; game.tickDisciples()');
    const death = loaded.run('log.find(e => e.text.includes("поминальной")).text');
    assert.match(death, /Ли Мэй.*старое письмо/);
    assert.doesNotMatch(death, /скончался/);
});

test('Юнь узнаёт знакомую технику и откликается на освобождение хранительницы', () => {
    const ctx = player();
    ctx.run(`game.learnTechnique('void_perception'); game.flags.council_prisoner_freed = true;`);
    const result = ctx.run(`EVENT_CHAINS.find(e => e.chainId === 'ancient' && e.step === 5).effect(game)`);
    assert.match(result, /Она свободна.*наизусть/);
    assert.equal(ctx.run('game.techniques.filter(id => id === "void_perception").length'), 1);
});
