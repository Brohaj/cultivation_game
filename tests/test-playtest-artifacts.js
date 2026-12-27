const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');
const { createArtifactManager } = require('../tools/playtest-artifacts');
const { runPlaytest } = require('../tools/playtest');

function setup(options = {}) {
    const ctx = createContext();
    const g = ctx.run("Math.random = () => .5; game");
    g.realmIndex = 6;
    g.joinSect('jade_purity');
    g.receiveMoonBatches([{id:'extract', count:1}]);
    function add(id, slot, effects, enhance = 0) {
        const art = Object.assign(g.generateArtifact('common', slot), { id, effects, enhance });
        assert.ok(g.addArtifact(art));
        return art;
    }
    const manager = createArtifactManager(ctx, { artifactSets: true, artifactFusion: true, ...options });
    return { ctx, g, add, manager };
}

test('Бот меняет комплекты под ци, Дао, поход и прорыв без лишних переодеваний и бросков', () => {
    const { ctx, g, add, manager } = setup();
    add('meditation', 'treasure', { qi: 8 });
    add('training', 'treasure', { techXpSpeed: 8 });
    add('sword', 'weapon', { combatPower: 6 });
    add('breath', 'weapon', { qi: 5 });
    add('chance', 'accessory', { breakthroughBonus: .8 });
    add('flow', 'accessory', { qi: 5 });
    const inventory = JSON.stringify(g.artifacts);
    ctx.run('Math.random = () => { throw new Error("Случайный бросок при подборе"); }');
    let changes = 0;
    const equip = g.equipArtifact.bind(g);
    g.equipArtifact = id => { changes++; return equip(id); };
    const choices = [
        ['qi', 'treasure', 'meditation'], ['dao', 'treasure', 'training'],
        ['combat', 'weapon', 'sword'], ['breakthrough', 'accessory', 'chance'],
        ['qi', 'accessory', 'flow']
    ];
    for (const [mode, slot, id] of choices) {
        manager.equip(mode);
        assert.equal(g.equippedArtifacts[slot]?.id, id, mode);
        const before = changes;
        manager.equip(mode);
        assert.equal(changes, before, mode);
    }
    assert.ok(changes >= 5);
    assert.equal(JSON.stringify(g.artifacts), inventory);
});

test('При угрозе старости бот сохраняет броню долголетия даже при смене цели', () => {
    const { g, add, manager } = setup();
    add('age', 'armor', { lifespan: 5 });
    add('qi', 'armor', { qi: 5 });
    manager.equip('qi');
    assert.equal(g.equippedArtifacts.armor.id, 'qi');
    g.years = g.birthYear + g.maxAge() - 1;
    manager.equip('lifespan');
    for (const mode of ['qi', 'dao', 'combat', 'breakthrough', 'legacy']) {
        manager.equip(mode);
        assert.equal(g.equippedArtifacts.armor.id, 'age', mode);
        assert.ok(g.maxAge() > g.characterAge() + 1);
    }
});

test('Перед рассеиванием бот учитывает карму и доступное наследование заточенной вещи', () => {
    const { g, add, manager } = setup();
    add('karma', 'accessory', { karmaBonus: 4 }, 5);
    add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
    manager.equip('breakthrough');
    const base = g.calculateKarma(false);
    manager.equip('legacy');
    assert.equal(g.equippedArtifacts.accessory.id, 'karma');
    assert.ok(g.calculateKarma(false) > base);
    g.prestige.karmaUpgrades.artifactMemory = 1;
    manager.equip('legacy');
    assert.equal(g.getArtifactInheritance('peasant').worn[0]?.id, 'chance');
});

test('Слияние расходует только лишний +10, оставляет комплект для ци и списывает цену один раз', () => {
    const { g, add, manager } = setup();
    const keep = add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
    const reserve = add('flow', 'accessory', { qi: 5 }, 10);
    const donor = add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
    g.daoEssence = g.artifactDust = 1000;
    assert.ok(g.equipArtifact(keep.id));
    const calls = [];
    const fuse = g.fuseArtifacts.bind(g);
    g.fuseArtifacts = (id, other) => { calls.push([id, other]); return fuse(id, other); };
    manager.manage();
    manager.manage();
    assert.deepEqual(calls, [[keep.id, donor.id]]);
    assert.equal(manager.stats.fusions, 1);
    assert.equal(keep.transcend, 1);
    assert.equal(keep.enhance, 10);
    assert.equal(g.daoEssence, 950);
    assert.equal(g.artifactDust, 975);
    assert.equal(g.getMoonSupply('extract'), 0);
    assert.ok(g.artifacts.includes(reserve));
    assert.ok(!g.artifacts.includes(donor));
    manager.equip('qi');
    assert.equal(g.equippedArtifacts.accessory.id, reserve.id);
    manager.equip('breakthrough');
    assert.equal(g.equippedArtifacts.accessory.id, keep.id);
});

test('Бот доводит пару с +9 до слияния, даже когда слабая заготовка получена первой', () => {
    const { ctx, g, add, manager } = setup();
    // У обоих нет ци. Равенство на медитации не делает слабый предмет частью второго комплекта.
    add('spare', 'accessory', { breakthroughBonus: .6 }, 9);
    const keep = add('chance', 'accessory', { breakthroughBonus: .8 }, 9);
    g.stones = 20000;
    g.daoEssence = g.artifactDust = 2000;
    ctx.run('Math.random = () => 0');
    for (let i = 0; i < 5 && !manager.stats.fusions; i++) {
        manager.manage();
        g.years += 5;
    }
    assert.equal(manager.stats.fusions, 1);
    assert.equal(keep.enhance, 10);
    assert.equal(keep.transcend, 1);
    assert.equal(g.daoEssence, 2000 - 350 * 2 - 50);
    assert.equal(g.artifactDust, 2000 - 350 * 2 - 25);
});

test('Контроль заточки тратит свитки только перед оплаченной попыткой и сохраняет пару без слияния', () => {
    const { ctx, g, add, manager } = setup({ artifactForge: true, artifactFusion: false });
    const keep = add('chance', 'accessory', { breakthroughBonus: .8 }, 9);
    add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
    const cost = g.getEnhanceCost(keep);
    g.stones = 20000;
    g.daoScrolls = 2;
    g.daoEssence = g.artifactDust = 0;
    manager.manage();
    assert.equal(g.daoScrolls, 2);
    assert.equal(manager.stats.attempts, 0);

    g.daoEssence = g.artifactDust = 2000;
    ctx.run('Math.random = () => .999');
    manager.manage();
    assert.equal(g.stones, 20000 - cost.croneStones);
    assert.equal(g.daoScrolls, 0);
    assert.equal(g.scrollFailstacksApplied, 2);
    assert.equal(keep.enhance, 9);
    ctx.run('Math.random = () => 0');
    manager.manage();
    assert.equal(g.scrollFailstacksApplied, 0);
    assert.equal(keep.enhance, 10);
    assert.equal(manager.stats.attempts, 2);
    assert.equal(manager.stats.successes, 1);
    assert.equal(manager.stats.fusions, 0);
    assert.equal(g.artifacts.length, 2);
});

test('Эликсир заменяет камни с +7, при безопасной заточке Кузнеца остаётся в запасе', () => {
    for (const smith of [true,false]) {
        const {ctx,g,manager,add} = setup();
        if (smith) {
            g.prestige.lastBody = 'ancient_smith';
            g.prestige.bodyAscensions.ancient_smith = 3;
        }
        g.stones = 0;
        g.daoEssence = g.artifactDust = 2000;
        g.receiveMoonBatches([{id:'guard',count:2}]);
        const a = add('gem','accessory',{breakthroughBonus:1},6);
        ctx.run('Math.random=()=>0');
        manager.manage();
        assert.equal(a.enhance,7);
        assert.equal(g.getMoonSupply('guard'),2);
        manager.manage();
        assert.equal(a.enhance,8);
        assert.equal(g.getMoonSupply('guard'),smith ? 2 : 1);
        manager.manage();
        assert.equal(a.enhance,9);
        assert.equal(g.getMoonSupply('guard'),smith ? 1 : 0);
        assert.equal(g.stones,0);
    }
});

test('Бот сохраняет Второе Дыхание надетым и не разбирает его в инвентаре', () => {
    for (const artifactSets of [false,true]) {
        const {g,manager,add} = setup({artifactSets});
        assert.ok(g.grantSecondBreath());
        const breath = g.equippedArtifacts.treasure;
        add('mirror','treasure',{qi:30,techXpSpeed:80},10);
        g.daoEssence = g.artifactDust = 3000;
        for (const mode of ['qi','dao','combat','breakthrough','legacy']) {
            manager.equip(mode);
            manager.manage();
            assert.equal(g.equippedArtifacts.treasure.id,breath.id);
            assert.equal(manager.previewCombat().equippedArtifacts.treasure.id,breath.id);
        }
        g.unequipArtifact('treasure');
        manager.manage();
        assert.ok(g.artifacts.includes(breath));
        assert.equal(breath.enhance,0);
    }
});

test('Бот ждёт недостающие материалы и не разбирает уже готовую пару', () => {
    const { g, add, manager } = setup();
    const keep = add('age', 'armor', { lifespan: 5 }, 10);
    const donor = add('spare', 'armor', { lifespan: 3.5 }, 10);
    for (const [essence, dust] of [[49, 25], [50, 24]]) {
        g.daoEssence = essence;
        g.artifactDust = dust;
        manager.manage();
        assert.equal(manager.stats.fusions, 0);
        assert.equal(keep.transcend, 0);
        assert.equal(g.daoEssence, essence);
        assert.equal(g.artifactDust, dust);
        assert.ok(g.artifacts.includes(donor));
    }
    g.daoEssence = g.artifactDust = 1000;
    manager.manage();
    assert.equal(manager.stats.fusions, 1);
});

test('Смена комплектов и слияние отключаются независимо', () => {
    const noFusion = setup({ artifactFusion: false });
    noFusion.add('flow', 'accessory', { qi: 5 }, 10);
    noFusion.add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
    noFusion.add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
    noFusion.g.daoEssence = noFusion.g.artifactDust = 1000;
    noFusion.manager.manage();
    noFusion.manager.equip('breakthrough');
    assert.equal(noFusion.g.equippedArtifacts.accessory.id, 'chance');
    noFusion.manager.equip('qi');
    assert.equal(noFusion.g.equippedArtifacts.accessory.id, 'flow');
    assert.equal(noFusion.manager.stats.fusions, 0);

    const fixed = setup({ artifactSets: false });
    fixed.add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
    fixed.add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
    fixed.g.daoEssence = fixed.g.artifactDust = 1000;
    fixed.manager.manage();
    fixed.add('flow', 'accessory', { qi: 5 }, 10);
    fixed.manager.equip('qi');
    assert.equal(fixed.g.equippedArtifacts.accessory.id, 'chance');
    assert.equal(fixed.manager.stats.fusions, 1);
});

test('Бот не меняет снаряжение и не проводит слияние после закрытия жизни', () => {
    for (const closed of [{ gameOver: true }, { pendingRebirth: { naturalDeath: false } }]) {
        const { g, add, manager } = setup();
        add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
        add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
        g.daoEssence = g.artifactDust = 1000;
        Object.assign(g, closed);
        const before = JSON.stringify(g);
        manager.equip('breakthrough');
        manager.manage();
        assert.equal(JSON.stringify(g), before);
        assert.equal(manager.stats.fusions, 0);
    }
});

test('Стратегия из JSON меняет выбор бота при продолжении одной и той же жизни', () => {
    const { ctx, g, add } = setup();
    g.years = g.birthYear + 100;
    g.daoLevel = g.getRequiredDaoLevel();
    g.daoEssence = g.artifactDust = 1000;
    add('chance', 'accessory', { breakthroughBonus: .8 }, 10);
    add('spare', 'accessory', { breakthroughBonus: .6 }, 10);
    ctx.run('saveGame()');
    const save = ctx.saved();
    const play = strategy => runPlaytest({ save, years: 1, strategy }).snapshot;
    for (const key of ['artifactSets', 'artifactForge', 'artifactFusion']) {
        assert.throws(() => play({ [key]: 'yes' }), new RegExp(key));
    }
    const grade = state => state.artifacts.find(a => a.id === 'chance').transcend;
    assert.equal(grade(play({ artifactSets: false, artifactFusion: false })), 0);
    assert.equal(grade(play({ artifactSets: true, artifactFusion: true })), 1);
    assert.equal(grade(save), 0);
    assert.equal(save.artifacts.length, 2);
});

function tripProfile(canAfford) {
    const { ctx, g, add } = setup();
    const cave = ctx.run("LOCATIONS.find(loc => loc.id === 'beast_cave')");
    // Углублённый Лес не подходит по цене и опасности. Проверяем именно
    // смену оружия ради доступной Пещеры, независимо от оценки добычи.
    g.ascendedLocations.spirit_forest = 1;
    g.years = g.birthYear + 101;
    g.stones = canAfford ? g.getExpeditionEntry(cave).cost : 0;
    g.daoLevel = g.getRequiredDaoLevel() - 1;
    g.strength = g.getEffectiveDangerLevel(cave) - 2;
    add('breath', 'weapon', { qi: 5 });
    add('sword', 'weapon', { combatPower: 6 });
    assert.ok(g.equipArtifact('breath'));
    assert.ok(g.getExpeditionFailChance(cave) > 0);
    ctx.run('saveGame()');
    return ctx.saved();
}

function oneYear(save) {
    return runPlaytest({ save, years: 1, strategy: { artifactSets: true } });
}

test('Бот не меняет оружие ради похода, на который не хватает камней', () => {
    const { result, snapshot } = oneYear(tripProfile(false));
    assert.equal(snapshot.expedition, null);
    assert.equal(snapshot.equippedArtifacts.weapon.id, 'breath');
    assert.equal(result.lives[0].artifactStats.swaps, 0);
});

test('Бот выбирает безопасный поход с мечом и возвращает меч при загрузке в пути', () => {
    const { snapshot } = oneYear(tripProfile(true));
    assert.equal(snapshot.expedition.locationId, 'beast_cave');
    assert.equal(snapshot.equippedArtifacts.weapon.id, 'sword');
    const ctx = createContext(snapshot);
    const g = ctx.run('applyLoadedState(loadGame()); game');
    assert.equal(g.getExpeditionFailChance(), 0);
    assert.ok(g.equipArtifact('breath'));
    assert.ok(g.getExpeditionFailChance() > 0);
    ctx.run('saveGame()');
    const next = oneYear(ctx.saved());
    assert.equal(next.snapshot.expedition.startYear, snapshot.expedition.startYear);
    assert.equal(next.snapshot.equippedArtifacts.weapon.id, 'sword');
    assert.equal(next.result.lives[0].artifactStats.swaps, 1);
});
