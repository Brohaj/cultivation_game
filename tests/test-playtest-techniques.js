const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');
const { createTechniqueSelector } = require('../tools/playtest-techniques');
const { runPlaytest } = require('../tools/playtest');
const { createStrategy } = require('../tools/playtest-strategy');
const { trackTechniques } = require('../tools/playtest-history');
const { catalog, normalizePolicy } = require('../tools/playtest-policy');
const { measureInput } = require('../tools/playtest-input');

function setup() {
    const ctx = createContext();
    const g = ctx.run('game');
    g.realmIndex = 6;
    g.sect = { id: 'jade_purity' };
    for (const id of ['six_paths_breathing', 'wood_rejuvenation', 'mirror_soul_art', 'void_perception']) {
        g.learnTechnique(id);
    }
    return { ctx, g };
}

test('Строгий выбор пропускает неизученные техники и оставляет свободные слоты', () => {
    const { ctx, g } = setup();
    const techniques = ['ninth_flame', 'mirror_soul_art', 'void_perception', 'wood_rejuvenation'];
    const select = createTechniqueSelector(ctx, { mode: 'strict', techniques, maxSlots: 8 });
    assert.deepEqual(select().chosen, ['mirror_soul_art', 'void_perception']);
    g.prestige.karmaUpgrades.techSlots = 2;
    assert.deepEqual(select(), { reason: 'strict', chosen: techniques.slice(1) });
    assert.deepEqual(createTechniqueSelector(ctx, { mode: 'strict', techniques: [], maxSlots: null })().chosen, []);
});

test('Приоритет дополняется надетыми, затем остальными известными техниками до лимита', () => {
    const { ctx, g } = setup();
    g.prestige.karmaUpgrades.techSlots = 2;
    g.unequipTechnique('six_paths_breathing');
    const select = createTechniqueSelector(ctx, { mode: 'priority', techniques: ['void_perception'], maxSlots: 3 });
    assert.deepEqual(select(), {
        reason: 'priority', chosen: ['void_perception', 'wood_rejuvenation', 'six_paths_breathing']
    });
});

test('При смене препятствия подбор пересчитывает ци, Дао и шанс без изменения игры или бросков', () => {
    const { ctx, g } = setup();
    ctx.run('Math.random = () => { throw new Error("Случайный бросок"); }');
    const select = createTechniqueSelector(ctx, { mode: 'adaptive', techniques: [], maxSlots: 1 });
    g.daoLevel = g.getRequiredDaoLevel() - 1;
    function check(reason, id) {
        const before = JSON.stringify(g);
        assert.deepEqual(select(), { reason, chosen: [id] });
        assert.equal(JSON.stringify(g), before);
    }
    check('qi', 'void_perception');
    g.expedition = {};
    check('dao', 'mirror_soul_art');
    g.expedition = null;
    g.qi = g.qiNeeded();
    check('dao', 'mirror_soul_art');
    g.daoLevel++;
    check('chance', 'six_paths_breathing');
});

test('Контроли исследования выключают только указанный повод для смены', () => {
    const { ctx, g } = setup();
    const policy = { mode: 'adaptive', techniques: [], maxSlots: 1 };
    const choose = flags => createTechniqueSelector(ctx, policy, flags)().chosen[0];
    g.daoLevel = g.getRequiredDaoLevel() - 1;
    g.expedition = {};
    assert.equal(choose({chance:false}), 'mirror_soul_art');
    assert.equal(choose({trip:false}), 'void_perception');
    g.expedition = null;
    g.qi = g.qiNeeded();
    assert.equal(choose({trip:false}), 'mirror_soul_art');
    assert.equal(choose({dao:false}), 'void_perception');
    g.daoLevel++;
    assert.equal(choose({dao:false}), 'six_paths_breathing');
    assert.equal(choose({chance:false}), 'void_perception');
});

test('Бережный подбор сохраняет практику в незанятом месте и меняет технику ради шанса', () => {
    const { ctx, g } = setup();
    g.daoLevel = g.getRequiredDaoLevel();
    g.qi = g.qiNeeded();
    g.equippedTechniques = ['void_perception', 'mirror_soul_art'];
    const select = createTechniqueSelector(ctx, { mode:'adaptive', techniques:[], maxSlots:2 }, {keep:true});
    const target = ['six_paths_breathing', 'void_perception'];
    assert.deepEqual(select().chosen, target);
    g.equippedTechniques = [...target];
    assert.deepEqual(select().chosen, target);
    assert.deepEqual(g.equippedTechniques, target);
});

test('Долголетие сохраняется, пока без него персонаж рискует умереть, второй слот помогает прорыву', () => {
    const { ctx, g } = setup();
    g.daoLevel = g.getRequiredDaoLevel();
    g.qi = g.qiNeeded();
    g.years = g.maxAge(0) + 1;
    assert.ok(g.maxAge() > g.characterAge() + 10);
    const select = createTechniqueSelector(ctx, {
        mode: 'adaptive', techniques: ['void_perception', 'mirror_soul_art'], maxSlots: null
    });
    assert.deepEqual(select(), { reason: 'age', chosen: ['wood_rejuvenation', 'six_paths_breathing'] });
});

test('Уровни и резонанс корня влияют на выбор даже после создания селектора', () => {
    const { ctx, g } = setup();
    g.daoLevel = g.getRequiredDaoLevel();
    const select = createTechniqueSelector(ctx, { mode: 'adaptive', techniques: ['stone_meditation'], maxSlots: 1 });
    g.learnTechnique('stone_meditation');
    assert.deepEqual(select().chosen, ['void_perception']);
    g.spiritualRoot = { elements: ['earth'], qiMultiplier: 1 };
    assert.deepEqual(select().chosen, ['stone_meditation']);
    g.techLevels.void_perception = 12;
    assert.deepEqual(select().chosen, ['void_perception']);
});

const breath = 'basic_breathing', jade = 'jade_meditation', mirror = 'mirror_soul_art';
const adaptive = { mode: 'adaptive', techniques: [breath, jade, mirror], bodies: [] };

function jadeProfile(qi, stones, years = 101) {
    const ctx = createContext();
    const g = ctx.run("Math.random = () => .5; game.reset(); game.selectSpiritualRoot('common'); game.learnStartingTechnique(); game.stop(); game");
    Object.assign(g, { years, birthYear: 0, realmIndex: 5, daoLevel: 8, stones, qi });
    g.joinSect('jade_purity');
    g.learnTechnique(mirror);
    g.techLevels[mirror] = 12;
    ctx.run('saveGame()');
    return ctx.saved();
}

function play(save, years, strategy = adaptive) {
    return runPlaytest({ save, years, strategy, target: '6.1', seed: 12345 }).snapshot;
}

test('С первого года похода адаптивный выбор даёт столько же Дао, сколько ручной выбор «Искусства Зеркальной Души»', () => {
    const save = jadeProfile(0, 100);
    const auto = play(save, 1);
    const manual = play(save, 1, { mode: 'strict', techniques: [breath, mirror], bodies: [] });
    assert.ok(auto.expedition && manual.expedition);
    assert.equal(auto.expedition.locationId, manual.expedition.locationId);
    // Техника 12-го уровня даёт 3 × (1 + 0,0075 × 12 × 1,8) за год.
    assert.ok(Math.abs(auto.daoProgress - 3.486) < 1e-8, `За первый год получено ${auto.daoProgress} Дао`);
    assert.ok(Math.abs(auto.daoProgress - manual.daoProgress) < 1e-8);
});

test('Повторная загрузка без игровых тиков сохраняет выбранную пару техник', () => {
    const first = play(jadeProfile(125800, 0), 0);
    assert.equal(first.equippedTechniques.length, 2);
    let current = first;
    for (let i = 0; i < 2; i++) {
        current = play(current, 0);
        for (const key of ['years', 'qi', 'daoLevel', 'daoProgress']) assert.equal(current[key], first[key]);
        assert.deepEqual([...current.equippedTechniques].sort(), [...first.equippedTechniques].sort());
    }
});

// Одна проверка ресурсов на пятилетней границе. В сохранении уже надеты
// Дыхание и медитация Нефрита, накопление ци только началось.
function playAscension({ enabled = true, auto = false, age = 100, essence = 50, delay = 1 } = {}) {
    const save = jadeProfile(0, 0, age);
    Object.assign(save, { daoLevel: 9, daoEssence: essence, sectMissions: [] });
    save.techLevels[breath] = 5;
    if (auto) {
        save.prestige.lastBody = 'dao_hermit';
        save.prestige.bodyAscensions.dao_hermit = 3;
        save._autoAscendEnabled = true;
    }
    const { result, snapshot } = runPlaytest({
        seed: 12345, save, target: '6.1', years: 1, decisionSeconds: delay,
        strategy: { techniques: [breath, jade], ascendTechniques: enabled, bodies: [] }
    });
    const events = result.lives[0].techniqueHistory.filter(row => row.reason === 'ascendTechnique');
    return { result, snapshot, events };
}

test('Вознесение техник включено по умолчанию и допускает только логический переключатель', () => {
    const choices = catalog(createContext());
    assert.equal(normalizePolicy({}, choices).ascendTechniques, true);
    assert.equal(normalizePolicy({ ascendTechniques:false }, choices).ascendTechniques, false);
    assert.throws(() => normalizePolicy({ ascendTechniques:'false' }, choices), /ascendTechniques/);
});

test('Ручное вознесение тратит эссенцию, учитывается как один клик и оставляет снимок до нового обучения', () => {
    for (const delay of [0, 1]) {
        const { result, snapshot, events } = playAscension({ delay });
        const control = playAscension({ delay, enabled:false }).result.input;
        assert.equal(result.input.byAction.ascendTechnique, 1);
        assert.equal(result.input.clicks, control.clicks + 1);
        assert.equal(result.input.paused, control.paused);
        assert.equal(events.length, 1);
        assert.deepEqual(events[0].ascension, { id:breath, from:'common', to:'uncommon', essence:50 });
        assert.equal(events[0].age, 100);
        assert.equal(events[0].levels[breath], 1);
        assert.equal(result.lives[0].techniqueHistory[0].levels[breath], 5);
        assert.equal(snapshot.techAscendedTiers[breath], 'uncommon');
        assert.equal(snapshot.daoEssence, 0);
        assert.ok(snapshot.techXP[breath] > 0);
        assert.equal(snapshot.techniqueHistory, undefined);
    }
});

test('Бот не нажимает кнопку без разрешения, вне пятилетней проверки или при нехватке эссенции', () => {
    for (const options of [{ enabled:false }, { age:101 }, { essence:49 }]) {
        const { result, snapshot, events } = playAscension(options);
        assert.equal(result.input.byAction.ascendTechnique, undefined);
        assert.equal(events.length, 0);
        assert.equal(snapshot.techLevels[breath], 5);
        assert.equal(snapshot.daoEssence, options.essence ?? 50);
    }
});

test('Автовознесение Отшельника ★3 работает отдельно от решений бота, попадает в историю без клика', () => {
    const { result, snapshot, events } = playAscension({ enabled:false, auto:true, essence:20 });
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].ascension, { id:breath, from:'common', to:'uncommon', essence:20 });
    assert.equal(events[0].age, 101);
    assert.equal(snapshot.techAscendedTiers[breath], 'uncommon');
    assert.equal(snapshot.daoEssence, 0);
    assert.equal(result.input.byAction.ascendTechnique, undefined);
});

// Решение с резервом на испытание принимается внутри плана маршрута.
// Оставляем настоящие цены, ограничения игры, расчёт времени и списание.
function ascensionTurn({ ids = [breath], realm = 6, reserve = 0 } = {}) {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.reset(); game.selectSpiritualRoot('common'); game");
    Object.assign(g, {years:100, birthYear:0, realmIndex:realm, spirit:1000, daoEssence:2000,
        sect:{id:'jade_purity', rank:0, contribution:0}});
    g.daoLevel = g.getRequiredDaoLevel();
    for (const id of ids) {
        assert.ok(g.learnTechnique(id));
        g.techLevels[id] = ctx.run('TECHNIQUES').find(t => t.id === id).maxLevel;
    }
    const policy = normalizePolicy({ techniques:ids, bodies:[] }, catalog(ctx));
    const history = trackTechniques(g, policy);
    const log = history.begin();
    history.record('import', true);
    const plan = {
        join() {}, adjustTechniques() {}, busy:() => true, saveStones:() => true,
        prepare:() => true, reserveEssence:() => reserve
    };
    const bot = createStrategy(ctx, {policy, history, plan});
    let seconds = 0;
    g.start();
    const input = measureInput(g, 1, () => { seconds++; });
    return {
        g, run: () => input.play(bot.act),
        seconds: () => seconds, ascensions: () => log.filter(row => row.ascension),
        tryAgain: id => input.play(() => g.ascendTechnique(id))
    };
}

test('Цена учитывает скидку и неприкосновенный остаток. Отказ не стоит секунды и не дублирует запись', () => {
    const turn = ascensionTurn({ reserve:30 });
    const { g } = turn;
    g.prestige.lastBody = 'dao_hermit';
    g.daoEssence = 64;
    assert.equal(g.getTechAscendInfo(breath).essence, 35);
    turn.run();
    assert.equal(g.daoEssence, 64);
    assert.equal(turn.seconds(), 0);
    g.daoEssence++;
    turn.run();
    assert.equal(g.daoEssence, 30);
    assert.equal(turn.tryAgain(breath), false);
    assert.equal(turn.seconds(), 1);
    assert.equal(turn.ascensions().length, 1);
    assert.equal(turn.ascensions()[0].ascension.essence, 35);
});

test('Бот расходует пилюлю только при экономии полных 120 и записывает фактическую оплату', () => {
    const id = 'stone_meditation';
    for (const [body, cost, use] of [['peasant',30,true], ['dao_hermit',105,false]]) {
        const turn = ascensionTurn({ids:[id], reserve:10});
        const { g } = turn;
        g.prestige.lastBody = body;
        g.receiveMoonBatches([{id:'ascend',techId:id,count:1}]);
        g.daoEssence = cost + 9;
        turn.run();
        assert.equal(turn.ascensions().length,0);
        assert.equal(g.getMoonSupply('ascend',id),1);
        g.daoEssence++;
        turn.run();
        assert.equal(turn.ascensions().length,1);
        assert.equal(g.daoEssence,10);
        assert.equal(g.getMoonSupply('ascend',id),use ? 0 : 1);
        const event = turn.ascensions()[0].ascension;
        assert.equal(event.essence,cost);
        assert.equal(!!event.pill,use);
    }
});

test('Перед готовым прорывом, без максимума, с запретом эпохи или ступени бот сохраняет ресурсы', () => {
    const cases = [
        [breath, 6, g => { g.qi = g.qiNeeded(); }],
        [breath, 6, g => { g.techLevels[breath]--; }],
        [breath, 6, g => { g.unequipTechnique(breath); }],
        [breath, 6, g => { g._pendingInsightXP = { [breath]:5 }; }],
        [breath, 6, g => { g.flags.abyssDemonChoice = 'pending'; }],
        [breath, 6, g => { g.gameOver = true; }],
        [breath, 6, g => { g.pendingRebirth = {}; }],
        ['wood_rejuvenation', 6, g => assert.ok(g.getTechAscendInfo('wood_rejuvenation').locked)],
        ['six_paths_breathing', 12, g => assert.ok(g.getTechAscendInfo('six_paths_breathing').eraLocked)]
    ];
    for (const [id, realm, prepare] of cases) {
        const turn = ascensionTurn({ ids:[id], realm });
        prepare(turn.g);
        turn.run();
        assert.equal(turn.g.daoEssence, 2000, id);
        assert.equal(turn.ascensions().length, 0, id);
    }
});

test('При нехватке времени бот пропускает даже доступное вознесение и проверяет новый предел жизни', () => {
    const id = 'wood_rejuvenation';
    for (const margin of [-5, 50, 1000]) {
        const turn = ascensionTurn({ ids:[id], realm:8 });
        const { g } = turn;
        const info = g.getTechAscendInfo(id);
        g.years = Math.floor((info.ageAfter - margin)/5)*5;
        assert.ok(g.characterAge() < g.maxAge());
        assert.equal(g.getTechAscendInfo(id).lethal, margin < 0);
        turn.run();
        assert.equal(turn.ascensions().length, margin === 1000 ? 1 : 0);
    }
});

test('За одно решение повышается только одна активная техника с приоритетом текущего ресурса', () => {
    const qi = 'void_perception';
    for (const missingDao of [true, false]) {
        const turn = ascensionTurn({ids:[qi, mirror], realm:9});
        if (missingDao) turn.g.daoLevel--;
        turn.run();
        assert.deepEqual(turn.ascensions().map(row => row.ascension.id), [missingDao ? mirror : qi]);
        assert.equal(turn.g.daoEssence, 1300);
    }
});

test('Подготовка к Скрытой оставляет три освоенные техники, доступные после предательства Нефрита', () => {
    const {ctx,g} = setup();
    const {prepareHiddenSet} = require('../tools/playtest-techniques');
    const list = ctx.run("TECHNIQUES");
    const carry = ['basic_breathing','stone_meditation','iron_body'];
    for (const id of carry) {
        if (!g.hasTechnique(id)) g.learnTechnique(id);
        g.techLevels[id] = list.find(t=>t.id===id).maxLevel;
    }
    ctx.run("TECHNIQUES.push(SECT_TECHNIQUES.jade_meditation)");
    g.learnTechnique('jade_meditation');
    g.techLevels.jade_meditation = list.find(t=>t.id==='jade_meditation').maxLevel;
    g.techLevels.basic_breathing=1;
    g.flags.ascendedTechniques={basic_breathing:true};
    const chosen = ['jade_meditation','mirror_soul_art','wood_rejuvenation'];
    const state=JSON.stringify(g);
    prepareHiddenSet(g, list, chosen);
    assert.deepEqual(new Set(chosen),new Set(carry));
    assert.equal(JSON.stringify(g),state);
    const two=['void_perception','mirror_soul_art'];
    prepareHiddenSet(g,list,two);
    assert.equal(two.length,2);
    assert.ok(two.every(id=>carry.includes(id)));
});

test('После отката в Скрытой бот собирает четыре освоенные техники, не нарушая приоритет долголетия', () => {
    const {ctx,g} = setup();
    const {prepareHiddenSet} = require('../tools/playtest-techniques');
    const list=ctx.run('TECHNIQUES');
    g.sect={id:'hidden_hermit'};
    g.flags.hiddenRecovery={realm:7, sub:3};
    const carry=['basic_breathing','stone_meditation','iron_body','thunder_fist'];
    for (const id of carry) {
        if (!g.hasTechnique(id)) g.learnTechnique(id);
        g.techLevels[id]=list.find(t=>t.id===id).maxLevel;
    }
    const chosen=['void_perception','wood_rejuvenation','six_paths_breathing','mirror_soul_art','basic_breathing'];
    prepareHiddenSet(g,list,chosen);
    assert.deepEqual(new Set(chosen),new Set([...carry,'wood_rejuvenation']));
    g.years=g.maxAge()-5;
    const urgent=['wood_rejuvenation','void_perception'];
    prepareHiddenSet(g,list,urgent);
    assert.deepEqual(urgent,['wood_rejuvenation','void_perception']);
    assert.throws(()=>normalizePolicy({prepareHidden:1},catalog(ctx)),/prepareHidden/);
});

test('Подготовка Скрытой выбирает короткую оставшуюся тренировку и уважает флаг стратегии', () => {
    const {ctx,g}=setup();
    const list=ctx.run('TECHNIQUES');
    for (const id of ['basic_breathing','stone_meditation','iron_body']) {
        if (!g.hasTechnique(id)) g.learnTechnique(id);
        g.techLevels[id]=list.find(t=>t.id===id).maxLevel;
    }
    g.techLevels.iron_body--;
    g.techXP.iron_body=g.techXpNeeded('iron_body')-1;
    g.sect={id:'hidden_hermit'};
    g.prestige.karmaUpgrades.techSlots=1;
    const equip = (prepareHidden,mode='adaptive')=>{
        const policy=normalizePolicy({sectDefense:true,prepareHidden,mode},catalog(ctx));
        const bot=createStrategy(ctx,{sect:'hidden_hermit',policy,history:{record(){}},
            select:()=>({chosen:['wood_rejuvenation','mirror_soul_art','void_perception'],reason:'dao'})});
        bot.equipTechniques();
        return Array.from(g.equippedTechniques).sort();
    };
    const ordinary=['mirror_soul_art','void_perception','wood_rejuvenation'];
    assert.deepEqual(equip(false),ordinary);
    assert.deepEqual(equip(true,'strict'),ordinary);
    assert.deepEqual(equip(true),['basic_breathing','iron_body','stone_meditation']);
});
