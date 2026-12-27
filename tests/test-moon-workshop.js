const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function lake(sect = 'moon_lake') {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {years:420, birthYear:0, realmIndex:7, subLevel:1, pills:2000,
        artifactDust:5000, daoEssence:5000, stones:3000, strength:500, spirit:100});
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect(sect));
    g.learnTechnique('basic_breathing');
    g.sect.contribution = 12000;
    g._syncSectRank(false);
    return {ctx,g};
}

test('Вместимость по рангам, задачи Озера и запечатанные партии', () => {
    const {g,ctx} = lake();
    for (const [contribution,limit] of [[150,0],[750,2],[3000,4],[12000,6]]) {
        g.sect.contribution = contribution;
        assert.equal(g.getMoonWorkshop().capacity,limit);
    }
    for (const id of ['ascend','guard','dao','extract','breath','constructor']) assert.equal(g.craftMoonBatch(id,'basic_breathing'),false);
    for (let i=0;i<3;i++) g.addArtifact(g.generateArtifact('common','armor'));
    assert.equal(g.disassembleArtifacts('common'),true);
    assert.ok(g.craftMoonBatch('guard'));
    assert.equal(g.getMoonSupply('guard'),0);
    assert.equal(g.craftMoonBatch('guard'),false);
    const tech = 'basic_breathing';
    g.techLevels[tech]=ctx.run("TECHNIQUES.find(t=>t.id==='basic_breathing').maxLevel");
    assert.ok(g.ascendTechnique(tech));
    const before = [g.pills,g.artifactDust,g.daoEssence];
    assert.equal(g.craftMoonBatch('ascend','bogus'),false);
    assert.deepEqual([g.pills,g.artifactDust,g.daoEssence],before);
    assert.ok(g.craftMoonBatch('ascend',tech) && g.craftMoonBatch('ascend',tech));
    assert.equal(g.craftMoonBatch('ascend',tech),false);
    g.flags.moonAbyss=3;
    assert.equal(g.craftMoonBatch('breath'),false);
    assert.equal(g.getMoonWorkshop().used,4);
    assert.ok(g.leaveSect());
    assert.equal(g.getRebirthInheritance().moon.length,0);
    assert.equal(g.joinSect('moon_lake'),false);
    assert.ok(g.rebirth('peasant',false));
    g.realmIndex=7;
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect('moon_lake'));
    assert.ok(g.getMoonWorkshop().recipes.every(r=>!r.unlocked));
});

test('Озеро учитывает только успешные походы, начатые и завершённые в своей школе', () => {
    const {g,ctx} = lake();
    ctx.run('Math.random=()=>0.5');
    for (const [loc,key,id] of [['forgotten_ruins','moonRuins','dao'],['demon_abyss','moonAbyss','breath']]) {
        for(let i=1;i<=3;i++) {
            assert.equal(g.craftMoonBatch(id),false);
            assert.ok(g.startExpedition(loc));
            for(let j=0;j<100 && g.expedition;j++) {
                g.years++;
                g.tickExpedition();
            }
            assert.equal(g.flags[key],i);
        }
        assert.ok(g.craftMoonBatch(id));
    }
    assert.ok(g.leaveSect());
    assert.ok(g.joinSect('jade_purity'));
    assert.ok(g.startExpedition('forgotten_ruins'));
    assert.equal(g.leaveSect(),false);
    const {g:other,ctx:otherCtx} = lake('jade_purity');
    otherCtx.run('Math.random=()=>.5');
    assert.ok(other.startExpedition('forgotten_ruins'));
    assert.ok(other.leaveSect());
    assert.ok(other.joinSect('moon_lake'));
    for (const hero of [g,other]) {
        for (let i=0;i<30 && hero.expedition;i++) { hero.years++; hero.tickExpedition(); }
        assert.equal(hero.expedition,null);
        assert.equal(hero.flags.moonRuins,undefined);
    }
});

test('Цена с очисткой, расчёт наследства Алхимика после списания и срок одной жизни', () => {
    const {ctx,g} = lake();
    g.prestige.lastBody='alchemist_heir';
    g.flags.moonRuins=3;
    g.refinedPills=1;
    const r = g.getMoonWorkshop().recipes.find(r=>r.id==='dao');
    assert.equal(r.pills,4*(r.refined-1));
    assert.equal(r.totalDust,r.dust+(r.refined-1)*5);
    g.artifactDust=r.totalDust-1;
    assert.equal(g.craftMoonBatch('dao'),false);
    assert.deepEqual([g.pills,g.refinedPills,g.daoEssence],[2000,1,5000]);
    g.artifactDust+=102;
    assert.ok(g.craftMoonBatch('dao'));
    assert.deepEqual([g.pills,g.refinedPills,g.artifactDust],[2000-r.pills,0,101]);
    const preview=g.getRebirthInheritance();
    assert.equal(preview.dust,50);
    assert.equal(preview.essence,Math.floor((5000-r.essence)/2));
    g.beginRebirth(false);
    assert.equal(g.craftMoonBatch('dao'),false);
    ctx.run('_validateImportedSave(getSaveableState())');
    assert.ok(g.rebirth('peasant',false));
    assert.equal(g.artifactDust,50);
    assert.equal(g.getMoonSupply('dao'),r.count);
    assert.equal(g.drinkMoonDao(),false);
    g.realmIndex=3;
    assert.ok(g.joinSect('jade_purity'));
    const unit=g.daoNeeded();
    assert.ok(g.drinkMoonDao());
    assert.equal(g.daoProgress,unit/2);
    g.daoLevel=g.getDaoLevelCap();
    g.daoProgress=g.daoNeeded()-1;
    assert.equal(g.drinkMoonDao(),false);
    assert.equal(g.getMoonSupply('dao'),r.count-1);
    assert.ok(g.rebirth('peasant',false));
    assert.equal(g.getMoonSupply('dao'),0);
});

test('Автоочистка Алхимика ★★★ оставляет очищенные пилюли на самый большой рецепт только в Озере', () => {
    const {ctx,g} = lake();
    g.prestige.lastBody='alchemist_heir';
    g.prestige.bodyAscensions.alchemist_heir=3;
    const need = ctx.run("MOON_BATCHES.breath.refined");
    g.pills=0;
    g.refinedPills=need+g.getRefineCount();
    g._paused=false;
    g._autoRefineEnabled=true;
    g.passYear();
    assert.equal(g.refinedPills,need);
    assert.equal(g.spiritualPills,1);
    assert.ok(g.leaveSect());
    g.passYear();
    assert.ok(g.refinedPills < g.getRefineCount());
});

test('Сохранение отличает запечатанное от доступного и отклоняет подмену партии', () => {
    const {ctx,g}=lake();
    g.flags.moonTempered=true;
    assert.ok(g.craftMoonBatch('extract'));
    assert.ok(g.openMoonExtracts());
    assert.equal(g.getMoonWorkshop().used,0);
    assert.ok(g.craftMoonBatch('extract'));
    assert.equal(g.openMoonExtracts(),false);
    ctx.run('const backup=JSON.parse(JSON.stringify(getSaveableState()));_validateImportedSave(backup);applyLoadedState(backup)');
    assert.equal(g.getMoonWorkshop().used,2);
    assert.equal(g.getMoonSupply('extract'),ctx.run("MOON_BATCHES.extract.count"));
    for (const expr of [
        'd.flags.moonStock[0].count=200','d.flags.moonSealed[0].count=0',
        'd.flags.moonStock[0].id="constructor"','d.flags.moonStock[0].id="breath"',
        'd.flags.moonSealed.push(d.flags.moonSealed[0])','d.flags.moonSealed[0].techId="bad"'
    ]) assert.throws(()=>ctx.run('{const d=JSON.parse(JSON.stringify(backup));'+expr+';_validateImportedSave(d)}'),/moon/);
});
