'use strict';
const assert = require('node:assert/strict');
const {createStrategy} = require('../../tools/playtest-strategy');

const genius = 'sect_genius', warrior = 'wandering_warrior';
const jade = 'jade_purity', hidden = 'hidden_hermit';
const schools = [jade, 'crimson_flame', 'moon_lake'];
const preparation = [warrior, 'merchant_son', 'peasant'];

// Контрольный Воин проходит ту же подготовку до первого открытия Гения.
// Потом каждое тело восстанавливает право на собственный следующий старт.
module.exports = function createMirrorGenius(ctx, options, meta, body = genius, study = null) {
    assert.ok(body === genius || body === warrior);
    const g = ctx.run('game'), p = options.policy;
    const target = study?.sect || hidden;
    const life = () => g.prestige.totalRebirths + 1;
    let active, attacking = false, elapsed = 0, born = g.years;
    meta.geniusAttempts = meta.geniusRecoveries = 0;
    meta.hiddenStarts = [];

    // Снимок делается при самом вступлении. За один ход после него бот
    // может сразу пробиться на следующую ступень или прожить ещё год.
    const join = g.joinSect;
    g.joinSect = function(id) {
        const ok = join.call(this, id);
        if (ok && attacking) {
            if (body === genius) assert.equal(id, target);
            if (id === target) {
                const year = elapsed + g.years - born;
                const direct = !g.flags.betrayedSect;
                if (body === genius) assert.ok(direct, 'Гений сменил школу');
                meta.firstHiddenYear ??= year;
                meta.firstHiddenLife ??= life();
                meta.hiddenStarts.push({life:life(), year, direct, stage:g.realmIndex + '.' + g.subLevel,
                    daoLimit:g.getHiddenDaoLimit(), dao:g.daoLevel, slots:g.getMaxTechSlots()});
            }
        }
        return ok;
    };

    function begin() {
        const sect = schools[life() - 1] || (attacking ? target : jade);
        if (study) p.formations=attacking && study.formations ? study.formations : null;
        p.bodies = attacking ? [body] : preparation.slice();
        active = createStrategy(ctx, {...options, sect, farm:attacking});
        // Выбор в одной из прошлых попыток не засчитывается в новой жизни.
        meta.mirror = '';
        if (!attacking) return;
        if (!meta.receivedLife) {
            meta.receivedLife = life();
            meta.prepLives = life() - 1;
            meta.prepYears = elapsed;
            meta.prepRecords = {...g.prestige.daoLevels};
            meta.prepDaoLimit = g.getHiddenDaoLimit(hidden);
        }
        meta.geniusAttempts++;
        if (body === genius) {
            assert.ok(!g.sect && g.canJoinSect(target), 'Гению недоступно прямое вступление');
        }
    }

    function act() {
        if (!attacking && g.realmIndex >= 3 && g.characterAge() >= 150 && g.maxAge() - g.characterAge() > 5) {
            const school = schools[life() - 1];
            // Первые три жизни повторяют маршрут Зеркала. Четвёртая до 5.1
            // сохраняет доступ к Воину на пятую. Для Гения нужен именно
            // текущий ранг 7.1 при рассеивании, пик до отката не подходит.
            // В отдельной серии тратим уже имеющиеся 40 кармы при первом
            // доступном рассеивании. Не закладываем доход от будущего закрытия.
            const available = study?.fastReturn && meta.receivedLife && g.realmIndex >= 5 &&
                !g.getBodyAscensionLevel(genius) && g.canAscendBody(genius) &&
                g.prestige.karma-g.getBodyAscendCost(genius)>=options.soul.karmaReserve() &&
                (!study.auto || (g.prestige.karmaUpgrades.autoDiscipleHire && g.prestige.karmaUpgrades.practiceSchedule));
            const ready = school ? (g.realmIndex >= 6 && g.sect?.id === school && g.daoLevel >= 12) || g.realmIndex >= 7
                : g.getQualifiedRebirths(true) < 5 ? g.isBodyUnlocked(warrior)
                : available || g.isBodyUnlocked(meta.receivedLife ? body : genius);
            if (ready) {
                active.gear.equip('legacy');
                return 'retire';
            }
        }
        return active.act();
    }

    function rebirth() {
        elapsed += g.years - born;
        // Первая звезда открывает выбор уже в этом меню. На 7.1 и выше
        // вознесение, как обычно, делает сам план перерождения.
        let paid=0;
        if(study && !study.legacy && meta.receivedLife && p.ascendBodies &&
            !g.isBodyUnlocked(genius) && !g.getBodyAscensionLevel(genius) && g.canAscendBody(genius)
            && g.prestige.karma-g.getBodyAscendCost(genius)>=options.soul.karmaReserve()) {
            const before=g.prestige.karma;
            assert.ok(g.ascendBody(genius));
            paid=before-g.prestige.karma;
            assert.ok(g.isBodyUnlocked(genius));
            p.ascendBodies=false;
        }
        const ready = meta.receivedLife || g.isBodyUnlocked(genius);
        attacking = !!ready && g.isBodyUnlocked(body);
        if (meta.receivedLife && !attacking) meta.geniusRecoveries++;
        p.bodies = attacking ? [body] : preparation.slice();
        if(study?.saveStars && !attacking && meta.receivedLife && g.getBodyAscensionLevel(genius)<3)
            p.ascendBodies=false;
        const result = active.rebirth();
        if(paid) {
            assert.equal(result.ascended,false);
            result.ascended=true;
            result.ascensionCost+=paid;
            result.karmaSpent+=paid;
            result.karmaBefore+=paid;
        }
        if (attacking) assert.equal(result.body, body);
        born = g.years;
        if (life() === 4) {
            meta.lessons = [...(g.prestige.mirrorLessons || [])];
            meta.records = {...g.prestige.daoLevels};
        }
        begin();
        return result;
    }

    begin();
    return {act, rebirth, equipTechniques:() => active.equipTechniques(), get gear() { return active.gear; }};
};
