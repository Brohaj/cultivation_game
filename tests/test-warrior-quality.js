const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function hero() {
    const ctx = createContext();
    ctx.run(`
        game.reset(); game.selectSpiritualRoot('common'); game.stop();
        game.realmIndex=7; game.years=100; game.stones=10000;
        game.strength=500; game.luck=0;
        game.milestones.push('win_combat'); game.joinSect('crimson_flame');
        game.prestige.lastBody='wandering_warrior';
        game._autoExpeditionEnabled=false;
        const cave=LOCATIONS.find(loc=>loc.id==='beast_cave');
        const loc=id=>LOCATIONS.find(l=>l.id===id);
        const reward=(id,mode='regular')=>game.getExpeditionArtifactReward(loc(id),mode);
        const ascend=n=>game.prestige.bodyAscensions.wandering_warrior=n;
        game.ascendedLocations.beast_cave=1;
    `);
    return ctx;
}

test('Вероятность качества Воина совпадает с добычей по обе стороны порога на каждой звезде', () => {
    const ctx = hero();
    for (let star = 0; star <= 3; star++) {
        const chance = [0.25, 0.4375, 0.578125, 0.68359375][star];
        const preview = ctx.run(`ascend(${star}); reward('beast_cave','hunt')`);
        assert.equal(preview.topTierChance, chance);
        assert.equal(preview.qualityRolls, star+1);
        assert.equal(preview.firstChance, 1);
        assert.equal(preview.secondChance, 0);
        const regular = ctx.run("reward('beast_cave')");
        assert.equal(regular.firstChance, .3);
        assert.equal(regular.topTierChance, chance);
        assert.equal(ctx.run('game.getExpeditionFailChance(cave)'), 0);
        for (const [roll, expected] of [[0,'uncommon'], [1-chance-1e-8,'uncommon'],
            [1-chance+1e-8,'rare'], [.999999,'rare']]) {
            assert.ok(ctx.run(`Math.random=()=>${roll};game.startExpedition('beast_cave','hunt')`));
            ctx.run('game.years+=game.getExpeditionTimeLeft();game.tickExpedition()');
            assert.equal(ctx.run('game.artifacts.length'), 1);
            assert.equal(ctx.run('game.artifacts.pop().tier'), expected);
        }
    }
});

test('Аукцион, фиксированное качество, безопасный Лес и обычные находки не получают бонус', () => {
    const ctx = hero();
    ctx.run('ascend(3); game.ascendedLocations.heavenly_auction=1; Math.random=()=>.6');
    assert.equal(ctx.run("reward('heavenly_auction').topTierChance"), .25);
    for (const id of ['heavenly_auction','spirit_forest','sect_secret_realm']) {
        assert.equal(ctx.run(`reward('${id}').qualityRolls`), 1);
    }
    assert.equal(ctx.run("reward('sect_secret_realm').topTierChance"), 1);
    assert.equal(ctx.run('game.generateArtifact().tier'), 'uncommon');
    ctx.run('game.ascendedLocations.spirit_forest=1');
    assert.equal(ctx.run("reward('spirit_forest').topTierChance"), .9375);
    assert.equal(ctx.run("game.startExpedition('heavenly_auction')"), true);
    assert.equal(ctx.run('game._completeExpedition();game.artifacts.pop().tier'), 'uncommon');
});

test('При тех же бросках обычная Пещера даёт тот же объём добычи. Растёт качество самой вещи', () => {
    function visit(star, roll) {
        const ctx = hero();
        return JSON.parse(ctx.run(`
            ascend(${star});
            let draws = 0;
            Math.random=()=>{ draws++;return ${roll}; };
            game.startExpedition('beast_cave');
            game.years+=game.getExpeditionTimeLeft();game.tickExpedition();
            JSON.stringify({draws,stones:game.stones, essence:game.daoEssence, dust:game.artifactDust,
                pills:game.pills, items:game.artifacts.length, tier:game.artifacts[0]?.tier});
        `));
    }
    assert.deepEqual(visit(3, .7), visit(0, .7));
    assert.equal(visit(3, .7).items, 0);
    // Используем разные значения для шанса выпадения и качества одной и той же вещи.
    const ctx = hero();
    ctx.run(`
        const drawTier=game._rollArtifactTier.bind(game);
        game._rollArtifactTier = n => {
            const original=Math.random;
            Math.random=()=>.6;
            try { return drawTier(n); } finally { Math.random=original; }
        };
        Math.random=()=>.12;
    `);
    for (const [stars, expected] of [[0,'uncommon'],[1,'rare']]) {
        assert.ok(ctx.run(`ascend(${stars});game.startExpedition('beast_cave')`));
        ctx.run('game._completeExpedition()');
        assert.equal(ctx.run('game.artifacts.pop().tier'), expected);
    }
    const a=visit(0,.1), b=visit(3,.1);
    assert.equal(b.items,1);
    assert.deepEqual(b,a);
});

test('Дитя Небес сохраняет гарантированный минимум и бонусный предмет. Звёзды Воина ему не передаются', () => {
    const ctx = hero();
    const item = ctx.run(`ascend(3);game.prestige.lastBody='heavens_child';
        game.prestige.bodyAscensions.heavens_child=2;reward('immortal_palace')`);
    assert.equal(item.qualityRolls,1);
    assert.equal(item.minTier,'epic');
    assert.equal(item.maxTier,'epic');
    assert.equal(item.topTierChance,1);
    assert.equal(item.extraArtifact,true);
});
