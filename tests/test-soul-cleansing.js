const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function hero() {
    const ctx = createContext();
    const g = ctx.run("game.reset(); game.selectSpiritualRoot('common'); game.stop(); game");
    Object.assign(g, {realmIndex:7, subLevel:1, years:760, birthYear:540, strength:300, spirit:133});
    Object.assign(g.prestige, {totalRebirths:3, qualifiedRebirths:3, soulTainted:true});
    return {ctx,g};
}

function reload(saved) {
    const ctx = createContext(saved);
    return ctx.run('applyLoadedState(loadGame()); game');
}

function stock(g) {
    return [g.prestige.karma, g.prestige.karmaSpent, g.qi, g.pills, g.refinedPills, g.artifactDust, g.daoEssence];
}

test('Пятно на Небесах открывается при вознесении со скверной и сохраняется после очищения', () => {
    const id = 'tainted_immortal';
    for (const path of ['tainted','cleansed','pact','clean']) {
        const {ctx,g} = hero();
        const secret = ctx.run("MILESTONES.find(m => m.id === 'tainted_immortal')");
        assert.equal(secret.tier, 'secret');
        assert.equal(secret.category, 'secret');
        g.realmIndex = 9;
        g.subLevel = 4;
        g.prestige.karma = g.getSoulCleansing().karma.cost + 100;
        assert.ok(g.joinSect('abyss_cult'));
        g.daoLevel = g.getRequiredDaoLevel();
        g.qi = g.qiNeeded();
        if (path === 'cleansed') assert.ok(g.cleanseSoul('karma'));
        if (path === 'clean' || path === 'pact') g.prestige.soulTainted = false;
        if (path === 'pact') g.flags.abyssDemonChoice = 'accepted';
        g.checkMilestones();
        assert.equal(g.milestones.includes(id), false);
        ctx.run('Math.random=()=>0');
        assert.equal(g.breakthrough().result, 'ascension');
        assert.equal(g.milestones.includes(id), path === 'tainted');
        if (path === 'tainted') {
            assert.ok(g.cleanseSoul('karma'));
            const loaded = reload(ctx.saved());
            assert.equal(loaded.isSoulTainted(), false);
            assert.ok(loaded.prestige.permanentMilestones.includes(id));
            assert.ok(loaded.rebirth('peasant', false));
            assert.equal(loaded.milestones.filter(m => m === id).length, 1);
        }
    }
});

test('Загрузка учитывает скверну до подбора техник. Старое сохранение без скверны остаётся чистым', () => {
    const {ctx,g} = hero();
    g.prestige.karmaUpgrades.techSlots = 1;
    g.techniques = ['basic_breathing', 'iron_body', 'thunder_fist'];
    g.equippedTechniques = [...g.techniques];
    ctx.run('saveGame()');
    const saved = ctx.saved();
    const marked = reload(saved);
    assert.ok(marked.isSoulTainted());
    assert.equal(marked.getMaxTechSlots(), 2);
    assert.equal(marked.equippedTechniques.length, 2);
    assert.equal(marked.techniques.length, 3);
    delete saved.prestige.soulTainted;
    const clean = reload(saved);
    assert.equal(clean.isSoulTainted(), false);
    assert.equal(clean.getMaxTechSlots(), 3);
    assert.equal(clean.equippedTechniques.length, 3);
    assert.equal(marked.getQiMultiplier(), clean.getQiMultiplier() * .70);
    assert.equal(marked.naturalMaxAge(.15), Math.floor(clean.naturalMaxAge(.15) * .80));
});

test('Скверна вдвое ослабляет активные уровни Круга и не затрагивает защиту Фортуны', () => {
    const {g} = hero();
    g.prestige.lastBody = 'fortune_child';
    g.selectedFormations = ['wardCircle'];
    g.formations.wardCircle = 16;
    for (const [dao,reduction] of [[0,0],[5,.03125],[12,.085],[16,.125],[28,.125]]) {
        g.daoLevel = dao;
        assert.equal(g.getFormationBonus('demonReduction'), reduction);
        assert.equal(g.getDemonProtection(), .45 + reduction);
    }
    const qi = g.getQiMultiplier(), age = g.naturalMaxAge(), slots = g.getMaxTechSlots();
    g.prestige.karma = g.getSoulCleansing().karma.cost;
    assert.ok(g.cleanseSoul('karma'));
    assert.equal(g.formations.wardCircle, 16);
    assert.equal(g.getDemonProtection(), .45 + .25);
    assert.equal(qi, g.getQiMultiplier() * .70);
    assert.equal(age, Math.floor(g.naturalMaxAge() * .80));
    assert.equal(g.getMaxTechSlots(), slots + 1);
});

test('Ритуал с 4.1 расходует свободную карму один раз и сохраняет общий заработок после загрузки', () => {
    const {ctx,g} = hero();
    const cost = g.getSoulCleansing().karma.cost;
    assert.ok(Number.isInteger(cost) && cost > 0);
    g.realmIndex = 3;
    g.prestige.karma = cost;
    g.prestige.karmaSpent = 45;
    assert.equal(g.cleanseSoul('karma'), false);
    g.realmIndex = 4;
    g.prestige.karma = cost - 1;
    assert.equal(g.cleanseSoul('karma'), false);
    assert.equal(g.prestige.karma, cost - 1);
    g.prestige.karma = cost;
    const multiplier = g.getKarmaQiMultiplier();
    assert.ok(g.getSoulCleansing().karma.ready);
    assert.ok(g.cleanseSoul('karma'));
    const restored = reload(ctx.saved());
    assert.equal(restored.isSoulTainted(), false);
    assert.equal(restored.prestige.karma, 0);
    assert.equal(restored._getTotalKarmaSpent(), 45 + cost);
    assert.equal(restored.getKarmaQiMultiplier(), multiplier);
    restored.prestige.karma = cost;
    assert.equal(restored.cleanseSoul('karma'), false);
    assert.equal(restored.prestige.karma, cost);
});

test('Испытание с 6.1 требует 300 мощи и полной шкалы ци, Железное Тело не возвращает потраченное', () => {
    const {g} = hero();
    g.realmIndex = 5;
    g.qi = g.qiNeeded();
    assert.equal(g.cleanseSoul('fight'), false);
    g.realmIndex = 6;
    g.qi = g.qiNeeded() - 1;
    assert.equal(g.cleanseSoul('fight'), false);
    g.qi = g.qiNeeded();
    g.strength = 299;
    assert.equal(g.cleanseSoul('fight'), false);
    assert.equal(g.qi, g.qiNeeded());
    g.strength = 300;
    g.flags.ironBodyShare = .5;
    assert.ok(g.getSoulCleansing().fight.ready);
    assert.ok(g.cleanseSoul('fight'));
    assert.equal(g.isSoulTainted(), false);
    assert.equal(g.qi, 0);
    assert.equal(g.flags.ironBodyShare, undefined);
});

test('Озеро проверяет школу, ядровый ранг, три похода и весь рецепт. Алхимик тратит меньше обычных пилюль', () => {
    for (const [body,pills] of [['peasant',10],['alchemist_heir',8]]) {
        const {g} = hero();
        g.prestige.lastBody = body;
        Object.assign(g, {refinedPills:10, pills, artifactDust:130, daoEssence:120});
        g.flags.moonRuins = 3;
        assert.equal(g.cleanseSoul('moon'), false);
        g.milestones.push('ten_breakthroughs');
        assert.ok(g.joinSect('moon_lake'));
        g.sect.contribution = 749;
        assert.equal(g.cleanseSoul('moon'), false);
        g.sect.contribution = 750;
        g.flags.moonRuins = 2;
        assert.equal(g.cleanseSoul('moon'), false);
        g.flags.moonRuins = 3;
        const preview = g.getSoulCleansing().moon;
        assert.deepEqual([preview.ready, preview.pills, preview.refined, preview.dust, preview.essence],
            [true,pills,12,130,120]);
        for (const key of ['pills','refinedPills','artifactDust','daoEssence']) {
            g[key]--;
            const before = stock(g);
            assert.equal(g.cleanseSoul('moon'), false);
            assert.deepEqual(stock(g), before);
            assert.ok(g.isSoulTainted());
            g[key]++;
        }
        assert.ok(g.cleanseSoul('moon'));
        assert.equal(g.isSoulTainted(), false);
        assert.deepEqual([g.pills, g.refinedPills, g.artifactDust, g.daoEssence], [0,0,0,0]);
    }
});

test('Алтарь Кровавой Луны снимает скверну только при полном очищении, после загрузки выбор уже сделан', () => {
    for (const [spirit,choice,flag] of [[132,0,'purified_partial'],[133,1,'absorbed'],[133,0,'purified']]) {
        const {ctx,g} = hero();
        g.spirit = spirit;
        g.addAdventureRumor('demon_lair');
        assert.ok(g.acceptAdventure('demon_lair'));
        assert.equal(g.getSoulCleansing().altar.ready, false);
        assert.ok(g.chooseAdventureOption(0,0));
        assert.equal(g.getSoulCleansing().altar.requiredSpirit, 133);
        assert.equal(g.getSoulCleansing().altar.ready, spirit >= 133);
        assert.equal(g.cleanseSoul('altar'), false);
        assert.ok(g.chooseAdventureOption(0,choice));
        assert.equal(g.activeAdventures[0].flags[flag], true);
        assert.equal(g.isSoulTainted(), flag !== 'purified');
        if (flag === 'purified') {
            const after = reload(ctx.saved());
            assert.equal(after.isSoulTainted(), false);
            assert.equal(after.activeAdventures[0].currentStep, 2);
            assert.ok(after.activeAdventures[0].flags.purified);
        }
    }
});

test('В пути и при закрытой жизни ритуалы заблокированы. Неверный способ ничего не списывает', () => {
    const {g} = hero();
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect('moon_lake'));
    g.sect.contribution = 750;
    g.flags.moonRuins = 3;
    g.prestige.karma = g.getSoulCleansing().karma.cost;
    Object.assign(g, {strength:400, qi:g.qiNeeded(), refinedPills:12, artifactDust:120, daoEssence:120});
    const methods = ['karma','fight','moon'];
    const before = stock(g);
    for (const id of ['unknown','constructor','altar']) assert.equal(g.cleanseSoul(id), false);
    for (const id of methods) assert.ok(g.getSoulCleansing()[id].ready);
    for (const [obj,key,value] of [[g,'expedition',{}],[g,'activeAdventures',[{}]],[g,'gameOver',true],
        [g,'pendingRebirth',{}],[g.flags,'abyssDemonChoice','pending']]) {
        const old = obj[key];
        obj[key] = value;
        for (const id of methods) {
            assert.equal(g.getSoulCleansing()[id].ready, false);
            assert.equal(g.cleanseSoul(id), false);
        }
        obj[key] = old;
    }
    assert.deepEqual(stock(g), before);
    assert.ok(g.isSoulTainted());
});
