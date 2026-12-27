'use strict';

// Журнал выбора и открытия страницы. Ожидание ступени, Дыхание и качество
// обслуживает игровая Книга, включая повторное получение уже знакомой техники.
module.exports = function observeBook(ctx, state) {
    const g = ctx.run('game');
    const { TECHNIQUES, TIER_ORDER } = ctx.run('({TECHNIQUES, TIER_ORDER})');
    const clear = () => Object.assign(state.life ??= {}, {
        bookId:'', bookSealed:0, bookOpened:0, bookQuality:0, bookEquipped:0
    });
    clear();
    const apply = g.applyBookPage;
    g.applyBookPage = function(page) {
        const row = clear();
        if (page) {
            row.bookId = page.id;
            const tech = TECHNIQUES.find(t => t.id === page.id);
            row.bookSealed = Number(this.realmIndex < (tech?.requirement?.realm || 0));
        }
        return apply.call(this,page);
    };
    const open = g.openBookPage;
    g.openBookPage = function(...args) {
        const row = state.life;
        const tech = row.bookId && TECHNIQUES.find(t => t.id === row.bookId);
        const before = tech?.tier;
        const ok = open.apply(this,args);
        if (ok && tech) {
            row.bookOpened = 1;
            row.bookQuality = Number(TIER_ORDER[tech.tier] > TIER_ORDER[before]);
            row.bookEquipped = Number(this.isTechEquipped(tech.id));
        }
        return ok;
    };
    const equip = g.equipTechnique;
    g.equipTechnique = function(id) {
        const ok = equip.call(this,id);
        const row = state.life;
        if (ok && row.bookId === id && row.bookOpened) row.bookEquipped = 1;
        return ok;
    };
};
