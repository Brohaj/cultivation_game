// Контрольная партия с фиксированными бросками. Показывает цену решения
// после добычи предметов. Ожидаемая добыча измеряется в simulate-sect-farming.
const assert = require('node:assert/strict');
const { createContext } = require('../tests/test-support');

const CAVE = 'beast_cave';
const FORMATIONS = ['qiPillar', 'wisdomLibrary'];
// Сравниваем решения с одинаковой партией. Первые шесть ниже порога
// мистического качества даже у Воина ★1, последние четыре выше у обоих тел.
const HUNTS = [.10, .32, .56, .54, .20, .40, .79, .82, .90, .98];

function session(saved) {
    const ctx = createContext(saved);
    const roll = value => ctx.run('Math.random = () => ' + value);
    roll(.1);
    ctx.run('renderSects = renderTechniques = renderDisciples = () => {}');
    if (saved) assert.ok(ctx.run('applyLoadedState(loadGame())'));
    else ctx.run('game.reset()');
    return {
        game: ctx.run('game'), roll, run: ctx.run,
        save() {
            ctx.run('saveGame()');
            return ctx.saved();
        },
    };
}

function year(g) {
    for (let tick = 0; tick < 25; tick++) g.tick();
    g.passYear();
}

// Сценарий начинается с подготовленного профиля. Первые восемь жизней,
// открытие формаций и предыдущие прохождения Пещеры не входят в замер.
function prepareHero(g, body) {
    Object.assign(g.prestige, {
        totalRebirths: 8, qualifiedRebirths: 8, lifetimeBreakthroughs: 124,
        lastBody: body, bodyLives: { wandering_warrior: 1 }, karma: 1500,
        unlockedFormations: [...FORMATIONS],
    });
    Object.assign(g, {
        realmIndex: 5, years: 6100, birthYear: 5850, totalBreakthroughs: 20,
        strength: 260, spirit: 60, luck: 24, stones: 11000, artifactDust: 100, daoEssence: 100,
    });
    g.flags.wonCombat = true;
    // В этом сравнении обе сборки практикуют пять техник из одного бюджета.
    while (g.getMaxTechSlots() < 5) assert.ok(g.buyKarmaUpgrade('techSlots'));
    for (const id of ['basic_breathing', 'thunder_fist', 'stone_meditation', 'iron_body', 'wood_rejuvenation']) {
        g.learnTechnique(id);
    }
    g.checkMilestones();
    assert.ok(g.selectSpiritualRoot('single'));
    for (const [id, levels] of Object.entries({ pathMemory: 3, memory: 4, enlightenment: 5 })) {
        for (let i = 0; i < levels; i++) assert.ok(g.buyKarmaUpgrade(id), id);
    }
    assert.ok(g.ascendBody('wandering_warrior'));
    assert.ok(g.joinSect('crimson_flame'));
    for (let rank = 0; rank < 2; rank++) g.donateStones(g.getSectDonationToRank('stones'));
    for (let level = 0; level < 8; level++) g.addDaoProgress(g.daoNeeded());
    g.expeditionCompletions[CAVE] = g.prestige.expeditionsCompleted = g.getLocationAscensionRequirement(CAVE, 1);
    g.qi = g.qiNeeded();
    g.setActivity('body');
}

// Для первого уровня Дао важен минимум четырёх мистических вещей из десяти.
// Отдельно считаем вероятность собрать именно контрольный комплект 6 + 4.
function sampleOdds(ctx) {
    const loc = ctx.run("LOCATIONS.find(loc => loc.id === 'beast_cave')");
    const { minTier, maxTier, topTierChance: rare } = ctx.game.getExpeditionArtifactReward(loc, 'hunt');
    if (maxTier === 'uncommon') return { rare: 0, in10: 0, in20: 0, atLeastFour: 0 };
    assert.equal(minTier, 'uncommon');
    assert.equal(maxTier, 'rare');
    function odds(n, maxRare) {
        const chances = Array(n + 1).fill(0);
        chances[0] = 1;
        for (let i = 1; i <= n; i++) {
            for (let k = i; k > 0; k--) chances[k] = chances[k] * (1 - rare) + chances[k - 1] * rare;
            chances[0] *= 1 - rare;
        }
        return chances.slice(4, maxRare + 1).reduce((a, b) => a + b);
    }
    return { rare, in10: odds(10, 4), in20: odds(20, 14), atLeastFour: odds(10, 10) };
}

function hunt(ctx, body) {
    const g = ctx.game;
    prepareHero(g, body);
    const before = sampleOdds(ctx);
    assert.ok(g.ascendLocation(CAVE));
    const after = sampleOdds(ctx);
    const start = g.years;
    for (const [index, chance] of HUNTS.entries()) {
        ctx.roll(chance);
        assert.ok(g.startExpedition(CAVE, 'hunt'));
        const duration = g.getAdjustedExpeditionDuration();
        for (let i = 0; i < duration; i++) year(g);
        assert.ok(!g.expedition && !g.gameOver);
        assert.equal(g.artifacts.length, index + 1);
    }
    ctx.roll(.1);
    for (const candidate of g.getDiscipleCandidates()) g.hireDisciple(candidate.id);
    return {
        years: g.years - start, previousVisits: g.expeditionCompletions[CAVE] - HUNTS.length,
        trophies: inventory(g), materials: materials(g), odds: { before, after },
    };
}

function inventory(g) {
    return {
        uncommon: g.artifacts.filter(a => a.tier === 'uncommon').length,
        rare: g.artifacts.filter(a => a.tier === 'rare').length,
        equipped: Object.values(g.equippedArtifacts).filter(Boolean).length,
    };
}

function materials(g) {
    return { dust: g.artifactDust, essence: g.daoEssence };
}

function salvage(g) {
    const before = materials(g);
    const preview = g.getBulkDisassemblePreview('rare');
    const room = g.getDaoProgressRoom();
    assert.ok(g.disassembleArtifacts('rare'));
    const gain = {
        dust: g.artifactDust - before.dust, essence: g.daoEssence - before.essence,
        dao: room - g.getDaoProgressRoom(),
    };
    for (const key of Object.keys(gain)) assert.equal(gain[key], preview[key], key);
    return { ...gain, level: g.daoLevel, progress: Math.floor(g.daoProgress), remaining: inventory(g) };
}

function changeSect(g, sect) {
    const priorSect = g.sect.id;
    const techniques = g.getSectTechniques().map(t => t.id).filter(id => g.hasTechnique(id));
    const priorFormations = [...g.prestige.unlockedFormations];
    const before = {
        rank: g.sect.rank, contribution: g.sect.contribution, dao: g.daoLevel,
        disciples: g.disciplesState.roster.length, items: g.artifacts.length,
    };
    assert.ok(g.leaveSect());
    assert.ok(g.joinSect(sect));
    return {
        before, rank: g.sect.rank, contribution: g.sect.contribution, dao: g.daoLevel,
        disciples: g.disciplesState.roster.length, items: g.artifacts.length,
        lostTechniques: Array.from(techniques.filter(id => !g.hasTechnique(id))),
        rememberedDao: g.prestige.daoLevels[priorSect],
        retainedFormations: priorFormations.every(id => g.prestige.unlockedFormations.includes(id)),
        waitForMissions: g.sectMissions.length ? 0 : g.sectMissionTimer,
    };
}

// Обычные игровые тики и годы. Бросок .1 исключает неудачные прорывы
// на этом профиле. До достижения целевой ступени тренируем путь и медитируем.
function cultivate(g, targetRealm) {
    const start = g.years;
    let first = null;
    for (const id of FORMATIONS) assert.ok(g.selectFormation(id));
    while (!g.gameOver && g.years - start < 5000) {
        for (const id of FORMATIONS) {
            if (g.stones >= g.getFormationUpgradeCost(id)) g.buyFormation(id);
        }
        if (g.canBreakthrough() && g.daoLevel >= g.getRequiredDaoLevel()) {
            const result = g.breakthrough().result;
            assert.ok(['success', 'great'].includes(result), result);
            first ??= g.years - start;
            if (!targetRealm || g.realmIndex >= targetRealm) break;
        }
        const activity = g.daoLevel < g.getRequiredDaoLevel() ? g.getSectPracticeActivity() : 'meditation';
        if (activity !== g.currentActivity) g.setActivity(activity);
        year(g);
    }
    assert.ok(g.gameOver || (first !== null && (!targetRealm || g.realmIndex >= targetRealm)), 'Лимит лет симуляции');
    return { first, years: g.years - start, age: g.characterAge(), realm: g.realmIndex, died: g.gameOver };
}

function newLife(g, body) {
    assert.ok(g.rebirth(body, false), body);
    assert.ok(g.selectSpiritualRoot('single'));
    g.learnStartingTechnique();
    return { ...materials(g), realm: g.realmIndex, trophies: inventory(g) };
}

function sameLife(saved, switchToLake) {
    const g = session(saved).game;
    const change = switchToLake ? changeSect(g, 'moon_lake') : null;
    const reward = salvage(g);
    const cultivation = cultivate(g, 6);
    const inherited = !g.gameOver && g.isBodyUnlocked('dao_hermit') ? newLife(g, 'dao_hermit') : null;
    return { change, reward, cultivation, inherited };
}

function alchemist(saved, option) {
    const ctx = session(saved);
    const g = ctx.game;
    const loot = new Map(g.artifacts.map(a => [a.id, JSON.stringify(a)]));
    const inherited = newLife(g, 'alchemist_heir');
    assert.equal(g.artifacts.length, loot.size);
    for (const artifact of g.artifacts) {
        assert.equal(artifact.enhance, 0);
        assert.equal(artifact.transcend, 0);
        assert.equal(JSON.stringify(artifact), loot.get(artifact.id));
    }
    if (option === 'keep') {
        for (const slot of ['accessory', 'treasure']) {
            const item = g.artifacts.find(a => a.slot === slot);
            assert.ok(g.equipArtifact(item.id));
        }
    }
    if (option !== 'early') assert.ok(g.joinSect('moon_lake'));
    const reward = salvage(g);
    if (option === 'early') assert.ok(g.joinSect('moon_lake'));
    const cultivation = cultivate(g, 6);
    return { inherited, reward, cultivation, save: ctx.save() };
}

function hermit(saved) {
    const ctx = session(saved);
    const g = ctx.game;
    const inherited = newLife(g, 'dao_hermit');
    assert.ok(g.joinSect('jade_purity'));
    const cultivation = cultivate(g, 7);
    const change = changeSect(g, 'hidden_hermit');
    // При двух местах новая техника школы может остаться вне практики.
    const id = 'solitude_breath';
    if (!g.isTechEquipped(id)) {
        if (g.equippedTechniques.length >= g.getMaxTechSlots()) {
            assert.ok(g.unequipTechnique(g.equippedTechniques.find(t => t !== 'basic_breathing')));
        }
        assert.ok(g.equipTechnique(id));
    }
    // Оба варианта тратят один запас из двух копий общего сохранения.
    const alternative = session(ctx.save());
    const startingEssence = g.daoEssence;
    const xp = g.techXP[id] || 0;
    assert.ok(g.buyInsight());
    const insight = { cost: startingEssence - g.daoEssence, left: g.daoEssence, xp: g.techXP[id] - xp };
    const alt = alternative.game;
    assert.ok(alt.ascendTechnique('basic_breathing'));
    const ascension = {
        cost: startingEssence - alt.daoEssence, left: alt.daoEssence, level: alt.techLevels.basic_breathing,
        tier: alternative.run("TECHNIQUES.find(t => t.id === 'basic_breathing').tier"),
    };
    return { inherited, cultivation, change, insight, ascension };
}

function simulateSectRoutes() {
    const ctx = session();
    const warrior = hunt(ctx, 'wandering_warrior');
    const saved = ctx.save();
    const control = session();
    const alchemistHunt = hunt(control, 'alchemist_heir');
    const controlSave = control.save();
    const { save, ...lake } = alchemist(saved);
    const early = alchemist(saved, 'early');
    const keep = alchemist(saved, 'keep');
    return {
        warrior, stayWarrior: sameLife(saved, false), switchWarrior: sameLife(saved, true),
        alchemistHunt, stayAlchemist: sameLife(controlSave, false), switchAlchemist: sameLife(controlSave, true),
        lake, hermit: hermit(save),
        salvageBeforeJoining: { reward: early.reward, cultivation: early.cultivation },
        keepTwo: { reward: keep.reward, cultivation: keep.cultivation },
    };
}

if (require.main === module) console.log(JSON.stringify(simulateSectRoutes(), null, 2));
module.exports = { simulateSectRoutes };
