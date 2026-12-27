const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('./test-support');

test('Темп до бессмертия совпадает с профилем 23 ч на всех подуровнях, включая границы', () => {
    const ctx = createContext();
    const g = ctx.run('game');
    const baseline = [
        [110,70], [450,120], [1800,200], [11000,350], [45000,600], [135000,1000],
        [400000,1800], [1100000,3000], [3400000,5000], [9000000,10000], [27000000,50000]
    ];
    let prev = 70;
    for (const [realm, [qi, age]] of baseline.entries()) {
        g.realmIndex = realm;
        const scale = realm >= 4 && realm <= 9 ? 3.5 : 1;
        const max = Math.round(350 + (age - 350) * scale);
        for (let sub = 1; sub <= 4; sub++) {
            g.subLevel = sub;
            const stage = realm + '.' + sub;
            assert.equal(g.qiNeeded(), Math.floor(qi * scale * (1 + (sub - 1) * .6)), stage);
            assert.equal(g.naturalMaxAge(0), Math.floor(prev + (max - prev) * sub / 4), stage);
        }
        prev = max;
    }
});

test('Дао дорожает с 4 → 5 по 27 → 28, округление до 50 предшествует множителю', () => {
    const g = createContext().run('game');
    const costs = [80,100,120,140,560,630,700,770,840,1225,1400,1925,2275,2625,3150,
        3675,4200,4725,5425,6125,6650,7525,8225,8925,9800,10675,11550,12425,3850,4150];
    for (const [level, expected] of costs.entries()) {
        assert.equal(g.daoNeeded(level), expected, 'Прогноз от ' + level);
        g.daoLevel = level;
        assert.equal(g.daoNeeded(), expected, 'Практика от ' + level);
    }
    g.realmIndex = 9;
    g.subLevel = 4;
    assert.equal(g.getRequiredDaoLevel(), 28);
});
