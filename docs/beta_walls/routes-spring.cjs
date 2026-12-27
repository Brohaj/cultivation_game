// Вечная Весна с чистого старта. Все отметки и награды ставит сама игра.
const {createStrategy} = require('../../tools/playtest-strategy');

const places = ['spirit_forest', 'beast_cave', 'forgotten_ruins', 'demon_abyss'];
const marks = ['seed', 'lake', 'gift', 'herd', 'memory', 'open', 'breath'];
const choices = [[0, 1], [1, 0], [1, 0], [1, 0], [0, 1], [0, 0], [1, 0]];
const ids = marks.map((_, i) => (i % 2 ? 'ascend2_' : 'ascend_') + places[i >> 1]);

module.exports = function createSpring(ctx, options, meta) {
    const g = ctx.run('game');
    const costs = ids.map(id => ctx.run('ADVENTURES').find(a => a.id === id).ascendCost);
    const seen = () => g.prestige.spring?.marks || {};
    let born = g.years, elapsed = 0;
    const life = () => g.prestige.totalRebirths + 1;
    meta.springLevel = 0;
    meta.springStages = [];
    function observe() {
        if (g.flags.betrayedSect || g.prestige.lastBody !== 'peasant')
            throw Error('Нарушена верность Нефриту или выбран другой тип тела');
        const level = g.getSpringLevel();
        if (level > meta.springLevel) {
            const year = elapsed + g.years - born;
            while (meta.springLevel < level)
                meta.springStages.push({level:++meta.springLevel, year, life:life()});
            if (level === 4) {
                meta.springLife = life();
                meta.springYear = year;
            }
        }
    }

    // Углубления и число побед в локации сбрасываются. Если уже пройдена
    // первая часть пары, всё равно идём через первую глубину к недостающей.
    function goals() {
        const done = seen();
        const trails = [];
        for (let j = 0; j < places.length; j++) {
            const location = places[j];
            const target = j < 3 && !done[marks[2*j + 1]] ? 2 : !done[marks[2*j]] ? 1 : 0;
            const depth = g.ascendedLocations[location] || 0;
            if (target <= depth) continue;
            const i = j*2 + depth;
            if (g.completedAdventures.includes(ids[i])) continue;
            trails.push({location, i, ready:g.adventureRumors.some(r => r.id === ids[i]),
                need:g.getLocationAscensionRequirement(location, target) > (g.expeditionCompletions[location] || 0)});
        }
        return trails;
    }
    const home = () => seen().seed && seen().seed.life < life() && !seen().home;
    const cost = i => ({...costs[i], dust:costs[i].dust + (i === 2 && !seen().gift ? 30 : 0)});
    const wanted = () => meta.springLevel < 4 && (home() || goals().length > 0);
    const J = 'jade_purity';
    const plan = {
        join() {
            if (g.canJoinSect(J)) g.joinSect(J);
        },
        formations: () => options.policy.formations || ['qiPillar','breakthroughAltar'],
        busy: wanted,
        saveStones: () => false,
        reserve() {
            const stock = {dust:0, essence:0, stones:0, pills:0};
            if (meta.springLevel >= 4) return stock;
            const trails = goals();
            const next = trails.find(x => x.ready) || trails[0];
            if (next) {
                Object.assign(stock, cost(next.i));
                if (!next.ready) stock.stones = 30;
            }
            return stock;
        },
        trip() {
            if (!wanted()) return;
            const preferred = goals().filter(x => x.need).map(x => x.location);
            if (home()) preferred.unshift(places[0]);
            if (preferred.length || g.daoLevel < g.getRequiredDaoLevel())
                return {preferred, farm:true};
        },
        adjustTechniques(chosen) {
            if (options.policy.sectDefense && g.flags.demonFailsafeUsed && g.getSpringLevel() < 4 &&
                g.maxAge() - g.characterAge() > 10 && chosen.length &&
                g.hasTechnique('jade_barrier') && !chosen.includes('jade_barrier'))
                chosen[chosen.length - 1] = 'jade_barrier';
        },
        prepare() {
            if (g.realmIndex === 9 && g.subLevel === 4 && g.getSpringLevel() < 4) return true;
            if (!options.policy.sectDefense || g.getSpringLevel() === 4 || !g.flags.demonFailsafeUsed ||
                g.realmIndex < 6 || g.getEffectiveDemonChance() <= .05) return false;
            const seal = g.getJadeSeal();
            if (!seal.equipped || seal.used || g.maxAge()-g.characterAge() <= (seal.cost-seal.points)*5+5)
                return false;
            if (!seal.canSeal) return true;
            g.bindJadeSeal();
            return false;
        }
    };
    const bot = createStrategy(ctx, {...options, plan});
    const act = bot.act, rebirth = bot.rebirth;
    function chooseTrial() {
        if (g.expedition) return;
        if (!g.activeAdventures.length) {
            for (const {i,ready} of goals()) {
                if (!ready) continue;
                const c = cost(i);
                if (g.stones >= c.stones && g.artifactDust >= c.dust && g.daoEssence >= c.essence &&
                    g.acceptAdventure(ids[i])) break;
            }
        }
        const adventure = g.activeAdventures[0];
        if (!adventure) return;
        const i = ids.indexOf(adventure.id);
        if (i < 0) return;
        while (g.activeAdventures[0] === adventure && adventure.awaitingChoice) {
            const pick = i === 2 && seen().gift ? 0 : choices[i][adventure.currentStep];
            if (!g.chooseAdventureOption(0, pick)) break;
        }
    }
    bot.act = () => {
        observe();
        if (meta.springLevel < 4) {
            if (g.canPlantSpringSeed()) g.plantSpringSeed();
            if (wanted()) chooseTrial();
            if (g.canPlantSpringSeed()) g.plantSpringSeed();
            observe();
        }
        // Небесный Барьер учитывает лишь заработанную в предыдущих жизнях
        // карму. С 6.1 закрываем подготовительную жизнь, сохраняя поступки.
        if (g.realmIndex >= 6 && g.characterAge() >= 150 && !g.activeAdventures.length &&
            (!g.meetsRealmRequirement(10) || seen().seed?.life === life() ||
             (g.realmIndex === 9 && g.subLevel === 4 && meta.springLevel < 4 && !wanted()))) {
            bot.gear.equip('legacy');
            return 'retire';
        }
        return act();
    };
    bot.rebirth = () => {
        observe();
        elapsed += g.years - born;
        const next = rebirth();
        born = g.years;
        return next;
    };
    return bot;
};
