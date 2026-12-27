'use strict';

// node --test docs/beta_walls/karma-book-test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const {createContext} = require('../../tests/test-support');
const {planRebirth} = require('../../tools/playtest-rebirth');
const installBook = require('./karma-book.cjs');

const breath = 'basic_breathing', stone = 'stone_meditation', wood = 'wood_rejuvenation';

function fixture(level = 1, start = 0) {
    const ctx = createContext();
    ctx.run('renderSects = renderFormations = renderTechniques = function() {}; Math.random = () => 0.001;');
    const g = ctx.run('game'), state = {life: {}};
    Object.assign(g, {years: 320, realmIndex: 7, daoEssence: 2000});
    Object.assign(g.prestige.karmaUpgrades, {pastLifeBook: level, pathMemory: start});
    g.learnTechnique(breath);
    installBook(ctx, state);
    const tech = id => ctx.run('TECHNIQUES').find(t => t.id === id);
    function inherit(...ids) {
        state.life = {};
        const result = planRebirth(g, {bodies: ['peasant'], karma: [], inherit: ids, ascendBodies: false});
        return {...result, row: state.life};
    }
    function advance(realm) {
        g.realmIndex = realm - 1;
        g.subLevel = 4;
        g.qi = g.qiNeeded();
        return g.breakthrough().result;
    }
    function ascend(id) {
        g.techLevels[id] = tech(id).maxLevel;
        assert.equal(g.ascendTechnique(id), true);
    }
    return {ctx, g, tech, state, inherit, advance, ascend};
}

test('Обычная политика выбирает знакомый свиток, прежние запреты и страница Корня сохраняются', () => {
    const {ctx, g, inherit} = fixture();
    g.prestige.permanentMilestones.push('completed_adventure_ascend2_spirit_forest');
    g.learnTechnique('six_paths_breathing');
    g.learnTechnique('body_fortune_star');
    g.learnTechnique('ninth_flame');
    g.learnTechnique('iron_body');
    ctx.run('TECHNIQUES.push(SECT_TECHNIQUES.jade_barrier); game.learnTechnique("jade_barrier");');
    g.beginRebirth(false);
    for (const id of ['body_fortune_star','ninth_flame','jade_barrier','void_perception','unknown']) {
        assert.equal(g.chooseInheritedTechnique(id, 'peasant'), false, id);
    }
    assert.equal(g.chooseInheritedTechnique('iron_body', 'wanderer_disciple'), false);
    const {inheritOptions, startingTechnique, row} = inherit('void_perception', 'six_paths_breathing', wood, breath);
    assert.ok(inheritOptions.includes(wood));
    assert.equal(row.bookId, 'six_paths_breathing');
    assert.equal(row.bookSealed, 1);
    assert.equal(row.bookOpened, 0);
    assert.equal(startingTechnique, breath);
});

test('Дыхание временно, незаконченная практика снимается штатным методом, свиток открывается ровно на пороге', () => {
    const {g, inherit, advance} = fixture();
    g.learnTechnique(wood);
    const {row} = inherit(wood);
    assert.equal(advance(2), 'great');
    assert.equal(g.hasTechnique(wood), false);
    assert.ok(g.isTechEquipped(breath));
    g.techXP[breath] = 15;
    g._pendingInsightXP = {[breath]: 9};
    g.learnTechnique('iron_body');
    g.techXP.iron_body = 7;
    let removed = 0;
    const original = g.unequipTechnique;
    g.unequipTechnique = function(id) {
        const ok = original.call(this, id);
        if (ok && id === breath) {
            removed++;
            assert.equal(g.techXP[id], 0);
            assert.equal(g._pendingInsightXP[id], undefined);
        }
        return ok;
    };
    assert.equal(advance(3), 'great');
    assert.equal(removed, 1);
    assert.equal(g.hasTechnique(breath), false);
    assert.equal(g.techXP.iron_body, 7);
    assert.ok(g.isTechEquipped(wood));
    assert.deepEqual(row, {bookId: wood, bookOpened: 1, bookQuality: 0, bookEquipped: 1, bookSealed: 1});
    g.techXP[wood] = 4;
    assert.equal(advance(3), 'great');
    assert.equal(g.techXP[wood], 4);
    assert.equal(g.techniques.filter(t => t === wood).length, 1);
});

test('Свиток без места остаётся изученным. Счётчик запоминает последующую экипировку', () => {
    const {g, inherit, advance} = fixture();
    g.learnTechnique(wood);
    const {row} = inherit(wood);
    assert.ok(g.unequipTechnique(breath));
    g.learnTechnique(stone);
    g.learnTechnique('iron_body');
    g.techXP[stone] = 11;
    assert.equal(advance(3), 'great');
    assert.equal(row.bookOpened, 1);
    assert.equal(row.bookEquipped, 0);
    assert.equal(g.techXP[stone], 11);
    assert.equal(g.equippedTechniques.length, g.getMaxTechSlots());
    assert.equal(g.equipTechnique(wood), false);
    assert.equal(row.bookEquipped, 0);
    assert.ok(g.unequipTechnique(stone));
    assert.ok(g.equipTechnique(wood));
    assert.ok(g.unequipTechnique(wood));
    assert.equal(row.bookEquipped, 1);
});

test('Книга I сохраняет исходное качество и открывается сразу при достаточной стартовой ступени', () => {
    const {g, tech, ascend, inherit} = fixture(1, 1);
    g.learnTechnique(stone);
    ascend(stone);
    g.techLevels[stone] = 5;
    const {row, startingTechnique} = inherit(stone);
    assert.equal(startingTechnique, stone);
    assert.equal(tech(stone).tier, 'uncommon');
    assert.equal(g.techLevels[stone], 1);
    assert.equal(g.hasTechnique(breath), false);
    assert.deepEqual(row, {bookId: stone, bookOpened: 1, bookQuality: 0, bookEquipped: 1, bookSealed: 0});
});

test('Книга II даёт ровно одну ступень за реальное вознесение без мастерства и без цепочки бесплатных улучшений', () => {
    const {g, tech, ascend, inherit, advance} = fixture(2);
    g.learnTechnique(stone);
    ascend(stone);
    ascend(stone);
    assert.equal(tech(stone).tier, 'epic');
    const first = inherit(stone);
    assert.equal(first.row.bookQuality, 0);
    assert.equal(advance(1), 'great');
    assert.equal(tech(stone).tier, 'rare');
    assert.equal(tech(stone).name, tech(stone).ascendNames.rare);
    assert.equal(g.isMasteredTechnique(tech(stone)), false);
    assert.equal(first.row.bookQuality, 1);
    g.years += 200;
    g.realmIndex = 3;
    const second = inherit(stone);
    assert.equal(advance(1), 'great');
    assert.equal(tech(stone).tier, 'uncommon');
    assert.equal(second.row.bookQuality, 0);
    assert.equal(first.row.bookQuality, 1);
});

test('Дубль не сбрасывает обучение, не копирует технику и не повышает её второй раз', () => {
    const {g, tech, ascend, inherit, advance} = fixture(2);
    g.learnTechnique(wood);
    ascend(wood);
    const {row} = inherit(wood);
    g.learnTechnique(wood);
    g.techLevels[wood] = 3;
    g.techXP[wood] = 17;
    g._restoreAscendedTiers({[wood]: 'legendary'});
    assert.equal(advance(3), 'great');
    assert.equal(g.techniques.filter(t => t === wood).length, 1);
    assert.equal(g.techLevels[wood], 3);
    assert.equal(g.techXP[wood], 17);
    assert.equal(tech(wood).tier, 'legendary');
    assert.equal(row.bookQuality, 0);
    assert.equal(row.bookOpened, 1);
});

test('Неоткрытый свиток не переносится в третью жизнь и не засчитывает новое владение', () => {
    const {g, inherit, advance} = fixture();
    g.learnTechnique('six_paths_breathing');
    const {row} = inherit('six_paths_breathing');
    g.realmIndex = 4;
    g.years += 200;
    const next = inherit('six_paths_breathing', breath);
    assert.equal(row.bookOpened, 0);
    assert.equal(next.row.bookId, breath);
    assert.ok(!next.inheritOptions.includes('six_paths_breathing'));
    assert.equal(advance(1), 'great');
    assert.equal(g.hasTechnique('six_paths_breathing'), false);
});

test('Без покупки выбор наследования закрыт и базовое Дыхание не записывается в статистику Книги', () => {
    const {g, inherit} = fixture(0, 1);
    g.learnTechnique(stone);
    const {startingTechnique, row} = inherit(stone);
    assert.equal(startingTechnique, breath);
    assert.equal(row.bookId, '');
    assert.equal(row.bookOpened, 0);
    assert.equal(g.hasTechnique(stone), false);
});

test('Улучшенная Книга учитывает осознанный выбор Дыхания, но не чужое вознесение', () => {
    const {g, tech, ascend, inherit} = fixture(2, 1);
    ascend(breath);
    const first = inherit(breath);
    assert.equal(first.row.bookId, breath);
    assert.equal(first.row.bookQuality, 1);
    assert.equal(tech(breath).tier, 'uncommon');
    assert.equal(g.isMasteredTechnique(tech(breath)), false);
    g.realmIndex = 5;
    g.years += 200;
    g.daoEssence = 500;
    g.learnTechnique(stone);
    ascend(breath);
    const next = inherit(stone);
    assert.equal(next.row.bookQuality, 0);
    assert.equal(tech(stone).tier, 'uncommon');
    assert.equal(g.hasTechnique(breath), false);
});

test('Свиток Шести Путей не срабатывает на заблокированной попытке, срабатывает при успешном прорыве на 8.1', () => {
    const {g, inherit, advance} = fixture();
    const id = 'six_paths_breathing';
    g.learnTechnique(id);
    const {row} = inherit(id);
    assert.equal(advance(8), 'blocked');
    assert.equal(row.bookOpened, 0);
    assert.ok(g.isTechEquipped(breath));
    g.sect = {id:'jade_purity', rank:0, contribution:0};
    g.daoLevel = g.getRequiredDaoLevel();
    assert.equal(g.breakthrough().result, 'great');
    assert.equal(row.bookOpened, 1);
    assert.ok(g.isTechEquipped(id));
    assert.equal(g.hasTechnique(breath), false);
});
