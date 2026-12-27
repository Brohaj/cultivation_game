const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function hero(setup = '') {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        game.realmIndex=5; game.subLevel=1; game.years=100; game.birthYear=0;
        game.spirit=16; game.luck=4; game.strength=120; game.stones=5000;
        game.milestones.push('win_combat', 'ten_breakthroughs');
        game.totalBreakthroughs=20;
        game.joinSect('jade_purity');
        const ticks = count => { for(let i=0;i<count;i++) game.tick(); };
        const refill = () => { game.qi=game.qiNeeded(); };
        const setMemory = (id, value) => game.prestige.daoLevels[id] = game.daoMemoryRecords[id] = value;
        const reload = () => {
            const data=JSON.parse(JSON.stringify(getSaveableState()));
            _validateImportedSave(data); applyLoadedState(data); game.stop();
        };
        ${setup}
    `);
    return ctx;
}

function near(value, expected) {
    assert.ok(Math.abs(value - expected) < 1e-8, value + ' != ' + expected);
}

test('Память Дао фиксирует только прежнюю жизнь, округляет половину вниз и ограничена уровнем 8', () => {
    const ctx = hero('game.addDaoProgress(1e5);');
    assert.equal(ctx.run('game.prestige.daoLevels.jade_purity'), 13);
    assert.equal(ctx.run('game.getDaoMemoryLimit()'), 0);
    assert.ok(ctx.run("game.leaveSect()"));
    assert.equal(ctx.run("game.joinSect('jade_purity')"), false);
    assert.equal(ctx.run("game.getDaoMemoryLimit('jade_purity')"), 0);
    ctx.run('game.prestige.daoLevels.moon_lake=26;game.prestige.daoLevels.crimson_flame=1;game.reset(true)');
    assert.equal(ctx.run("game.getDaoMemoryLimit('jade_purity')"), 6);
    assert.equal(ctx.run("game.getDaoMemoryLimit('moon_lake')"), 8);
    assert.equal(ctx.run("game.getDaoMemoryLimit('crimson_flame')"), 0);
    ctx.run("game.prestige.daoLevels.jade_purity=22");
    assert.equal(ctx.run("game.getDaoMemoryLimit('jade_purity')"), 6);
    assert.equal(ctx.run("game.reset(); game.getDaoMemoryLimit('jade_purity')"), 0);
});

test('Каждая школа ускоряет только своё занятие. Непрофильная тренировка и медитация не дают Дао', () => {
    const ctx = hero();
    for (const [sect, activities] of Object.entries({
        jade_purity:['dao'], moon_lake:['dao'], crimson_flame:['body'],
        abyss_cult:['body','fate'], hidden_hermit:['body','dao','fate'],
    })) {
        ctx.run(`game.sect.id='${sect}';setMemory('${sect}',12);`);
        const base = ctx.run("game.getDaoTrainingPerYear(false)");
        // К моменту вступления в Скрытую Секту рекорды остальных школ уже равны 12.
        const memory = sect === 'hidden_hermit' ? 3 : 1.5;
        near(ctx.run('game.getDaoTrainingPerYear()'), base * memory);
        for (const activity of ['meditation','dao','body','fate']) {
            const xp = ctx.run(`game.daoProgress=0;game.setActivity('${activity}');ticks(25);game.daoProgress`);
            near(xp, activities.includes(activity) ? base * memory : 0);
        }
    }
});

test('Граница памяти внутри тика учитывает остаток времени. При откате ниже неё бонус возвращается', () => {
    const ctx = hero("setMemory('jade_purity',12);game.daoLevel=5;game.setActivity('dao')");
    const ordinary = ctx.run('game.getDaoTrainingPerYear(false) / 25');
    ctx.run('game.daoProgress = game.daoNeeded() - game.getDaoTrainingPerYear() / 50;game.tick()');
    assert.equal(ctx.run('game.daoLevel'), 6);
    near(ctx.run('game.daoProgress'), ordinary / 2);
    near(ctx.run('game.tick();game.daoProgress'), ordinary * 1.5);
    ctx.run('game.realmIndex=6;game._applyDemonSetback()');
    assert.equal(ctx.run('game.daoLevel'), 5);
    near(ctx.run('game.getDaoTrainingPerYear()'), ctx.run('game.getDaoTrainingPerYear(false)') * 1.5);
    assert.equal(ctx.run('game.getDaoMemoryLimit()'), 6);
});

test('Награды не получают ускорения. В походе память действует на профильную тренировку', () => {
    const ctx = hero();
    const rewards = () => ctx.run(`JSON.stringify([game.getDaoSpeedMultiplier(),
        game.getExpeditionCultivationReward(LOCATIONS.find(l=>l.id==='spirit_forest')),
        game.getSpiritualPillEffect().dao])`);
    const before = rewards();
    ctx.run("setMemory('jade_purity',12)");
    assert.equal(rewards(), before);
    near(ctx.run("game.addDaoProgress(7)"),7);
    ctx.run("game.startExpedition('spirit_forest');game.setActivity('dao');ticks(25)");
    near(ctx.run('game.daoProgress'), 7 + ctx.run('game.getDaoTrainingPerYear()'));
});

test('Смена школы и загрузка сохраняют прежний порог. Возвращение и новый рекорд доступны после перерождения', () => {
    const ctx = hero("setMemory('jade_purity',4); game.addDaoProgress(1e5); reload()");
    assert.equal(ctx.run('game.getDaoMemoryLimit()'),2);
    assert.equal(ctx.run('game.prestige.daoLevels.jade_purity'),13);
    assert.ok(ctx.run("game.leaveSect()"));
    ctx.run('reload()');
    assert.equal(ctx.run("game.canJoinSect('jade_purity')"),false);
    assert.equal(ctx.run("game.joinSect('jade_purity')"),false);
    assert.ok(ctx.run("game.joinSect('moon_lake')"));
    assert.equal(ctx.run('game.getDaoMemoryLimit()'),0);
    assert.equal(ctx.run('game.getDaoMemoryLimit("jade_purity")'),2);
    assert.equal(ctx.run('game.leaveSect()'),false);
    assert.equal(ctx.run('game.sect.id'),'moon_lake');
    assert.ok(ctx.run("game.rebirth('peasant',false)"));
    assert.ok(ctx.run("game.realmIndex=5;game.joinSect('jade_purity')"));
    assert.equal(ctx.run('game.getDaoMemoryLimit()'),6);
    assert.equal(ctx.run('game.daoLevel'),0);
    near(ctx.run('game.getDaoTrainingPerYear()'),ctx.run('game.getDaoTrainingPerYear(false)')*1.5);
});

test('Подготовка начинается после заполнения ци. До Золотого Ядра и на вершине она недоступна', () => {
    const ctx = hero('game.realmIndex=2;refill();ticks(125)');
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
    assert.equal(ctx.run('game.realmIndex=REALMS.length-1;game.getJadePreparation().available'), false);
    ctx.run('game.realmIndex=3;game.qi=game.qiNeeded()-0.01;game.tick()');
    assert.equal(ctx.run('game.qi'),ctx.run('game.qiNeeded()'));
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
    const base=ctx.run('game.getBreakthroughChance()');
    near(ctx.run('ticks(124);game.getBreakthroughChance()'),base);
    assert.equal(ctx.run('game.getJadePreparation().yearsLeft'),1);
    near(ctx.run('game.tick();game.getBreakthroughChance()'),base+.01);
    // Удача продолжает расти пассивно на протяжении пятидесяти лет.
    near(ctx.run('ticks(1300);game.getBreakthroughChance() - game.getBreakthroughChance(false)'),.10);
    assert.equal(ctx.run('game.jadeMeditationTicks'),1250);
    assert.equal(ctx.run('game.getJadePreparation().yearsLeft'),0);
});

test('Пауза, загрузка, тренировка и поход сохраняют частичную подготовку. Выход из Нефрита обнуляет её', () => {
    const ctx = hero("refill();ticks(124);game.pause();ticks(25);reload()");
    assert.equal(ctx.run('game.jadeMeditationTicks'),124);
    ctx.run("game.start();game.stop();game.setActivity('body');ticks(25);game.setActivity('meditation')");
    assert.ok(ctx.run("game.startExpedition('spirit_forest')"));
    assert.equal(ctx.run('ticks(25);game.jadeMeditationTicks'),124);
    ctx.run('game._completeExpedition();game.tick()');
    assert.equal(ctx.run('game.getJadePreparation().points'),1);
    assert.ok(ctx.run("game.leaveSect()"));
    assert.equal(ctx.run("game.joinSect('jade_purity')"),false);
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
    assert.ok(ctx.run("game.rebirth('peasant',false)"));
    assert.ok(ctx.run("game.selectSpiritualRoot('common');game.stop();game.realmIndex=5;game.joinSect('jade_purity')"));
    assert.equal(ctx.run('refill();ticks(125);game.jadeMeditationTicks'),125);
    assert.equal(ctx.run('game.reset(true);game.jadeMeditationTicks'),0);
});

test('Расписание сначала набирает Дао и цель, подготовка идёт лишь после возврата к медитации', () => {
    const ctx = hero("refill();game.prestige.karmaUpgrades.practiceSchedule=1;game.setPracticePlan('strength',200)");
    assert.equal(ctx.run('game.currentActivity'),'dao');
    assert.equal(ctx.run('game.tick();game.jadeMeditationTicks'),0);
    assert.equal(ctx.run('game.daoLevel=game.getRequiredDaoLevel();game.tick();game.currentActivity'),'body');
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
    assert.equal(ctx.run('game.strength=200;game.tick();game.currentActivity'),'meditation');
    assert.equal(ctx.run('game.jadeMeditationTicks'),1);
});

test('Заблокированная попытка сохраняет подготовку. На успехе и неудаче расходуется и остаток', () => {
    const ctx = hero("refill();game.jadeMeditationTicks=149;");
    assert.equal(ctx.run('game.breakthrough().result'),'blocked');
    assert.equal(ctx.run('game.jadeMeditationTicks'),149);
    assert.equal(ctx.run('game.realmIndex=9;game.subLevel=4;game.daoLevel=game.getRequiredDaoLevel();refill();game.breakthrough().result'),'blocked');
    assert.equal(ctx.run('game.jadeMeditationTicks'),149);
    ctx.run("game.realmIndex=3;game.subLevel=1;refill();const roll=game.getBreakthroughChance(false)+.005;Math.random=()=>roll");
    assert.equal(ctx.run('game.breakthrough().result'),'success');
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
    assert.equal(ctx.run('refill();game.jadeMeditationTicks=249;Math.random=()=>.999;game.breakthrough().result'),'fail');
    assert.equal(ctx.run('game.jadeMeditationTicks'),0);
});

test('Демон проверяется без разовых бонусов. Предел эпохи и нижний порог прорыва учитывают подготовку', () => {
    const ctx = hero('game.daoLevel=9;refill();');
    const risk=ctx.run('game.getEffectiveDemonChance()');
    assert.ok(risk>0);
    ctx.run("game.jadeMeditationTicks=1250;game.flags._pillBreakthroughBonus=.25;");
    near(ctx.run('game.getEffectiveDemonChance()'),risk);
    assert.equal(ctx.run('game.realmIndex=3;game.getBreakthroughChance()'),.95);
    assert.equal(ctx.run("game.years=ERAS.find(e=>e.id==='dao_erosion').startYear;game.getBreakthroughChance()"),1);
    near(ctx.run('game.realmIndex=13; game.subLevel=4; delete game.flags._pillBreakthroughBonus;game.getBreakthroughChance()'),.11);
    near(ctx.run('game.getBreakthroughChance(false)'),.01);
});
