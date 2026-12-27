const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function setup() {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {realmIndex:8, years:300, birthYear:0, stones:5000, daoEssence:2000, artifactDust:2000, refinedPills:20});
    const put = (id, slot, enhance, tier = 'rare') => {
        const art = Object.assign(g.generateArtifact(tier, slot), {id, enhance});
        assert.ok(g.addArtifact(art));
        return art;
    };
    return {ctx,g,put};
}

test('Одна доза заменяет только камни за защиту. Отказ не расходует материалы и не меняет способ оплаты', () => {
    const {ctx,g,put} = setup();
    const art = put('blade','weapon',9);
    g.receiveMoonBatches([{id:'guard',count:2}]);
    g.stones = 0;
    const chance = g.getEnhanceChance(art);
    assert.equal(g.enhanceArtifact(art.id,true).reason,'stones');
    assert.equal(g.enhanceArtifact(art.id,false,true).reason,'guard');
    g.daoEssence = 349;
    assert.equal(g.enhanceArtifact(art.id,true,true).reason,'essence');
    assert.equal(g.getMoonSupply('guard'),2);
    g.daoEssence = 700;
    assert.equal(g.getEnhanceChance(art),chance);
    ctx.run('Math.random=()=>.9999');
    assert.equal(g.enhanceArtifact(art.id,true,true).downgraded,false);
    assert.equal(art.enhance,9);
    assert.equal(g.enhanceFailstacks,1);
    assert.equal(g.getMoonSupply('guard'),1);
    assert.equal(ctx.saved().flags.moonStock[0].count,1);
    ctx.run('Math.random=()=>0');
    assert.ok(g.enhanceArtifact(art.id,true,true).success);
    assert.equal(art.enhance,10);
    assert.equal(g.getMoonSupply('guard'),0);
    assert.deepEqual([g.daoEssence,g.artifactDust,g.stones],[0,1300,0]);
    const next = put('gem','accessory',7);
    g.stones = g.daoEssence = 5000;
    assert.equal(g.enhanceArtifact(next.id,true,true).reason,'guard');
    assert.deepEqual([g.stones,g.daoEssence],[5000,5000]);
});

test('Заточка в Озере открывает рецепт, запечатанная партия не тратится до вскрытия. Каждое слияние списывает один экстракт', () => {
    const {ctx,g,put} = setup();
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect('moon_lake'));
    g.sect.contribution = 100000;
    g._syncSectRank(false);
    const base = put('base','weapon',10);
    const second = put('second','armor',10);
    const third = put('third','accessory',10);
    const project = put('project','treasure',3);
    const easy = put('easy','weapon',4,'uncommon');
    ctx.run('Math.random=()=>0');
    assert.ok(g.enhanceArtifact(easy.id,false).success);
    assert.ok(g.enhanceArtifact(project.id,false).success);
    assert.ok(!g.flags.moonTempered);
    ctx.run('Math.random=()=>.9999');
    assert.equal(g.enhanceArtifact(project.id,true).downgraded,false);
    assert.ok(!g.flags.moonTempered);
    ctx.run('Math.random=()=>0');
    assert.ok(g.enhanceArtifact(project.id,false).success);
    assert.equal(g.flags.moonTempered,true);
    assert.ok(g.craftMoonBatch('extract'));
    assert.ok(!g.canFuseArtifact(base.id));
    assert.ok(!g.fuseArtifacts(base.id,second.id));
    assert.ok(g.openMoonExtracts());
    assert.ok(g.canFuseArtifact(base.id));
    assert.ok(!g.fuseArtifacts(base.id,base.id));
    assert.ok(!g.fuseArtifacts(base.id,project.id));
    const essence = g.daoEssence;
    g.daoEssence = 49;
    assert.ok(!g.fuseArtifacts(base.id,second.id));
    g.daoEssence = essence;
    assert.equal(g.getMoonSupply('extract'),5);
    assert.ok(g.fuseArtifacts(base.id,second.id));
    assert.ok(!g.fuseArtifacts(base.id,third.id));
    assert.equal(g.getMoonSupply('extract'),4);
    project.enhance = 10;
    assert.ok(g.fuseArtifacts(third.id,project.id));
    assert.ok(g.fuseArtifacts(base.id,third.id));
    assert.equal(g.getMoonSupply('extract'),2);
    assert.equal(ctx.saved().flags.moonStock[0].count,2);
    assert.equal(ctx.saved().artifacts.find(a => a.id === base.id).transcend,2);
});

test('Пилюля относится к конкретной технике. Две дозы расходуются по одной после скидок без переноса сдачи', () => {
    const {ctx,g} = setup();
    const id = 'stone_meditation';
    const master = key => { g.techLevels[key] = ctx.run('TECHNIQUES').find(t => t.id === key).maxLevel; };
    for (const key of [id,'iron_body']) {
        g.learnTechnique(key);
        master(key);
    }
    g.prestige.lastBody = 'dao_hermit';
    const batch = {id:'ascend',techId:id,count:1};
    g.receiveMoonBatches([batch,batch]);
    assert.equal(g.getMoonSupply('ascend',id),2);
    assert.ok(!g.ascendTechnique('iron_body',true));
    assert.equal(g.getTechAscendInfo(id).essence,105);
    assert.equal(g.getTechAscendInfo(id,true).essence,0);
    g.daoEssence = 0;
    assert.ok(g.ascendTechnique(id,true));
    assert.equal(g.daoEssence,0);
    assert.equal(g.getMoonSupply('ascend',id),1);
    assert.ok(!g.ascendTechnique(id,true));
    master(id);
    assert.equal(g.getTechAscendInfo(id,true).essence,160);
    assert.ok(!g.ascendTechnique(id,true));
    assert.equal(g.getMoonSupply('ascend',id),1);
    g.daoEssence = 160;
    assert.ok(g.ascendTechnique(id,true));
    assert.equal(g.getMoonSupply('ascend',id),0);
    assert.equal(ctx.saved().daoEssence,0);
    assert.equal(ctx.saved().techAscendedTiers[id],'epic');
});

test('Второе Дыхание исключено из работы кузнецов и из обеих сторон слияния', () => {
    const {ctx,g,put} = setup();
    assert.ok(g.grantSecondBreath());
    const breath = g.equippedArtifacts.treasure;
    g.stones = 1000;
    g.receiveMoonBatches([{id:'guard',count:1},{id:'extract',count:1}]);
    assert.equal(g.getEnhanceCost(breath),null);
    assert.ok(!g.enhanceArtifact(breath.id,true,true).success);
    assert.equal(g.getMoonSupply('guard'),1);
    assert.ok(!ctx.run("EVENTS.find(e=>e.id==='wandering_blacksmith_grid').condition(game)"));
    const other = put('other','weapon',10);
    // Проверяем запрет на уровне предмета отдельно от обычного условия +10.
    breath.enhance = 10;
    assert.ok(!g.fuseArtifacts(other.id,breath.id));
    assert.ok(!g.fuseArtifacts(breath.id,other.id));
    assert.equal(g.getMoonSupply('extract'),1);
});
