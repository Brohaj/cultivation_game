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

function run(change = () => {}, settings = config) {
    return checkBalance(settings, seed => {
        const rows = config.lives.map(({ life }) => ({
            life, age: 500, realm: 4, stones: seed === 10 ? 400 : 1600, adventures: 4,
        }));
        change(rows, seed);
        return rows;
    }, () => {});
}

test('Остатки отдельных серий могут отличаться при нормальном среднем', () => {
    assert.doesNotThrow(() => run());
});

test('Прогресс и экономика сравниваются отдельно для каждого номера жизни', () => {
    for (const [field, value] of [['age', 100], ['realm', 7], ['stones', 5000]]) {
        assert.throws(() => run(rows => { rows[2][field] = value; }), new RegExp('Жизнь 3, ' + field));
    }
    assert.throws(() => run(rows => { rows[0].adventures = 0; }), /Приключения/);
});

test('Хорошие прогоны не скрывают пустой кошелёк, потерю ступени и повреждение другой серии', () => {
    for (const change of [
        rows => { rows[0].stones = 0; },
        rows => { rows[0].realm = 2; },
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
