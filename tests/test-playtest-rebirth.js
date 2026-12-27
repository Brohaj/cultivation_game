const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');
const { planRebirth } = require('../tools/playtest-rebirth');
const { createSoulPlan } = require('../tools/playtest-soul');
const { catalog, normalizePolicy } = require('../tools/playtest-policy');
const { measureInput } = require('../tools/playtest-input');

const policy = { bodies: [], karma: [], ascendBodies: false, inherit: [], buySlots: true, maxSlots: null };

function player(karma = 0) {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.selectSpiritualRoot('common'); game.learnStartingTechnique(); game");
    g.prestige.karma = karma;
    return g;
}

test('Быстрый путь резервирует полную цену очищения. Накопление кармы начинается и при нехватке', () => {
    for (const [soulPath, delta, spent] of [
        ['fast', 0, 0], ['fast', 5, 5], ['fast', -1, 5], ['karma', -1, 0], ['ignore', 0, 5]
    ]) {
        const g = player();
        g.prestige.soulTainted = true;
        g.prestige.karma = g.getSoulCleansing().karma.cost + delta;
        const soul = createSoulPlan(g, {soulPath});
        const meta = planRebirth(g, {...policy, karma:['wealth']}, soul);
        assert.equal(meta.karmaSpent, spent, soulPath + ' ' + delta);
        assert.ok(g.isSoulTainted());
    }
});

test('Бот выбирает первое открытое тело и лучший доступный корень, иначе начинает Крестьянином', () => {
    for (const unlocked of [false, true]) {
        const g = player();
        g.realmIndex = 4;
        if (unlocked) g.milestones.push('stones_100');
        const meta = planRebirth(g, { ...policy, bodies: ['fortune_child', 'merchant_son'] });
        assert.equal(meta.body, unlocked ? 'merchant_son' : 'peasant');
        assert.equal(g.prestige.lastBody, meta.body);
        assert.equal(meta.root, g.spiritualRoot.id);
        assert.equal(g.spiritualRoot.qiMultiplier, Math.max(...g.getAvailableRoots().map(r => r.qiMultiplier)));
        assert.equal(meta.startingTechnique, 'basic_breathing');
        assert.ok(g.hasTechnique(meta.startingTechnique));
        assert.equal(meta.karmaSpent, 0);
    }
});

test('Повторные покупки используют фактическую цену каждого уровня, пропуская недоступные и слишком дорогие', () => {
    const g = player(17);
    const meta = planRebirth(g, { ...policy, karma: ['pastLifeBook', 'wealth', 'memory', 'wealth', 'wealth'] });
    assert.deepEqual(meta.purchases, [{ id: 'wealth', level: 1, cost: 5 }, { id: 'wealth', level: 2, cost: 10 }]);
    assert.deepEqual([meta.karmaBefore, meta.karmaSpent, meta.karmaAfter], [17, 15, 2]);
    assert.equal(g.prestige.karma, 2);
    assert.equal(g.prestige.karmaSpent, 15);
});

test('Бот выбирает специализацию, течение и школу после покупок. Меню не расходует игровое время', () => {
    const g = player(200);
    g.realmIndex = 5;
    g.milestones.push('realm_4');
    g.prestige.daoLevels = {jade_purity:18, crimson_flame:12};
    const input = measureInput(g, 1, () => assert.fail('Время шло в меню'));
    const karmaChoices = {focus:'spirit', flow:'dao', school:'crimson_flame'};
    const cfg = normalizePolicy({...policy, karmaChoices,
        karma:['memory','memory','enlightenment','daoCall']}, catalog(createContext()));
    const result = planRebirth(g, cfg);
    input.rebirth(result);
    assert.deepEqual(result.karmaChoices, karmaChoices);
    assert.deepEqual({...g.flags.karmaChoices}, karmaChoices);
    assert.equal(g.getDaoMemoryLimit('crimson_flame'), 10);
    assert.equal(g.getDaoMemoryLimit('jade_purity'), 8);
    assert.equal(g.daoLevel, 0);
    assert.equal(input.stats.byAction.setKarmaChoice, 3);
    assert.equal(input.stats.paused, input.stats.clicks);
});

test('Недоступная специализация пропускается, заранее выбранное течение сохраняется', () => {
    const g = player();
    Object.assign(g.prestige.karmaUpgrades, {memory:1, enlightenment:1});
    g.beginRebirth(false);
    assert.ok(g.setKarmaChoice('flow', 'dao'));
    const result = planRebirth(g, {...policy, karmaChoices:{focus:'luck', school:'hidden_hermit'}});
    assert.deepEqual(result.karmaChoices, {focus:'even', flow:'dao', school:''});
    assert.equal(result.karmaSelections, 0);
});

test('Стратегия отклоняет опечатки в настройках кармы до начала игры', () => {
    const choices = catalog(createContext());
    for (const karmaChoices of [null, [], {stat:'luck'}, {focus:'qi'}, {flow:'fast'}, {school:'unknown'}])
        assert.throws(() => normalizePolicy({karmaChoices}, choices), /karmaChoices/);
});

test('Предел слотов учитывает базовые и купленные места. Запрет новых покупок сохраняет старые', () => {
    for (const [buySlots, maxSlots, added] of [[false, null, 0], [true, 2, 0], [true, 4, 1], [true, null, 2]]) {
        const g = player(500);
        g.prestige.karmaUpgrades.techSlots = 1;
        const before = g.getMaxTechSlots();
        const meta = planRebirth(g, { ...policy, buySlots, maxSlots, karma: ['techSlots', 'techSlots', 'wealth'] });
        assert.equal(g.getMaxTechSlots(), before + added);
        assert.equal(meta.techSlots, before + added);
        assert.equal(meta.purchases.filter(p => p.id === 'techSlots').length, added);
        assert.equal(meta.purchases.at(-1).id, 'wealth');
    }
});

test('Вознесение тела оплачивается отдельно от кармических улучшений и требует зачётной жизни тела', () => {
    for (const [ascendBodies, lives, success] of [[false, 1, false], [true, 0, false], [true, 1, true]]) {
        const g = player(200);
        g.realmIndex = 5;
        g.milestones.push('ten_breakthroughs');
        g.prestige.qualifiedRebirths = 1;
        g.prestige.bodyLives.alchemist_heir = lives;
        const cost = g.getBodyAscendCost('alchemist_heir');
        const meta = planRebirth(g, { ...policy, ascendBodies, bodies: ['alchemist_heir'] });
        assert.equal(meta.body, 'alchemist_heir');
        assert.equal(meta.ascended, success);
        assert.equal(g.getBodyAscensionLevel(meta.body), success ? 1 : 0);
        assert.equal(meta.ascensionCost, success ? cost : 0);
        assert.equal(meta.karmaSpent, meta.ascensionCost);
        assert.deepEqual(meta.purchases, []);
    }
});

test('Книга запечатывает приоритетный свиток выше стартовой ступени и выдаёт временное Дыхание', () => {
    for (const book of [false, true]) {
        const g = player(200);
        g.learnTechnique('iron_body');
        g.learnTechnique('wood_rejuvenation');
        g.milestones.push('three_techniques');
        const karma = book ? ['pastLifeBook', 'pathMemory'] : ['pathMemory'];
        const meta = planRebirth(g, { ...policy, karma, inherit: ['wood_rejuvenation', 'iron_body'] });
        assert.deepEqual(meta.inheritOptions, book ? ['basic_breathing', 'iron_body', 'wood_rejuvenation'] : []);
        assert.equal(meta.startingTechnique, 'basic_breathing');
        assert.equal(g.flags.bookPage?.id, book ? 'wood_rejuvenation' : undefined);
        assert.ok(g.hasTechnique(meta.startingTechnique));
        assert.equal(g.hasTechnique('wood_rejuvenation'), false);
    }
});

test('После жизни с Железным Телом Книга позволяет снова выбрать Дыхание первым', () => {
    const g = player(200);
    g.learnTechnique('iron_body');
    g.milestones.push('three_techniques');
    const first = planRebirth(g, { ...policy, karma: ['pastLifeBook', 'pathMemory'], inherit: ['iron_body'] });
    assert.equal(first.startingTechnique, 'iron_body');
    assert.equal(g.hasTechnique('basic_breathing'), false);
    g.years += 150;
    g.realmIndex = 4;
    const second = planRebirth(g, { ...policy, inherit: ['basic_breathing', 'iron_body'] });
    assert.equal(second.startingTechnique, 'basic_breathing');
    for (const life of [first, second]) assert.deepEqual([...life.inheritOptions].sort(), ['basic_breathing', 'iron_body']);
});

test('Пустой список наследования оставляет Дыхание, а прежний выбор игрока переживает загрузку', () => {
    const ctx = createContext();
    ctx.run(`game.realmIndex=4; game.milestones=['stones_100']; game.prestige.karmaUpgrades={pastLifeBook:1,pathMemory:1};
        game.learnTechnique('basic_breathing'); game.learnTechnique('iron_body');
        game.beginRebirth(false); game.pendingRebirth.bodyId='merchant_son'; saveGame();`);
    for (const chosen of [false, true]) {
        if (chosen) assert.ok(ctx.run("game.chooseInheritedTechnique('iron_body', 'merchant_son')"));
        const saved = ctx.saved();
        const loaded = createContext(saved);
        const g = loaded.run('applyLoadedState(loadGame()); game');
        const meta = planRebirth(g, { ...policy, bodies: ['peasant'] });
        assert.equal(meta.body, 'merchant_son');
        assert.equal(meta.karmaBefore, saved.prestige.karma);
        assert.equal(meta.startingTechnique, chosen ? 'iron_body' : 'basic_breathing');
    }
});
