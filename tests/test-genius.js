const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

const genius = 'sect_genius';

function player({realm = 7, qualified = 5, known = true, stars = 0, lives = stars} = {}) {
    const ctx = createContext();
    const g = ctx.run("Math.random=()=>.5; game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {years:210, birthYear:0, realmIndex:realm, subLevel:1, totalBreakthroughs:10});
    Object.assign(g.prestige, {karma:500, totalRebirths:7, qualifiedRebirths:qualified,
        bodyLives:{[genius]:lives}, bodyAscensions:{[genius]:stars}});
    if (known) g.prestige.permanentMilestones.push('joined_sect');
    return {ctx,g};
}

function reload(ctx) {
    ctx.run('saveGame()');
    const loaded = createContext(ctx.saved());
    assert.ok(loaded.run('_validateImportedSave(loadGame()); applyLoadedState(loadGame())'));
    return {ctx:loaded, g:loaded.run('game.stop(); game')};
}

function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' != ' + expected);
}

test('Первый выбор Гения с 7.1, покупка I и повторный выбор с 5.1 сохраняются при загрузке меню', () => {
    const {ctx,g} = player({realm:6, qualified:4});
    g.subLevel = 4;
    assert.equal(g.isBodyUnlocked(genius), false);
    g.realmIndex = 7;
    g.subLevel = 1;
    assert.ok(g.rebirth(genius, false));
    assert.equal(g.getQualifiedRebirths(), 5);
    assert.ok(g.selectSpiritualRoot('common'));
    g.stop();
    Object.assign(g, {realmIndex:5, years:g.birthYear + 200, totalBreakthroughs:5});
    assert.ok(g.beginRebirth(false));
    const {ctx:menu,g:before} = reload(ctx);
    assert.ok(before.pendingRebirth);
    assert.equal(before.getBodyLives(genius), 1);
    assert.equal(before.isBodyUnlocked(genius), false);
    assert.equal(before.rebirth(genius, false), false);
    before.prestige.karma = 39;
    assert.ok(before.isBodyAscensionAvailable(genius));
    assert.equal(before.canAscendBody(genius), false);
    assert.equal(before.ascendBody(genius), false);
    assert.equal(before.prestige.karma, 39);
    before.prestige.karma = 40;
    assert.ok(before.ascendBody(genius));
    assert.ok(before.isBodyUnlocked(genius));
    const {g:after} = reload(menu);
    after.beginRebirth(false);
    assert.equal(after.prestige.karma, 0);
    assert.equal(after.getBodyAscensionLevel(genius), 1);
    assert.equal(after.getBodyLives(genius), 1);
    assert.ok(after.rebirth(genius, false));
    assert.equal(after.getQualifiedRebirths(), 6);
});

test('Для раннего возврата важны зачётная жизнь Гением, знакомство с сектой и текущая ступень', () => {
    for (const opts of [{lives:0}, {qualified:3}, {known:false}, {realm:4}]) {
        const {g} = player({realm:5, lives:1, ...opts});
        g.subLevel = 4;
        g._maxRealmThisLife = 9;
        g.prestige.permanentMilestones.push('realm_8');
        g.beginRebirth(false);
        assert.equal(g.isBodyUnlocked(genius), false);
        assert.equal(g.isBodyAscensionAvailable(genius), false);
        assert.equal(g.ascendBody(genius), false);
    }
    for (const stars of [1,2,3]) {
        const {ctx,g} = player({realm:5, stars});
        const body = ctx.run("REBIRTH_BODIES.find(b=>b.id==='sect_genius')");
        const req = g.getBodyMilestoneRequirements(body).find(r=>r.requiredRealm != null);
        assert.equal(req.requiredRealm, 5);
        assert.equal(req.label, ctx.run('REALMS[5].name'));
        assert.ok(g.isBodyUnlocked(genius));
        g.realmIndex = 4;
        g.subLevel = 4;
        assert.equal(g.isBodyUnlocked(genius), false);
    }
});

test('Вознесение Гения стоит 40, 60 и 100 кармы и требует по зачётной жизни на звезду', () => {
    const {g} = player({realm:6, lives:1});
    g.beginRebirth(false);
    for (const [i,cost] of [40,60,100].entries()) {
        assert.equal(g.getBodyAscendCost(genius), cost);
        g.prestige.karma = cost - 1;
        assert.equal(g.ascendBody(genius), false);
        g.prestige.karma++;
        assert.ok(g.ascendBody(genius));
        assert.equal(g.prestige.karma, 0);
        assert.equal(g.getBodyAscensionLevel(genius), i+1);
        g.prestige.karma = 500;
        assert.equal(g.ascendBody(genius), false);
        g.prestige.bodyLives[genius]++;
    }
    assert.equal(g.getBodyAscendCost(genius), Infinity);
    assert.equal(g.ascendBody(genius), false);
});

test('При всех звёздах Гения множитель вклада ×1,5, стартовый ранг и срок поручений зависят от звёзд', () => {
    for (const [stars,rank,years] of [[0,0,20], [1,1,20], [2,1,14], [3,2,12]]) {
        const {g} = player({stars});
        assert.ok(g.rebirth(genius, false));
        assert.equal(g.getMinRootTier(), stars === 3 ? 'uncommon' : null);
        assert.ok(g.selectSpiritualRoot(g.getAvailableRoots()[0].id));
        g.stop();
        assert.ok(g.joinSect('hidden_hermit'));
        assert.equal(g.getSectRankIndex(), rank);
        assert.equal(g.sectMissionTimer, years);
        assert.equal(g.getSectMissionContribution(40), [60,75,90][rank]);
        assert.equal(g.getSectDonationPreview('stones', 100).contribution, [15,30,45][rank]);
    }
});

function member(stars, sect) {
    const {ctx,g} = player({stars, realm:8});
    g.prestige.lastBody = genius;
    g.prestige.karmaUpgrades.techSlots = 3;
    assert.ok(g.joinSect(sect));
    g.sect.contribution = 2000;
    g._syncSectRank();
    const [first,second] = g.getSectTechniques();
    assert.ok(g.isTechEquipped(first.id) && g.isTechEquipped(second.id));
    return {ctx,g,first,second};
}

test('Гений со II звезды получает по 4 п. п. за активную освоенную технику своей секты, включая прогноз', () => {
    for (const stars of [0,1,2,3]) {
        const {g,first,second} = member(stars, 'jade_purity');
        const base = g.getBreakthroughChance(false);
        const step = stars >= 2 ? .04 : 0;
        g.techLevels[first.id] = first.maxLevel - 1;
        near(g.getGeniusMasteryBonus(), 0);
        g.techLevels[first.id]++;
        near(g.getGeniusMasteryBonus(), step);
        near(g.getBreakthroughChance(false), base + step);
        g.techLevels[second.id] = second.maxLevel;
        near(g.getBreakthroughChance(), base + 2*step);
        const preview = Object.create(g);
        preview.equippedTechniques = [second.id];
        near(preview.getBreakthroughChance(), base + step);
        assert.ok(g.unequipTechnique(second.id));
        near(g.getBreakthroughChance(), base + step);
        g.prestige.lastBody = 'peasant';
        near(g.getBreakthroughChance(), base);
    }
});

test('Вознесённое Зеркало с отражением считается один раз и перестаёт давать бонус Гения при смене секты', () => {
    const {ctx,g,first,second} = member(2, 'hidden_hermit');
    g.realmIndex = 9;
    g.flags.wonCombat = true;
    g.checkMilestones();
    g.prestige.mirrorLessons = ['moon_lake'];
    assert.ok(g.chooseMirror('moon_lake'));
    g.techLevels[second.id] = second.maxLevel;
    g.daoEssence = 5000;
    assert.ok(g.ascendTechnique(second.id));
    assert.equal(g.techLevels[second.id], 1);
    near(g.getGeniusMasteryBonus(), .04);
    g.techLevels[first.id] = first.maxLevel;
    const {g:loaded} = reload(ctx);
    near(loaded.getGeniusMasteryBonus(), .08);
    assert.ok(loaded.leaveSect());
    near(loaded.getGeniusMasteryBonus(), 0);
    assert.ok(loaded.joinSect('crimson_flame'));
    near(loaded.getGeniusMasteryBonus(), 0);
});

test('Потолок эпохи ограничивает итоговый шанс с обеими техниками секты', () => {
    const {g,first,second} = member(3, 'hidden_hermit');
    const cap = g.getEraBreakthroughCap();
    g.flags._pillBreakthroughBonus = cap - g.getBreakthroughChance() - .02;
    near(g.getBreakthroughChance(), cap - .02);
    g.techLevels[first.id] = first.maxLevel;
    g.techLevels[second.id] = second.maxLevel;
    near(g.getBreakthroughChance(), cap);
});
