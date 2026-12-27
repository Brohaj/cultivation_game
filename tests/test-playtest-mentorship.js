const test = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./test-support');
const { manageSectEconomy } = require('../tools/playtest-mentorship');
const { measureInput } = require('../tools/playtest-input');
const { createStrategy } = require('../tools/playtest-strategy');
const { catalog, normalizePolicy } = require('../tools/playtest-policy');

function setup(rank = 0, realm = 8) {
    const ctx = createContext();
    const g = ctx.run('Math.random = () => .2; game');
    const ranks = ctx.run('getSectRanks("moon_lake")');
    g.realmIndex = realm;
    g.years = 100;
    g.milestones.push('ten_breakthroughs');
    assert.ok(g.joinSect('moon_lake'));
    g.sect.contribution = ranks[rank].contribution;
    g._syncSectRank(false);
    g.sectMissions = [];
    g.stones = g.daoEssence = g.artifactDust = g.pills = 0;
    const act = (reserve, options) => manageSectEconomy(ctx, reserve, options);
    return { g, ctx, act, ranks };
}

const pillOrder = (amount, contribution = 10) => ({
    templateId: 'donate_pills_sect', check: { pillsDonated: amount },
    reward: { contribution, stones: 4 }, pillsDonatedAtStart: 0, cooldown: 0
});

test('Заявка на пилюли закрывается одной сдачей остатка, без частичной оплаты из резерва', () => {
    const { g, act } = setup();
    g.sectMissions = [pillOrder(6)];
    g.flags.pillsDonated = 2;
    g.pills = 8;
    act({ pills: 5 }, { allowSpending: false });
    assert.equal(g.pills, 8);
    assert.equal(g.flags.sectMissionsCompleted || 0, 0);
    g.pills++;
    act({ pills: 5 }, { allowSpending: false });
    assert.equal(g.pills, 5);
    assert.equal(g.flags.pillsDonated, 6);
    assert.equal(g.stones, 4);
    assert.equal(g.flags.sectMissionsCompleted, 1);
    assert.ok(g.sectMissions[0].cooldown > 0);
});

test('Бесплатные поручения дают ресурсы до оплаты остальных. Каждая валюта защищена отдельно', () => {
    const { g, act } = setup();
    const reserve = { stones: 10, dust: 20, essence: 30, pills: 40 };
    Object.assign(g, { stones: 10, artifactDust: 20, daoEssence: 30, pills: 40 });
    g.sectMissions = [
        { cost: { stones: 3 }, reward: { contribution: 3 } },
        { reward: { stones: 3 } },
        { cost: { dust: 1, essence: 1, pills: 1 }, reward: { contribution: 2 } }
    ];
    act(reserve, { allowSpending: false });
    assert.equal(g.stones, 10);
    assert.equal(g.flags.sectMissionsCompleted, 2);
    for (const field of ['artifactDust', 'daoEssence', 'pills']) {
        g[field]++;
        act(reserve, { allowSpending: false });
    }
    assert.equal(g.flags.sectMissionsCompleted, 3);
    assert.deepEqual([g.artifactDust, g.daoEssence, g.pills], [20, 30, 40]);
});

test('Одна партия покрывает поручение и недостающий вклад до ранга, с учётом награды', () => {
    const { g, act, ranks } = setup();
    g.sect.contribution = ranks[1].contribution - 34;
    g.sectMissions = [pillOrder(3, 12)];
    g.pills = 100;
    const needed = g.getSectDonationToRank('pills');
    assert.ok(needed > 3 && needed < 7);
    const donations = [];
    const give = g.donatePills;
    g.donatePills = amount => { donations.push(amount); return give.call(g, amount); };
    act({}, { targetRank: 1 });
    assert.deepEqual(donations, [needed]);
    assert.equal(g.flags.sectMissionsCompleted, 1);
    assert.equal(g.getSectRankIndex(), 1);
});

test('Новая ставка действует сразу. До следующей ступени и сверх цели взносов нет', () => {
    const { g, act, ranks } = setup(0, 3);
    g.pills = 5000;
    const first = g.getSectDonationToRank('pills');
    act({}, { fastRank: true });
    assert.equal(g.pills, 5000 - first);
    assert.equal(g.getSectRankIndex(), 1);
    g.realmIndex = 8;
    const second = g.getSectDonationToRank('pills');
    act({}, { fastRank: true, targetRank: 2 });
    assert.equal(g.pills, 5000 - first - second);
    assert.ok(g.sect.contribution >= ranks[2].contribution && g.sect.contribution < ranks[2].contribution + 8);
    act({}, { fastRank: true, targetRank: 2 });
    assert.equal(g.pills, 5000 - first - second);
});

test('Ускоренный ранг сочетает все четыре ресурса. До готовности и при приоритете формаций траты отложены', () => {
    const { g, act, ranks } = setup();
    g.sect.contribution = ranks[1].contribution - 31;
    Object.assign(g, { pills: 4, daoEssence: 6, artifactDust: 12, stones: 119 });
    const wallet = () => [g.pills, g.daoEssence, g.artifactDust, g.stones];
    const reserve = { pills: 2, essence: 1, dust: 3, stones: 100 };
    const fast = { fastRank: true, targetRank: 1 };
    act(reserve, fast);
    assert.deepEqual(wallet(), [4, 6, 12, 119]);
    g.stones += 2;
    for (const option of [{ saveStones: true }, { allowSpending: false }, { temporary: true }, { fastRank: false }]) {
        act(reserve, { ...fast, ...option });
        assert.deepEqual(wallet(), [4, 6, 12, 121]);
    }
    act(reserve, fast);
    assert.deepEqual(wallet(), [2, 1, 3, 101]);
    assert.equal(g.getSectRankIndex(), 1);
});

test('Повторная проверка не тратит резерв, если между пожертвованиями произошло событие', () => {
    const { g, act, ranks } = setup();
    g.sect.contribution = ranks[1].contribution - 15;
    g.pills = 1;
    g.daoEssence = 50;
    const give = g.donatePills;
    g.donatePills = n => { const result = give.call(g, n); g.daoEssence = 25; return result; };
    act({ essence: 25 }, { fastRank: true });
    assert.equal(g.daoEssence, 25);
    assert.equal(g.getSectRankIndex(), 0);
});

test('Глава сдаёт лишние пилюли партиями за камни и эссенцию, не тратит вклад на лишние броски', () => {
    const { g, act } = setup(4);
    g.pills = 39;
    const reserve = { pills: 20 };
    act(reserve, { saveStones: true });
    assert.equal(g.pills, 39);
    g.pills++;
    act(reserve, { saveStones: true });
    assert.deepEqual([g.pills, g.stones, g.daoEssence], [20, 100, 20]);
});

test('Окупаемость зависит от оставшихся лет ученика, срока жизни героя и доступных камней', () => {
    const { g, act } = setup(2);
    g.stones = 500;
    g.getDiscipleCandidates();
    const offers = g.disciplesState.offersBySect.moon_lake.candidates;
    Object.assign(offers[0], { birthYear: g.years - 20, maxAge: 160, quality: 'common' });
    Object.assign(offers[1], { birthYear: g.years - 20, maxAge: 300, quality: 'rare' });
    const cost = g.getDiscipleHireCost(offers[0]);
    const count = () => g.disciplesState.roster.length;
    act({ stones: 500 - cost + 1 });
    act({}, { saveStones: true });
    act({}, { allowSpending: false });
    act({}, { temporary: true });
    assert.equal(count(), 0);
    const age = g.characterAge;
    g.characterAge = () => g.maxAge() - 3;
    act();
    assert.equal(count(), 0);
    g.characterAge = age;
    act();
    assert.equal(count(), 1);
    assert.equal(g.disciplesState.roster[0].quality, 'common');
    assert.equal(g.stones, 500 - cost);
});

test('Обычное поручение поручается ученику без ручного клика, ускоренное выполняется сразу', () => {
    const { g, act } = setup(3);
    g.stones = 100;
    assert.ok(g.hireDisciple(g.getDiscipleCandidates()[0].id));
    g.years++;
    g.sectMissions = [{ reward: { contribution: 5 } }];
    act({}, { allowSpending: false });
    assert.equal(g.flags.sectMissionsCompleted || 0, 0);
    assert.equal(g.tickDisciples().missionsCompleted, 1);
    g.years++;
    g.sectMissions = [{ reward: { contribution: 5 } }];
    act({}, { allowSpending: false, fastRank: true });
    assert.equal(g.flags.sectMissionsCompleted, 2);
});

test('Нет действий при завершении жизни или во время выбора демона', () => {
    const { g, act } = setup(2);
    g.pills = g.stones = 2000;
    g.sectMissions = [{ reward: { contribution: 5 } }];
    for (const [object, key, value] of [[g, 'gameOver', true], [g, 'pendingRebirth', {}], [g.flags, 'abyssDemonChoice', 'pending']]) {
        const old = object[key];
        object[key] = value;
        act({}, { fastRank: true });
        object[key] = old;
    }
    assert.equal(g.flags.sectMissionsCompleted || 0, 0);
    assert.deepEqual([g.stones, g.pills, g.disciplesState.roster.length], [2000, 2000, 0]);
});

test('Ход стратегии учитывает наём и сдачу по одному клику без двойного подсчёта вложенного действия', () => {
    const { ctx, g } = setup(3);
    g.years += (5 - g.characterAge() % 5) % 5;
    g.daoLevel = g.getRequiredDaoLevel();
    g.getDiscipleCandidates();
    const first = g.disciplesState.offersBySect.moon_lake.candidates[0];
    Object.assign(first, { birthYear: g.years - 20, maxAge: 190, quality: 'common' });
    const keep = { stones: 100, dust: 0, pills: 5, essence: 0 };
    g.pills = keep.pills + 3;
    g.sectMissions = [pillOrder(3)];
    const quote = g.getSectDonationPreview('pills', 3);
    g.stones = keep.stones + g.getDiscipleHireCost(first) - quote.stones - quote.mission.stones;
    g.tickTimer = 1;
    g._paused = false;
    let seconds = 0;
    const meter = measureInput(g, 1, () => { seconds++; });
    const bot = createStrategy(ctx, {
        sect: 'moon_lake', farm: false,
        policy: normalizePolicy({ bodies: [], ascendTechniques: false }, catalog(ctx)),
        history: { record() {} },
        plan: {
            join() {}, adjustTechniques() {}, busy: () => true, formations: () => [],
            saveStones: () => false, keepPills: () => true, reserve: () => keep
        }
    });
    meter.play(bot.act);
    const { byAction } = meter.stats;
    assert.equal(byAction.donatePillsForMission, 1);
    assert.equal(byAction.hireDisciple, 1);
    assert.equal(byAction.completeSectMission, undefined);
    assert.equal(byAction.donatePills, undefined);
    assert.equal(seconds, meter.stats.clicks - meter.stats.paused);
    assert.deepEqual([g.stones, g.pills], [keep.stones, keep.pills]);
});
