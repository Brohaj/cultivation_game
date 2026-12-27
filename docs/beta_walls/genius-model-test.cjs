'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('../../tests/test-support');
const {install} = require('./genius-model.cjs');

const genius = 'sect_genius';
function player({realm = 7, qualified = 5, lives = 0, stars = 0, known = true, mode = 'normal'} = {}) {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    install(ctx, {mode});
    Object.assign(g, {realmIndex:realm, subLevel:1, years:210, birthYear:0, totalBreakthroughs:10});
    Object.assign(g.prestige, {karma:500, totalRebirths:7, qualifiedRebirths:qualified,
        bodyLives:{[genius]:lives}, bodyAscensions:{[genius]:stars}});
    if (known) g.prestige.permanentMilestones.push('joined_sect');
    return {ctx,g};
}

function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' != ' + expected);
}

test('Контроль normal списывает 40, 80 и 160 кармы только в своей игре', () => {
    const {g} = player({lives:3});
    g.beginRebirth(false);
    for (const cost of [40, 80, 160]) {
        const before = g.prestige.karma;
        assert.equal(g.getBodyAscendCost(genius), cost);
        assert.equal(g.ascendBody(genius), true);
        assert.equal(before - g.prestige.karma, cost);
    }
    assert.equal(g.ascendBody(genius), false);
    assert.equal(g.getBodyAscendCost(genius), Infinity);
    const prices = createContext().run('BODY_ASCENSIONS.sect_genius.map(t => t.cost)');
    assert.deepEqual(Array.from(prices), [40,60,100]);
});

test('Архив Зеркала сохраняет цены, вклад, возврат с 7.1 и отсутствие бонуса за свитки', () => {
    const {g} = player({mode:'legacy', realm:5, lives:3});
    g.prestige.lastBody = genius;
    g.prestige.karmaUpgrades.techSlots = 3;
    g.prestige.karma = 600;
    assert.ok(g.beginRebirth(false));
    for (const [price, contribution] of [[80,1.75], [160,2], [300,2.5]]) {
        g.realmIndex = 5;
        assert.equal(g.isBodyUnlocked(genius), false);
        assert.equal(g.canAscendBody(genius), false);
        g.realmIndex = 7;
        assert.equal(g.getBodyAscendCost(genius), price);
        assert.ok(g.ascendBody(genius));
        assert.equal(g.getActiveBodyPerks().contributionMult, contribution);
    }
    assert.ok(g.rebirth(genius, false));
    assert.ok(g.selectSpiritualRoot(g.getAvailableRoots()[0].id));
    g.stop();
    assert.ok(g.joinSect('hidden_hermit'));
    for (const t of g.getSectTechniques()) {
        assert.ok(g.isTechEquipped(t.id));
        g.techLevels[t.id] = t.maxLevel;
    }
    assert.equal(g.getGeniusMasteryBonus(), 0);
});

test('Современные серии используют игровые цены и методы, включая гибрид и удержание пары', () => {
    const ctx = createContext(), g = ctx.run('game');
    const methods = ['getBodyMilestoneRequirements','canAscendBody','getGeniusMasteryBonus','getSectBonus'];
    const native = methods.map(k => g[k]);
    const data = ctx.run('JSON.stringify(BODY_ASCENSIONS.sect_genius)');
    for (const mode of ['second','hold','hold2','seal','hybrid']) {
        install(ctx, {mode,prioritySecond:true});
        for (const [i,k] of methods.entries()) assert.equal(g[k],native[i]);
        assert.equal(ctx.run('JSON.stringify(BODY_ASCENSIONS.sect_genius)'),data);
    }
});

test('Стартовый ранг, вклад от поручений и камней, срок поручений и минимальный корень по звёздам', () => {
    for (const [stars, rank, cooldown] of [[0,0,20], [1,1,20], [2,1,14], [3,2,12]]) {
        const {g} = player({lives:stars, stars});
        assert.ok(g.rebirth(genius, false));
        assert.equal(g.getMinRootTier(), stars === 3 ? 'uncommon' : null);
        assert.equal(g.getAvailableRoots().some(r => r.id === 'common'), stars < 3);
        assert.ok(g.selectSpiritualRoot(g.getAvailableRoots()[0].id));
        g.stop();
        assert.ok(g.realmIndex < 7);
        assert.ok(g.joinSect('hidden_hermit'));
        assert.equal(g.getSectRankIndex(), rank);
        assert.equal(g.sectMissionTimer, cooldown);
        assert.equal(g.getSectMissionCooldown(), cooldown);
        assert.equal(g.getSectMissionContribution(40), [60,75,90][rank]);
        g.stones = 100;
        assert.ok(g.donateStones(100));
        assert.equal(g.sect.contribution, [15,30,45][rank]);
    }
});

test('Первый выбор требует 7.1. Завершив первую зачётную жизнь Гением на 5.1, можно купить I и выбрать его снова', () => {
    const {g} = player({qualified:4, known:false});
    assert.ok(g.joinSect('jade_purity'));
    assert.equal(g.isBodyUnlocked(genius), true);
    assert.ok(g.rebirth(genius, false));
    assert.equal(g.getQualifiedRebirths(), 5);
    assert.equal(g.getBodyLives(genius), 0);
    g.selectSpiritualRoot('common');
    g.stop();
    Object.assign(g, {realmIndex:5, subLevel:1, years:g.birthYear + 200, totalBreakthroughs:5});
    assert.ok(g.beginRebirth(false));
    assert.equal(g.getBodyLives(genius), 1);
    assert.equal(g.isBodyUnlocked(genius), false);
    assert.equal(g.rebirth(genius, false), false);
    const before = g.prestige.karma;
    g.prestige.karma = 39;
    assert.equal(g.ascendBody(genius), false);
    assert.equal(g.isBodyUnlocked(genius), false);
    g.prestige.karma = before;
    assert.equal(g.canAscendBody(genius), true);
    assert.ok(g.ascendBody(genius));
    assert.equal(g.prestige.karma, before - 40);
    assert.equal(g.isBodyUnlocked(genius), true);
    assert.equal(g.ascendBody(genius), false);
    assert.ok(g.rebirth(genius, false));
    assert.equal(g.getBodyLives(genius), 1);
    assert.equal(g.getQualifiedRebirths(), 6);
});

test('Ранний возврат не заменяет знакомство с сектой, зачётные жизни и текущую ступень', () => {
    for (const opts of [{lives:0}, {qualified:3}, {known:false}, {realm:4}]) {
        const {g} = player({realm:5, lives:1, ...opts});
        g._maxRealmThisLife = 9;
        g.prestige.permanentMilestones.push('realm_8');
        g.beginRebirth(false);
        assert.equal(g.isBodyUnlocked(genius), false);
        assert.equal(g.canAscendBody(genius), false);
        assert.equal(g.ascendBody(genius), false);
    }
    for (const stars of [1,2,3]) {
        const {ctx,g} = player({realm:5, lives:stars, stars});
        const req = g.getBodyMilestoneRequirements(ctx.run("REBIRTH_BODIES.find(b=>b.id==='sect_genius')"))
            .find(r=>r.requiredRealm===5);
        assert.equal(req.label, ctx.run('REALMS[5].name'));
        assert.equal(g.isBodyUnlocked(genius), true);
        g.subLevel = 4;
        g.realmIndex = 4;
        assert.equal(g.isBodyUnlocked(genius), false);
    }
    const {g} = player({realm:6});
    assert.equal(g.isBodyUnlocked(genius), false);
    g.realmIndex = 7;
    assert.equal(g.isBodyUnlocked(genius), true);
});

test('Пятая зачётная жизнь учитывается ровно один раз, незачётная жизнь Гением не открывает I', () => {
    const {g} = player({realm:5, qualified:4, lives:1});
    const pending = g.beginRebirth(false);
    assert.equal(g.beginRebirth(false), pending);
    assert.equal(g.getQualifiedRebirths(true), 5);
    assert.equal(g.isBodyUnlocked(genius), false);
    assert.ok(g.ascendBody(genius));
    assert.ok(g.isBodyUnlocked(genius));
    const other = player({realm:3}).g;
    other.prestige.lastBody = genius;
    other._startingRealmThisLife = 3;
    other.totalBreakthroughs = 0;
    assert.equal(other.beginRebirth(false).qualifiedLife, false);
    assert.equal(other.getBodyLives(genius), 0);
    assert.ok(other.rebirth('peasant', false));
    other.realmIndex = 5;
    other.beginRebirth(false);
    assert.equal(other.ascendBody(genius), false);
    assert.equal(other.isBodyUnlocked(genius), false);
});

function school(stars, id) {
    const {ctx,g} = player({lives:stars, stars});
    g.prestige.lastBody = genius;
    g.prestige.karmaUpgrades.techSlots = 3;
    g.realmIndex = 8;
    assert.ok(g.joinSect(id));
    g.sect.contribution = 2000;
    g._syncSectRank();
    const [first, second] = g.getSectTechniques();
    assert.ok(g.isTechEquipped(first.id) && g.isTechEquipped(second.id));
    return {ctx,g,first,second};
}

test('На II и III активные освоенные техники своей школы дают по 4 п. п. с пределом 8', () => {
    for (const stars of [0,1,2,3]) {
        const {g,first,second} = school(stars, 'jade_purity');
        const base = g.getBreakthroughChance();
        const step = stars >= 2 ? .04 : 0;
        g.techLevels[first.id] = first.maxLevel - 1;
        near(g.getBreakthroughChance(), base);
        g.techLevels[first.id]++;
        near(g.getBreakthroughChance(), base + step);
        g.techLevels[second.id] = second.maxLevel;
        near(g.getBreakthroughChance(false), base + 2 * step);
        g.learnTechnique('basic_breathing');
        g.techLevels.basic_breathing = 5;
        near(g.getBreakthroughChance(), base + 2 * step);
        assert.ok(g.unequipTechnique(first.id));
        near(g.getBreakthroughChance(), base + step);
        assert.ok(g.equipTechnique(first.id));
        near(g.getBreakthroughChance(), base + 2 * step);
        const preview = Object.create(g);
        preview.equippedTechniques = ['basic_breathing'];
        near(preview.getBreakthroughChance(), base);
        g.prestige.lastBody = 'peasant';
        near(g.getBreakthroughChance(), base);
    }
});

test('Зеркало считается одной техникой Скрытой даже после отражения и вознесения, смена школы снимает бонус', () => {
    const {g,first,second} = school(2, 'hidden_hermit');
    g.realmIndex = 9;
    g.flags.wonCombat = true;
    g.checkMilestones();
    g.prestige.mirrorLessons = ['moon_lake'];
    const base = g.getBreakthroughChance();
    g.techLevels[second.id] = second.maxLevel;
    assert.ok(g.chooseMirror('moon_lake'));
    near(g.getBreakthroughChance(), base + .04);
    g.daoEssence = 5000;
    assert.ok(g.ascendTechnique(second.id));
    assert.equal(g.techLevels[second.id], 1);
    near(g.getBreakthroughChance(), base + .04);
    g.techLevels[first.id] = first.maxLevel;
    near(g.getBreakthroughChance(), base + .08);
    assert.ok(g.unequipTechnique(second.id));
    near(g.getBreakthroughChance(), base + .04);
    assert.ok(g.leaveSect());
    near(g.getBreakthroughChance(), base);
    assert.ok(g.joinSect('crimson_flame'));
    near(g.getBreakthroughChance(), base);
});

test('Эпоха ограничивает суммарный шанс прорыва после прибавки за мастерство', () => {
    const {g,first,second} = school(3, 'hidden_hermit');
    const cap = g.getEraBreakthroughCap();
    g.flags._pillBreakthroughBonus = cap - g.getBreakthroughChance() - .02;
    near(g.getBreakthroughChance(), cap - .02);
    g.techLevels[first.id] = first.maxLevel;
    g.techLevels[second.id] = second.maxLevel;
    near(g.getBreakthroughChance(), cap);
});
