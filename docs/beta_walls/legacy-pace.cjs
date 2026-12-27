// Архивный контроль standard / x1 для сравнений до внедрения профиля «23 часа».
// В обычных сериях данные и расчёты игры не меняются.
module.exports = function useLegacyPace(ctx) {
    const {g, realms} = ctx.run('({g:game, realms:REALMS})');
    const previous = [[45000,600], [135000,1000], [400000,1800], [1100000,3000],
        [3400000,5000], [9000000,10000]];
    previous.forEach(([baseQi, maxAge], i) => Object.assign(realms[i+4], {baseQi, maxAge}));
    g.daoNeeded = function(level = this.daoLevel) {
        const base = 80 + level * 20;
        return level <= 8 ? base : Math.round(base * (1 + (level - 8) * .25) / 50) * 50;
    };
};
