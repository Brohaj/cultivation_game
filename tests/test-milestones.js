const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

function player() {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.selectSpiritualRoot('common'); game.learnStartingTechnique(); game.stop(); game");
    return {ctx, g};
}

function earned(g, ...ids) {
    for (const id of ids) {
        assert.equal(g.milestones.filter(x => x === id).length, 1, id);
        assert.equal(g.prestige.permanentMilestones.filter(x => x === id).length, 1, id);
    }
}

test('Полная коллекция сохраняет потолки кармы и Дао, у автопрактики своя награда', () => {
    const {ctx,g} = player();
    const catalog = ctx.run('MILESTONES');
    assert.equal(catalog.length, 95);
    const tiers = ['bronze', 'silver', 'gold', 'jade', 'secret'];
    assert.deepEqual(tiers.map(t => catalog.filter(m => m.tier === t).length), [19,25,11,21,19]);
    g.milestones = catalog.map(m => m.id);
    assert.deepEqual({...g.getMilestoneKarma()}, {base:18, percent:0});
    g.prestige.totalRebirths = 1;
    assert.deepEqual({...g.getMilestoneKarma()}, {base:18, percent:54});
    assert.ok(Math.abs(g.getDaoSpeedMultiplier() - 2.37) < 1e-10);
    assert.deepEqual([...catalog.filter(m => m.unlock).map(m => m.id)], ['seasoned_traveler']);
});

test('При естественной смерти достижение попадает в сохранение до выбора тела и переживает рождение', () => {
    const {ctx,g} = player();
    g.years = g.birthYear + g.maxAge() - 1;
    g.passYear();
    assert.ok(g.gameOver);
    earned(ctx.saved(), 'natural_death');
    const loaded = createContext(ctx.saved());
    const hero = loaded.run('applyLoadedState(loadGame()); game');
    assert.ok(hero.rebirth('peasant',true));
    earned(loaded.saved(), 'natural_death', 'reborn');
    const other = player().g;
    other.realmIndex = 3;
    assert.ok(other.rebirth('peasant',false));
    assert.ok(!other.milestones.includes('natural_death'));
});

test('На паузе порог заточки и Воля Дао засчитаны до отката, сброса и загрузки', () => {
    const {ctx,g} = player();
    Object.assign(g, {stones:100000, daoEssence:10000, artifactDust:10000});
    g.pause();
    const art = g.generateArtifact('divine','weapon');
    assert.ok(g.addArtifact(art));
    earned(g, 'first_artifact','artifact_rare','artifact_epic','artifact_legendary','artifact_divine');
    ctx.run('Math.random=()=>0');
    for (let i=0; i<5; i++) assert.ok(g.enhanceArtifact(art.id,false).success);
    earned(ctx.saved(),'artifact_enhance_5');
    ctx.run('Math.random=()=>.99');
    assert.equal(g.enhanceArtifact(art.id,false).level,4);
    earned(g,'artifact_enhance_5');
    ctx.run('Math.random=()=>0');
    while (art.enhance < 9) assert.ok(g.enhanceArtifact(art.id,false).success);
    ctx.run('Math.random=()=>.99');
    for (let i=0; i<19; i++) assert.equal(g.enhanceArtifact(art.id,true).success,false);
    assert.equal(g.enhanceFailstacks,19);
    assert.ok(!g.milestones.includes('failstacks_30'));
    g.enhanceArtifact(art.id,true);
    earned(ctx.saved(),'failstacks_30');
    ctx.run('Math.random=()=>0');
    assert.equal(g.enhanceArtifact(art.id,false).level,10);
    assert.equal(g.enhanceFailstacks,0);
    const copy = createContext(ctx.saved());
    earned(copy.run('applyLoadedState(loadGame()); game.checkMilestones(); game'),
        'failstacks_30','artifact_enhance_5','artifact_enhance_10');
});

test('Четыре TRI собираются через 28 слияний. Снятие предмета в тот же год сохраняет обе награды', () => {
    const {ctx,g} = player();
    Object.assign(g, {realmIndex:7, totalBreakthroughs:28, refinedPills:100, daoEssence:100000, artifactDust:100000});
    g.checkMilestones();
    assert.ok(g.joinSect('moon_lake'));
    g.sect.contribution = 12000;
    g._syncSectRank(false);
    g.flags.moonTempered = true;
    let fusions = 0;
    function make(slot, level) {
        if (level === 0) {
            const art = g.generateArtifact('common',slot);
            art.enhance = 10;
            assert.ok(g.addArtifact(art));
            return art;
        }
        const keep = make(slot,level-1), consume = make(slot,level-1);
        if (!g.getMoonSupply('extract')) {
            assert.ok(g.craftMoonBatch('extract'));
            assert.ok(g.openMoonExtracts());
        }
        assert.ok(g.fuseArtifacts(keep.id,consume.id));
        if (++fusions === 1) earned(ctx.saved(),'artifact_transcend');
        return keep;
    }
    for (const slot of ctx.run('ARTIFACT_SLOTS')) {
        const keep = make(slot,3);
        earned(g,'artifact_tri');
        assert.ok(!g.milestones.includes('four_tri'));
        assert.ok(g.equipArtifact(keep.id));
    }
    assert.equal(fusions,28);
    g.unequipArtifact('weapon');
    earned(g,'full_equipment','four_tri');
});

test('За последний вклад и двадцатое поручение дают достижения до выхода из школы', () => {
    const {g} = player();
    Object.assign(g, {realmIndex:5, stones:1000, totalBreakthroughs:20, daoLevel:2});
    g.flags.wonCombat = true;
    assert.ok(g.joinSect('jade_purity'));
    assert.ok(g.selectFormation('qiPillar'));
    assert.ok(!g.milestones.includes('first_formation'));
    assert.ok(g.buyFormation('qiPillar'));
    earned(g,'first_formation');
    g.sect.contribution = 7190;
    g._syncSectRank(false);
    g.flags.sectMissionsCompleted = 19;
    g.sectMissions = [{reward:{contribution:50},cooldown:0}];
    assert.ok(g.completeSectMission(0));
    assert.ok(g.leaveSect());
    earned(g,'sect_rank_5','mastered_jade','sect_missions_20');
    assert.ok(g.getUnlockedElements().includes('water'));
});

test('Завершение похода во Дворец и руководство пятью школами засчитываются по факту', () => {
    const {g} = player();
    Object.assign(g, {realmIndex:7, years:1000, strength:900, spirit:900, stones:4000});
    assert.ok(g.startExpedition('immortal_palace'));
    assert.ok(!g.milestones.includes('expedition_immortal_palace'));
    g.years += g.getAdjustedExpeditionDuration();
    g.tickExpedition();
    earned(g,'expedition_immortal_palace');
    for (const id of ['jade_purity','crimson_flame','moon_lake','abyss_cult','hidden_hermit']) {
        Object.assign(g, {realmIndex:11, totalBreakthroughs:44, stones:100000});
        g.flags.wonCombat = true;
        g.checkMilestones();
        assert.ok(g.joinSect(id),id);
        assert.ok(!g.milestones.includes('all_sects_mastered'));
        for (let rank=1; rank<=4; rank++) {
            const cost = g.getSectDonationToRank('stones');
            assert.ok(cost > 0);
            assert.ok(g.donateStones(cost));
        }
        assert.equal(g.getSectRankIndex(),4,id);
        assert.ok(g.rebirth('peasant',false));
        assert.ok(g.selectSpiritualRoot('common'));
    }
    earned(g,'sect_all_visited','all_sects_mastered','mastered_abyss','mastered_hermit');
});

test('Коллекции проверяют разные существующие записи, тайные встречи нужны в одной жизни', () => {
    const {ctx,g} = player();
    const ms = ctx.run('MILESTONE_BY_ID');
    for (const [pool,prefix,id,n] of [
        ['SECTS','visited_sect_','sect_all_visited',3],
        ['SECTS','mastered_sect_','all_sects_mastered'],
        ['ADVENTURES','completed_adventure_','adventures_5',5],
        ['ADVENTURES','completed_adventure_','adventures_all']
    ]) {
        const keys = ctx.run(pool).map(e => prefix+e.id).slice(0,n);
        const last = keys.pop();
        g.prestige.permanentMilestones = [...keys,keys[0],prefix+'retired'];
        assert.equal(ms.get(id).check(g),false,id);
        g.prestige.permanentMilestones.push(last);
        assert.equal(ms.get(id).check(g),true,id);
    }
    const encounters = ctx.run('EVENTS.filter(e => e.id.startsWith("rebirth_"))');
    assert.equal(encounters.length,8);
    Object.assign(g.prestige,{totalRebirths:10,lastLifeResources:{}});
    g.realmIndex = 9;
    for (const event of encounters) {
        assert.ok(event.condition(g),event.id);
        event.effect(g);
    }
    for (const event of encounters) {
        assert.ok(g.flags[event.id]);
        delete g.flags[event.id];
        assert.equal(ms.get('rebirth_all_events').check(g),false,event.id);
        g.flags[event.id] = true;
    }
    g.checkMilestones();
    earned(g,'rebirth_all_events');
});

test('Божественное качество, полученное готовым, не подменяет вознесение техники', () => {
    const {ctx,g} = player();
    Object.assign(g, {realmIndex:12, years:25000, daoEssence:1500});
    assert.ok(g.learnTechnique('immortal_dao_heart'));
    g.checkMilestones();
    assert.ok(!g.milestones.includes('tech_divine'));
    assert.ok(g.learnTechnique('six_paths_breathing'));
    g.techLevels.six_paths_breathing = ctx.run("TECHNIQUES.find(t=>t.id==='six_paths_breathing').maxLevel");
    assert.ok(g.ascendTechnique('six_paths_breathing'));
    earned(ctx.saved(),'tech_divine');
});
