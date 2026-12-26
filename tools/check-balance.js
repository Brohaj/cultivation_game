// Сравниваем один и тот же этап в нескольких сериях. Если в одной жизни
// поменялся порядок наград, среднее меньше зависит от развилок конкретной серии.
const fs = require('node:fs');
const path = require('node:path');
const { simulate } = require('./simulate-balance');

const metrics = ['age', 'realm', 'stones'];

function checkBalance(config, run = simulate, log = console.log) {
    const { seeds, lives, adventures } = config;
    if (!Array.isArray(seeds) || !seeds.length || new Set(seeds).size !== seeds.length ||
        !seeds.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff)) {
        throw new Error('Нужны разные целые seed от 0 до 2^32 − 1');
    }
    const validRange = bounds => Array.isArray(bounds) && bounds.length === 2 &&
        bounds.every(Number.isFinite) && bounds[0] >= 0 && bounds[0] <= bounds[1];
    if (!Array.isArray(lives) || lives.length !== 4) throw new Error('Ожидаются пороги для четырёх жизней');
    for (const [index, rule] of lives.entries()) {
        if (rule.life !== index + 1 || !Number.isSafeInteger(rule.minRealm) || rule.minRealm < 0 ||
            !metrics.every(key => validRange(rule.ranges?.[key]))) {
            throw new Error(`Некорректные пороги для жизни ${index + 1}`);
        }
    }
    if (!validRange(adventures?.range) || !adventures.range.every(Number.isSafeInteger)) {
        throw new Error('Некорректный диапазон числа приключений');
    }

    const failures = [];
    let completed = 0;
    const series = seeds.map(seed => {
        const rows = run(seed, { quiet: true });
        if (!Array.isArray(rows) || rows.length !== lives.length) {
            throw new Error(`seed=${seed} — симулятор вернул неполные результаты`);
        }
        for (const [index, rule] of lives.entries()) {
            const row = rows[index];
            if (row?.life !== rule.life || !metrics.every(key => Number.isSafeInteger(row[key]) && row[key] >= 0)
                || !row.age || !Number.isSafeInteger(row.adventures) || row.adventures < 0) {
                throw new Error(`seed=${seed}, жизнь ${rule.life} — некорректные данные`);
            }
            if (row.realm < rule.minRealm || row.stones === 0) {
                failures.push(`seed=${seed}, жизнь ${row.life} — ступень ${row.realm} (минимум ${rule.minRealm}), камни ${row.stones} (нужен остаток)`);
            }
            completed += row.adventures;
        }
        log(`seed=${seed} · возраст/ступень/камни    ${rows.map(r => [r.age,r.realm,r.stones].join('/')).join('    ')}`);
        return rows;
    });
    for (const [index, rule] of lives.entries()) {
        const summary = [];
        for (const key of metrics) {
            const mean = series.reduce((sum, rows) => sum + rows[index][key], 0) / seeds.length;
            const [low, high] = rule.ranges[key];
            if (mean < low || mean > high) failures.push(`Жизнь ${rule.life}, ${key} — ${mean} вне [${low}, ${high}]`);
            summary.push(mean);
        }
        log(`Жизнь ${rule.life} в среднем · возраст ${summary[0]}, ступень ${summary[1]}, камни ${summary[2]}`);
    }
    log(`Завершено приключений за ${series.length * lives.length} жизней — ${completed}`);
    if (completed < adventures.range[0] || completed > adventures.range[1]) {
        failures.push(`Приключения — ${completed} вне [${adventures.range.join(', ')}]`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
}

if (require.main === module) {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--thresholds')) {
        console.error('Использование: node tools/check-balance.js [--thresholds путь.json]');
        process.exit(2);
    }
    const file = args.length ? path.resolve(args[1]) : path.join(__dirname, '../docs/balance_thresholds.json');
    try {
        checkBalance(JSON.parse(fs.readFileSync(file, 'utf8')));
        console.log('Пороговая проверка пройдена.');
    } catch (error) {
        console.error('Пороговая проверка не пройдена. ' + error.message);
        process.exitCode = 1;
    }
}

module.exports = { checkBalance };
