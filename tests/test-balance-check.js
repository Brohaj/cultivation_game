// Умышленно плохой прогон должен останавливать CI. Все числа здесь синтетические.
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkBalance } = require('../tools/check-balance');

const config = {
    seeds: [10, 20],
    lives: [1, 2, 3, 4].map(life => ({
        life, minRealm: 3,
        ranges: { age: [400, 600], realm: [3, 5], stones: [800, 1200] },
    })),
    adventures: { range: [30, 40] },
};

function run(change = () => {}, settings = config, log = () => {}) {
    return checkBalance(settings, seed => {
        const rows = config.lives.map(({ life }) => ({
            life, age: 500, realm: 4, peakRealm: 4, dead: false, setbacks: 0,
            stones: seed === 10 ? 400 : 1600, adventures: 4,
        }));
        change(rows, seed);
        return rows;
    }, log);
}

test('Остатки отдельных серий могут отличаться при нормальном среднем', () => {
    assert.doesNotThrow(() => run());
});

test('Прогресс и экономика сравниваются отдельно для каждого номера жизни', () => {
    for (const [field, value] of [['age', 100], ['realm', 7], ['stones', 5000]]) {
        assert.throws(() => run(rows => {
            rows[2][field] = value;
            if (field === 'realm') rows[2].peakRealm = value;
        }), new RegExp('Жизнь 3, ' + field));
    }
    assert.throws(() => run(rows => { rows[0].adventures = 0; }), /Приключения/);
});

test('Одиночный откат после достижения цели учитывается в итоговом среднем и отчёте о смертях', () => {
    const logs = [];
    const loss = row => Object.assign(row, { realm: 2, peakRealm: 3, setbacks: 1, dead: true });
    run((rows, seed) => { if (seed === 10) loss(rows[3]); }, config, line => logs.push(line));
    assert.ok(logs.some(line => /seed=10, жизнь 4 .*3 → 2 .*смерть/.test(line)));
    assert.ok(logs.some(line => /Жизнь 4 .*итоговая ступень 3, .*откатов 1, смертей 1\/2/.test(line)));
    assert.throws(() => run(rows => loss(rows[3])), /Жизнь 4, realm/);
});

test('Недостижение минимума даже в одной жизни останавливает проверку при допустимых средних', () => {
    assert.throws(() => run((rows, seed) => {
        if (seed === 10) rows[0].realm = rows[0].peakRealm = 2;
    }), /seed=10, жизнь 1 .*ступень 2, минимум 3/);
});

test('Хорошие прогоны не скрывают пустой кошелёк и повреждение другой серии', () => {
    for (const change of [
        rows => { rows[0].stones = 0; },
        rows => { rows[0].realm = 2; },
        rows => { rows[0].peakRealm = 3; },
        rows => { delete rows[0].peakRealm; },
        rows => { rows[0].setbacks = -1; },
        rows => { rows[0].dead = 'нет'; },
        rows => { rows[3].age = NaN; },
        rows => { rows[1].adventures = -1; },
        rows => { rows.pop(); },
        rows => { rows[1].life = 1; },
    ]) {
        assert.throws(() => run((rows, seed) => { if (seed === 10) change(rows); }), /seed=10/);
    }
});

test('Недопустимый диапазон и повтор одного seed отклоняются до вызова симулятора', () => {
    const unexpected = () => assert.fail('Симуляция с некорректными условиями');
    assert.throws(() => run(unexpected, {...config, seeds:[1, 1]}), /seed/);
    assert.throws(() => run(unexpected, {...config, adventures:{range:[10, 1]}}), /диапазон/);
});
