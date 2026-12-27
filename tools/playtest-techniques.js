// Сопоставляем время практики без случайных наград. В походе медитировать нельзя.
function bottleneck(g, secondsPerYear) {
    const qiLeft = g.qiNeeded() - g.qi;
    const required = g.getRequiredDaoLevel();
    if (g.daoLevel >= required) return qiLeft > 0 ? 'qi' : 'chance';
    if (g.expedition || !qiLeft || !g.sect) return 'dao';
    let daoLeft = -g.daoProgress;
    for (let i = g.daoLevel; i < required; i++) daoLeft += g.daoNeeded(i);
    const qiYears = qiLeft / (secondsPerYear * g.getMeditationQiPerSec());
    return daoLeft / g.getDaoTrainingPerYear() >= qiYears ? 'dao' : 'qi';
}

function createTechniqueSelector(ctx, { mode, techniques, maxSlots },
    { dao = true, chance = true, trip = true, keep = false, pinSect = null } = {}) {
    const g = ctx.run('game');
    const secondsPerYear = ctx.run('GAME_SECONDS_PER_YEAR');
    // У проекции собственные слоты. Только читающие методы, без экипировки и запуска таймеров.
    const preview = Object.create(g);
    const metrics = {
        age: () => preview.maxAge(),
        qi: () => preview.getMeditationQiPerSec(),
        dao: () => preview.getDaoTrainingPerYear(),
        chance: () => preview.getBreakthroughChance(),
    };

    return function select() {
        const limit = Math.min(maxSlots ?? Infinity, g.getMaxTechSlots());
        const ids = new Set(techniques.filter(id => g.hasTechnique(id)));
        if (mode === 'priority') {
            for (const id of g.equippedTechniques) if (g.hasTechnique(id)) ids.add(id);
        }
        // В adaptive при равных бонусах важен порядок изучения, а не прошлого выбора.
        if (mode !== 'strict') for (const id of g.techniques) ids.add(id);
        if (mode !== 'adaptive') return { chosen: [...ids].slice(0, limit), reason: mode };

        // В эксперименте свободные места оцениваем с учётом уже занятых.
        // Незнакомый свиток места не требует, пока школа его не выдаст.
        const request = pinSect?.(g);
        const locked = Array.isArray(request) ? request : request ? g.getSectTechniques().map(t => t.id) : [];
        const pinned = [...new Set(locked)].filter(id => ids.has(id)).slice(0, limit);
        const chosen = preview.equippedTechniques = pinned.slice();
        // Сравниваем обе шкалы на одной базе без сменных техник. Иначе ускорение
        // одной шкалы само меняет приоритет при повторной оценке в том же году.
        const wall = bottleneck(preview, secondsPerYear);
        const skipDao = !dao || (!trip && g.expedition);
        const focus = (wall === 'dao' && skipDao) || (wall === 'chance' && !chance) ? 'qi' : wall;
        // Запас в 10 лет, как в предупреждении игры. Проверяем без техник, иначе
        // после продления жизни следующий пересчёт может снять нужную защиту.
        const deadline = g.characterAge() + 10;
        const urgent = preview.maxAge() <= deadline;
        const reason = urgent ? 'age' : focus;
        if (ids.size <= limit) return { chosen: [...ids], reason };
        for (const id of pinned) ids.delete(id);

        // Добавляем по одному слоту, пересчитывая ослабление однотипных бонусов
        // и резонанс стихий. При равном эффекте побеждает первый в списке.
        for (const key of urgent ? ['age', focus] : [focus]) {
            const score = metrics[key];
            let best = score();
            while (chosen.length < limit && (key !== 'age' || best <= deadline)) {
                let pick;
                for (const id of ids) {
                    chosen.push(id);
                    const value = score();
                    chosen.pop();
                    if (value > best) { best = value; pick = id; }
                }
                if (!pick) break;
                chosen.push(pick);
                ids.delete(pick);
            }
        }
        // При одинаковой пользе сохраняем уже начатую практику в остальных местах.
        const held = keep ? g.equippedTechniques.filter(id => ids.has(id)) : [];
        const result = { chosen: [...new Set([...chosen, ...held, ...ids])].slice(0, limit), reason };
        if (pinned.length) result.pinned = pinned;
        return result;
    };
}

// До перехода не вкладываем три основных места в свитки временной школы.
// После отката сначала проверяем четвёртое и пятое места, затем запас лет.
// Сами клики, потеря опыта и таймер перестановки остаются у общей стратегии.
function prepareHiddenSet(g, catalog, chosen) {
    if (!chosen.length || g.realmIndex < 3 || g.maxAge() - g.characterAge() <= 10) return;
    const recovering = !!g.getHiddenRecovery();
    if (!recovering && g.realmIndex >= 8) return;
    const inside = g.sect?.id === 'hidden_hermit';
    const available = catalog.filter(t => (inside || t.source !== 'sect') && g.hasTechnique(t.id));
    const mastered = available.filter(t => g.isMasteredTechnique(t));
    const want = Math.min(chosen.length, recovering || (inside && g.realmIndex >= 7 && g.canBreakthrough()) ? 5 : 3);
    // Предпочитаем полезные для текущей стены освоенные техники.
    const ids = new Set(mastered.map(t => t.id));
    const order = [...new Set([...chosen, ...g.equippedTechniques, ...ids])];
    const pinned = order.filter(id => ids.has(id)).slice(0, want);
    const goal = Math.min(3, want);
    if (pinned.length < goal && available.length > pinned.length) {
        const training = available.filter(t => !ids.has(t.id)).map(t => {
            let xp = -(g.techXP[t.id] || 0);
            for (let i = g.techLevels[t.id] || 1; i < t.maxLevel; i++) xp += g.techXpNeeded(t.id, i);
            return { id:t.id, ticks:xp / g.techXpPerTick(t.id) };
        });
        training.sort((a,b) => a.ticks - b.ticks);
        pinned.push(...training.slice(0, goal - pinned.length).map(t => t.id));
    }
    if (recovering) {
        const lifetime = available.filter(t => g.getTechniqueEffects(t).lifespan)
            .sort((a,b) => g.getTechniqueEffectBonus(b, 'lifespan') - g.getTechniqueEffectBonus(a, 'lifespan'));
        const extra = lifetime.find(t => !pinned.includes(t.id));
        if (extra && pinned.length < chosen.length) pinned.push(extra.id);
    }
    const next = [...new Set([...pinned, ...chosen])].slice(0, chosen.length);
    chosen.splice(0, chosen.length, ...next);
}

module.exports = { createTechniqueSelector, prepareHiddenSet };
