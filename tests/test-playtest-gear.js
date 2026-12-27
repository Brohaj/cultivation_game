const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');
const {createArtifactManager} = require('../tools/playtest-artifacts');

function setup(policy = {}, reserve = {}) {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game");
    Object.assign(g, {realmIndex:6, subLevel:1, daoLevel:8, luck:9, stones:0, daoEssence:0, artifactDust:0});
    const gear = createArtifactManager(ctx, {artifactSets:true, ...policy}, () => reserve);
    function add(id, slot, effects, enhance = 0, tier = 'common') {
        const art = Object.assign(g.generateArtifact(tier, slot), {id, effects, enhance});
        assert.ok(g.addArtifact(art));
        return art;
    }
    return {ctx,g,gear,add};
}

test('Броня учитывает действующий уровень Круга и новый аксессуар на этом же броске', () => {
    const {g,gear,add} = setup();
    g.realmIndex = 4;
    const ward = add('ward','armor',{demonReduction:5});
    const retention = add('keep','armor',{qiRetention:.27});
    g.prestige.unlockedFormations.push('wardCircle');
    assert.ok(g.selectFormation('wardCircle'));
    g.formations.wardCircle = 8;
    assert.equal(g.getEffectiveDemonChance(),0);
    gear.equip('breakthrough');
    assert.equal(g.equippedArtifacts.armor,retention);
    g.daoLevel = 2;
    assert.ok(g.getEffectiveDemonChance() > 0);
    gear.equip('breakthrough');
    assert.equal(g.equippedArtifacts.armor,ward);
    const charm = add('charm','accessory',{breakthroughBonus:4.8},10,'divine');
    gear.equip('breakthrough');
    assert.equal(g.equippedArtifacts.accessory,charm);
    assert.equal(g.equippedArtifacts.armor,retention);
    assert.equal(g.getEffectiveDemonChance(),0);
});

test('При одинаковом остаточном риске выгоднее броня с удержанием, при угрозе старости важнее срок жизни', () => {
    const {g,gear,add} = setup();
    g.realmIndex = 4;
    add('ward','armor',{demonReduction:10});
    const both = add('both','armor',{demonReduction:7,qiRetention:.2});
    const life = add('life','armor',{lifespan:8});
    gear.equip('breakthrough');
    assert.equal(g.equippedArtifacts.armor,both);
    assert.equal(g.getEffectiveDemonChance(),0);
    g.years = g.birthYear + g.maxAge() - 2;
    gear.equip('breakthrough');
    assert.equal(g.equippedArtifacts.armor,life);
});

test('При одинаковой заточке сильнее находка. Пока она слаба, прежняя вещь остаётся в комплекте', () => {
    for (const artifactForge of [true,false]) {
        const {ctx,g,gear,add} = setup({artifactForge});
        const current = add('old','accessory',{breakthroughBonus:.4},6);
        const found = add('new','accessory',{breakthroughBonus:.8});
        g.daoEssence = g.artifactDust = 10;
        ctx.run('Math.random=()=>0');
        gear.manage();
        assert.equal(g.equippedArtifacts.accessory,current);
        assert.ok(g.artifacts.includes(found));
        assert.equal(found.enhance,1);
        assert.equal(current.enhance,6);
        assert.equal(g.daoEssence,0);
    }
});

test('С экстрактом бот заканчивает близкую пару +10 до начала нового проекта', () => {
    for (const [main,spare] of [[10,9],[9,10]]) {
        const {ctx,g,gear,add} = setup({artifactFusion:true});
        const base = add('base','weapon',{strength:8},main);
        const donor = add('spare','weapon',{strength:3},spare);
        const found = add('new','accessory',{breakthroughBonus:.8});
        g.receiveMoonBatches([{id:'extract',count:1}]);
        g.daoEssence = 400;
        g.artifactDust = 375;
        g.stones = 4000;
        ctx.run('Math.random=()=>0');
        gear.manage();
        assert.equal(base.transcend,1);
        assert.equal(found.enhance,0);
        assert.ok(!g.artifacts.includes(donor));
        assert.deepEqual([g.daoEssence,g.artifactDust,g.stones],[0,0,1500]);
    }
});

test('Резерв блокирует слияние до накопления полной цены сверх резерва', () => {
    const reserve = {essence:100,dust:100};
    const {g,gear,add} = setup({artifactFusion:true},reserve);
    const base = add('base','weapon',{strength:8},10);
    add('spare','weapon',{strength:3},10);
    g.receiveMoonBatches([{id:'extract',count:1}]);
    for (const [essence,dust] of [[149,125],[150,124]]) {
        Object.assign(g,{daoEssence:essence,artifactDust:dust});
        gear.manage();
        assert.equal(g.getMoonSupply('extract'),1);
        assert.equal(base.transcend,0);
        assert.deepEqual([g.daoEssence,g.artifactDust],[essence,dust]);
    }
    g.artifactDust++;
    gear.manage();
    assert.equal(base.transcend,1);
    assert.deepEqual([g.daoEssence,g.artifactDust],[100,100]);
});

test('Даже без кузни бот бережёт свитки до оплаченной защиты и оставляет резерв камней', () => {
    const reserve = {essence:100,dust:100,stones:3000};
    const {ctx,g,gear,add} = setup({},reserve);
    const item = add('charm','accessory',{breakthroughBonus:.8},7);
    Object.assign(g,{daoScrolls:2,daoEssence:280,artifactDust:280,stones:3799});
    ctx.run('Math.random=()=>.999');
    gear.manage();
    assert.equal(g.daoScrolls,2);
    assert.equal(gear.stats.attempts,0);
    g.stones++;
    gear.manage();
    assert.equal(gear.stats.protected,1);
    assert.equal(g.scrollFailstacksApplied,2);
    assert.equal(g.daoScrolls,0);
    assert.equal(item.enhance,7);
    assert.deepEqual([g.daoEssence,g.artifactDust,g.stones],[100,100,3000]);
});

test('Когда имеющиеся свитки гарантируют успех, бот не тратит защиту', () => {
    const {g,gear,add} = setup();
    const item = add('charm','accessory',{breakthroughBonus:.8},7);
    Object.assign(g,{daoScrolls:2,daoEssence:180,artifactDust:180,enhanceFailstacks:39});
    gear.manage();
    assert.equal(gear.stats.protected,0);
    assert.equal(gear.stats.scrolls,2);
    assert.equal(item.enhance,8);
});

test('Излишек пыли для пожертвований считается после резерва, включая цену заточки', () => {
    const {g,gear,add} = setup({artifactForge:true},{essence:100,dust:700});
    assert.ok(g.joinSect('jade_purity'));
    add('charm','accessory',{breakthroughBonus:.8},7);
    Object.assign(g,{daoEssence:280,artifactDust:880,stones:2300});
    gear.manage();
    assert.equal(gear.stats.donatedDust,0);
    assert.equal(gear.stats.attempts,1);
    assert.equal(g.artifactDust,700);
});
