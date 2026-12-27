const PROJECT_ROOT = require('node:path').resolve(__dirname, '..');
// Регрессии дополнительных ошибок, найденных при полном проходе систем.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { createContext } = require('./test-support');

function contextWithArtifact() {
    const ctx = createContext();
    ctx.run(`game.artifacts=[{id:'clock',name:'Часы',slot:'treasure',tier:'epic',effects:{timeSpeed:20},
        enhance:0,transcend:0,investedDust:0,investedEssence:0}];
        game.equipArtifact('clock'); game.start();
        game.daoEssence=10000; game.artifactDust=10000; Math.random=()=>0;`);
    return ctx;
}

test('Смена ускоряющего артефакта на обычный пересчитывает действующие таймеры', () => {
    const ctx = contextWithArtifact();
    ctx.run(`game.artifacts.push({id:'plain',name:'Камень',slot:'treasure',tier:'common',effects:{spirit:1},enhance:0,transcend:0});
        game.equipArtifact('plain');`);
    assert.equal(ctx.run('game._currentSpeedMult'), ctx.run('game.getSpeedMultiplier()'));
    assert.equal(ctx.run('game._currentSpeedMult'), 1);
});

test('Заточка ускоряющего артефакта сразу меняет скорость времени', () => {
    const ctx = contextWithArtifact();
    assert.equal(ctx.run(`game.enhanceArtifact('clock',false).success`), true);
    assert.equal(ctx.run('game._currentSpeedMult'), ctx.run('game.getSpeedMultiplier()'));
    assert.ok(ctx.run('game._currentSpeedMult') > 1.2);
});

test('Слияние не может поглотить сам целевой артефакт', () => {
    const ctx = contextWithArtifact();
    ctx.run(`game.artifacts[0].enhance=10;`);
    assert.equal(ctx.run(`game.fuseArtifacts('clock','clock')`), false);
    assert.equal(ctx.run('game.artifacts.length'), 1);
    assert.equal(ctx.run('game.daoEssence'), 10000);
});

test('Генерация в одном миллисекундном такте с одинаковым RNG даёт разные ID', () => {
    const ctx = createContext();
    const ids = JSON.parse(ctx.run(`JSON.stringify((() => {
        Date.now=()=>12345; Math.random=()=>.5;
        return Array.from({length:100},()=>game.generateArtifact('common').id);
    })())`));
    assert.equal(new Set(ids).size, 100);
});

test('Вознесение техники ждёт выдачи уже оплаченного опыта прежнего тира', () => {
    const ctx = createContext();
    ctx.run(`game.realmIndex=12; game.years=30000; game.daoEssence=10000;
        game.learnTechnique('oblivion_memory'); game.techLevels.oblivion_memory=10;
        game._pendingInsightXP={oblivion_memory:23210}; game._insightTicksLeft=9;`);
    assert.equal(ctx.run(`game.getTechAscendInfo('oblivion_memory').insightPending`), true);
    assert.equal(ctx.run(`game.ascendTechnique('oblivion_memory')`), false);
    assert.equal(ctx.run('game.daoEssence'), 10000);
    ctx.run(`for(let i=0;i<9;i++) game._tickInsightXP();`);
    assert.equal(ctx.run(`game.ascendTechnique('oblivion_memory')`), true);
    assert.equal(ctx.run('game.techLevels.oblivion_memory'), 1);
    assert.equal(ctx.run('game.techXP.oblivion_memory'), 0);
    assert.equal(ctx.run('game._pendingInsightXP'), null);
});

test('Вознесение техники времени пересчитывает фактическую скорость', () => {
    const ctx = createContext();
    ctx.run(`game.realmIndex=12; game.years=30000; game.daoEssence=10000;
        game.learnTechnique('oblivion_memory'); game.techLevels.oblivion_memory=10; game.start();`);
    assert.equal(ctx.run(`game.ascendTechnique('oblivion_memory')`), true);
    assert.equal(ctx.run('game._currentSpeedMult'), ctx.run('game.getSpeedMultiplier()'));
    assert.equal(ctx.run('game._currentSpeedMult'), 1.015);
});

test('Обмен ресурсов отвергает отрицательные, дробные и нечисловые объёмы', () => {
    const ctx = createContext();
    ctx.run(`game.prestige.lastBody='merchant_son'; game.stones=100; game.artifactDust=0;`);
    for (const amount of [-1,0,.5,NaN,Infinity]) {
        assert.equal(ctx.run(`game.exchangeResources('stones','dust',${amount})`), false);
    }
    assert.equal(ctx.run('game.stones'), 100);
    assert.equal(ctx.run('game.artifactDust'), 0);
    assert.equal(ctx.run(`game.exchangeResources('stones','dust',2)`), true);
    assert.equal(ctx.run('game.stones'), 80);
    assert.equal(ctx.run('game.artifactDust'), 2);
});

test('Случайное событие не меняет жизнь во время выбора перерождения', () => {
    const ctx = createContext();
    ctx.run(`game.pendingRebirth={karmaGain:10}; game.gameOver=false;
        game._onEraChange=()=>{throw new Error('Событие после завершения жизни');};
        game.years=301; game._lastEraId='peace';
        Math.random=()=>{throw new Error('Бросок события после завершения жизни');};`);
    const before = ctx.run('JSON.stringify(getSaveableState())');
    ctx.run('game.triggerEvent();');
    assert.equal(ctx.run('JSON.stringify(getSaveableState())'), before);
});

function elderlyHermit() {
    const ctx = createContext();
    ctx.run(`game.reset(); game.selectSpiritualRoot('common');
        game.realmIndex=7; game.subLevel=2; game.years=9000; game.birthYear=0;
        game.prestige.lastBody='dao_hermit'; game.prestige.bodyAscensions.dao_hermit=3;
        game.daoEssence=160; game.learnTechnique('wood_rejuvenation');
        game.techLevels.wood_rejuvenation=10; Math.random=()=>.99;`);
    return ctx;
}

test('Вознесение Отшельника пропускает смертельный сброс и сохраняет эссенцию', () => {
    const ctx = elderlyHermit();
    const info = ctx.run("game.getTechAscendInfo('wood_rejuvenation')");
    assert.deepEqual([info.ageBefore, info.ageAfter, info.lethal], [10911,7931,true]);
    ctx.run("game.passYear()");
    assert.equal(ctx.run('game.gameOver'), false);
    assert.equal(ctx.run('game.daoEssence'), 160);
    assert.equal(ctx.run('game.techLevels.wood_rejuvenation'), 10);
    ctx.run(`game.years=${info.ageAfter - 1}; game.passYear()`);
    assert.equal(ctx.run('game.daoEssence'), 160, 'На самой границе предел уже смертелен');
    ctx.run(`game.years=${info.ageAfter - 2}; game.passYear()`);
    assert.equal(ctx.run('game.daoEssence'), 0);
    assert.equal(ctx.run('game.techLevels.wood_rejuvenation'), 1);
    assert.equal(ctx.run('game.maxAge()'), info.ageAfter);
});

test('Предпросмотр вознесения учитывает сродство, другие бонусы долголетия и не меняет героя', () => {
    const ctx = elderlyHermit();
    ctx.run(`game.spiritualRoot.elements=['wood'];
        game.getArtifactBonus=key=>key==='lifespan'?20:0;
        const testTech=SECT_TECHNIQUES.moon_elixir_body;
        TECHNIQUES.push({...testTech});game.learnTechnique(testTech.id);game.techLevels[testTech.id]=5;`);
    const before = ctx.run('JSON.stringify(getSaveableState())');
    const info = ctx.run("game.getTechAscendInfo('wood_rejuvenation')");
    assert.equal(ctx.run('JSON.stringify(getSaveableState())'), before);
    assert.equal(ctx.run('game.maxAge()'), info.ageBefore);
    assert.equal(ctx.run("game.ascendTechnique('wood_rejuvenation')"), true);
    assert.equal(ctx.run('game.maxAge()'), info.ageAfter);
});

test('Оценка риска похода учитывает повторный бросок за каждый оставшийся год', () => {
    const ctx = createContext();
    ctx.run(`game.getEffectiveDangerLevel=()=>100;game.getCombatPower=()=>50;`);
    const risk = ctx.run('game.getExpeditionRisk(LOCATIONS[1],10)');
    assert.equal(risk.annual, .15);
    assert.ok(Math.abs(risk.total - (1 - 0.85 ** 10)) < 1e-10);
    assert.equal(ctx.run('game.getExpeditionRisk(LOCATIONS[1],0).total'), 0);
    assert.equal(ctx.run('game.getCombatPower=()=>100;game.getExpeditionRisk(LOCATIONS[1],10).total'), 0);
});

test('Сбой записи после перерождения оставляет предыдущий выбор в хранилище', () => {
    const ctx = createContext();
    ctx.run(`game.reset();game.selectSpiritualRoot('common');game.realmIndex=3;
        game.beginRebirth(false);saveGame();`);
    const before = ctx.saved();
    assert.ok(before.pendingRebirth);
    ctx.run(`localStorage.setItem=()=>{throw new Error('quota')};game.rebirth('peasant',false);`);
    assert.deepEqual(ctx.saved(), before);
});

test('Экспорт игрока v14 проходит миграцию и повторную загрузку без потери прогресса', () => {
    const original = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'test-fixtures/player-report-v14.json'), 'utf8'));
    const ctx = createContext(original);
    ctx.run('applyLoadedState(loadGame()); saveGame();');
    const migrated = ctx.saved();
    assert.equal(migrated.version, 18);
    for (const key of ['qi','stones','pills','refinedPills','spiritualPills','heavenlyPills','artifactDust','daoEssence',
        'strength','spirit','luck','years','birthYear','realmIndex','subLevel','daoProgress','daoLevel']) {
        assert.equal(migrated[key], original[key] ?? 0, key);
    }
    assert.deepEqual(migrated.equippedTechniques, original.equippedTechniques.slice(0, 2));
    for (const key of ['techniques','techLevels','techXP','equippedArtifacts',
        'formations','selectedFormations','sect','sectMissions','ascendedLocations','expeditionCompletions']) {
        assert.deepEqual(migrated[key], original[key], key);
    }
    const pearl = original.artifacts.find(a => a.id === 'art_1791747631144_3112');
    assert.deepEqual(pearl.effects, { statXpSpeed: 11.9 });
    assert.deepEqual(migrated.artifacts, original.artifacts.map(a => a === pearl ? { ...a, effects: { qi: 11.9 } } : a));
    assert.deepEqual(migrated.prestige, { ...original.prestige, karmaSpent: 0, qualifiedRebirths: 0, bodyLives: {},
        previousLife: null, firstAscension: null, lastNineSunsYear: null,
        hiddenTechMemory: {}, moonArmorPriority: false, soulTainted: false,
        expeditionsCompleted: 32, // 13 в Лесу, 6 в Пещере, 4 на Аукционе, 7 в Руинах и 2 в Бездне
        // Счётчик старых побед не выдаёт герою встречи с жителями задним числом.
        lore: {
            forest: { visits: 0, free: 0, found: {}, additions: {}, seen: {} },
            cave: { visits: 0, free: 0, found: {}, additions: {}, seen: {} },
            ruins: { visits: 0, free: 0, found: {}, additions: {}, seen: {} },
            abyss: { visits: 0, free: 0, found: {}, additions: {}, seen: {} },
            palace: { visits: 0, free: 0, found: {}, additions: {}, seen: {} }
        },
        loreUnread: [], personalHistory: [],
        lifetimeBreakthroughs: original.totalBreakthroughs, heavenlyStats: original.prestige.heavenlyStats ?? {} });
    const reloaded = createContext(migrated);
    reloaded.run('applyLoadedState(loadGame()); saveGame();');
    assert.deepEqual(reloaded.saved(), migrated);
});

test('Завершённая жизнь не получает задания и не покупает формации; живая сохраняет действия', () => {
    for (const status of ['alive','dead','pending']) {
        const ctx = createContext();
        ctx.run(`game.realmIndex=7;game.daoLevel=20;game.spirit=100;game.stones=1000;
            game.sect={id:'jade_purity',rank:0,contribution:0};
            game.sectMissions=[{templateId:'prove_spirit',text:'Проверка',check:{spirit:10},reward:{stones:7,contribution:5},cooldown:0}];
            game.selectedFormations=['qiPillar'];game.formations.qiPillar=0;
            game.prestige.unlockedFormations=['qiPillar','fateHall'];Math.random=()=>.5;`);
        if (status === 'dead') ctx.run('game.gameOver=true;');
        if (status === 'pending') ctx.run('game.beginRebirth(false);');
        const snapshot = `JSON.stringify({stones:game.stones,sect:game.sect,missions:game.sectMissions,flags:game.flags,
            formations:game.formations,selected:game.selectedFormations,karma:game.prestige.karma,
            lastLifeResources:game.prestige.lastLifeResources,daoProgress:game.daoProgress,daoLevel:game.daoLevel})`;
        const before = ctx.run(snapshot);
        const expected = status === 'alive';
        assert.equal(ctx.run('game.canCompleteSectMission(0)'), expected, status);
        assert.equal(ctx.run('game.completeSectMission(0)'), expected, status);
        assert.equal(ctx.run("game.buyFormation('qiPillar')"), expected, status);
        assert.equal(ctx.run("game.selectFormation('fateHall')"), expected, status);
        if (!expected) assert.equal(ctx.run(snapshot), before, status + ': нет изменений завершённой жизни');
    }
});

test('Четыре пожертвования и уход не меняют завершённую жизнь, но работают у живого героя', () => {
    for (const status of ['alive','dead','pending']) {
        const ctx = createContext();
        ctx.run(`game.realmIndex=7;game.daoLevel=10;game.stones=1000;game.pills=100;game.daoEssence=100;game.artifactDust=100;
            game.sect={id:'jade_purity',rank:0,contribution:0};game.sectMissions=[];Math.random=()=>.5;
            game.milestones.push('win_combat');`);
        if (status === 'dead') ctx.run('game.gameOver=true;');
        if (status === 'pending') ctx.run('game.beginRebirth(false);');
        const snapshot = `JSON.stringify({stones:game.stones,pills:game.pills,essence:game.daoEssence,dust:game.artifactDust,
            sect:game.sect,flags:game.flags,daoLevel:game.daoLevel,daoProgress:game.daoProgress,prestige:game.prestige})`;
        const before = ctx.run(snapshot);
        for (const action of ['donateStones','donatePills','donateEssence','donateDust']) {
            assert.equal(ctx.run(`game.${action}(10)`), status === 'alive', status + ': ' + action);
        }
        assert.equal(ctx.run('game.leaveSect()'), status === 'alive', status + ': уход');
        if (status !== 'alive') assert.equal(ctx.run(snapshot), before, status);
    }
});

test('Вступление после завершения жизни не открывает постоянные формации и посещённую секту', () => {
    for (const status of ['alive','dead','pending']) {
        const ctx = createContext();
        ctx.run(`game.realmIndex=7;game.milestones=['ten_breakthroughs'];game.years=100;Math.random=()=>.5;`);
        if (status === 'dead') ctx.run('game.gameOver=true;');
        if (status === 'pending') ctx.run('game.beginRebirth(false);');
        const snapshot = `JSON.stringify({sect:game.sect,techniques:game.techniques,prestige:game.prestige,flags:game.flags})`;
        const before = ctx.run(snapshot);
        assert.equal(ctx.run("game.canJoinSect('moon_lake')"),status === 'alive',status);
        assert.equal(ctx.run("game.joinSect('moon_lake')"),status === 'alive',status);
        if (status === 'alive') {
            assert.equal(ctx.run("game.prestige.unlockedFormations.includes('alchemyFurnace')"),true);
            assert.equal(ctx.run("game.prestige.permanentMilestones.includes('visited_sect_moon_lake')"),true);
        } else assert.equal(ctx.run(snapshot),before,status);
    }
});

test('Старое вознесение царства не списывает ресурсы после завершения жизни', () => {
    for (const status of ['alive','dead','pending']) {
        const ctx = createContext();
        ctx.run(`game.realmIndex=7;game.strength=10000;game.stones=10000;game.daoEssence=1000;game.artifactDust=1000;
            Math.random=()=>.5;game.startExpedition('spirit_forest');
            game.years+=game.getAdjustedExpeditionDuration();game.tickExpedition();
            game.expeditionCompletions.spirit_forest=game.getLocationAscensionRequirement('spirit_forest',1);`);
        if (status === 'dead') ctx.run('game.gameOver=true;');
        if (status === 'pending') ctx.run('game.beginRebirth(false);');
        const snapshot = 'JSON.stringify({stones:game.stones,essence:game.daoEssence,dust:game.artifactDust,ascended:game.ascendedLocations})';
        const before = ctx.run(snapshot);
        assert.equal(ctx.run("game.canAscendLocation('spirit_forest')"),status === 'alive',status);
        assert.equal(ctx.run("game.ascendLocation('spirit_forest')"),status === 'alive',status);
        if (status === 'alive') assert.equal(ctx.run('game.ascendedLocations.spirit_forest'),1);
        else assert.equal(ctx.run(snapshot),before,status);
    }
});

test('Аура и скульптор заполняют только остаток шкалы, сохраняя флаг встречи и награду духа', () => {
    for (const [id, flag, spirit] of [['dark_lord_aura', 'met_dark_lord', 0], ['sculptor_cultivator', 'met_sculptor', 1]]) {
        for (const room of [0, 13]) {
            const ctx = createContext();
            ctx.run(`game.realmIndex=3; game.subLevel=3; game.spirit=48;
                game.qi=game.qiNeeded()-${room};
                game.getChainEvent=()=>null;
                const available=MANHUA_ENCOUNTERS.filter(e=>!e.condition || e.condition(game));
                const index=available.findIndex(e=>e.id==='${id}');
                const rolls=[.75, .01, (index+.5)/available.length];
                Math.random=()=>rolls.shift() ?? .5;
                game.triggerEvent();`);
            assert.equal(ctx.run(`game.flags.${flag}`), true, id);
            assert.equal(ctx.run('game.spirit'), 48 + spirit, id);
            assert.equal(ctx.run('game.qi'), ctx.run('game.qiNeeded()'), id);
        }
    }
});

test('Загрузка исправляет старое переполнение ци и сохраняет дробный прогресс в пределах шкалы', () => {
    const ctx = createContext();
    ctx.run(`game.selectSpiritualRoot('common'); game.realmIndex=3; game.subLevel=3; saveGame();`);
    const limit = ctx.run('game.qiNeeded()');
    for (const qi of [limit * 1.25, limit - 13.2]) {
        const loaded = createContext({...ctx.saved(), qi});
        loaded.run('applyLoadedState(loadGame()); saveGame();');
        assert.equal(loaded.run('game.qi'), Math.min(qi, limit));
        assert.equal(loaded.saved().qi, Math.min(qi, limit));
    }
});

test('Хроника озера учитывает свободное место для ци и не выводит погрешность дробных чисел', () => {
    const ctx = createContext();
    ctx.run(`game.realmIndex=3; game.subLevel=3;
        const lake=EVENTS.find(e=>e.id==='lake_meditation');
        const log=[]; addLog=text=>log.push(text);`);
    for (const room of [0, 13, 13.2]) {
        ctx.run(`log.length=0; game.qi=game.qiNeeded()-${room}; game.executeEvent(lake);`);
        const text = ctx.run("log.join(' ')");
        assert.equal(ctx.run('game.qi'), ctx.run('game.qiNeeded()'));
        assert.doesNotMatch(text, /[.,]\d{6,}/);
        if (room === 0) assert.doesNotMatch(text, /\+\s*[1-9][\d\s.,]*ци/iu);
        if (room === 13) assert.match(text, /\+\s*13\s*ци/iu);
        if (room === 13.2) assert.match(text, /\+\s*13(?:[.,]2)?\s*ци/iu);
    }
});
