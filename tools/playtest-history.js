// Записываем и автоматическое надевание при изучении, и последующее решение бота.
// Все снимки содержат только копии. В игровой экспорт журнал не попадает.
function trackTechniques(g, policy) {
    let history, known, equipped, limit, levels;
    function record(reason, force = false) {
        const slots = g.getMaxTechSlots();
        const learned = [...g.techniques].filter(id => !known.includes(id));
        const lost = known.filter(id => !g.hasTechnique(id));
        const added = [...g.equippedTechniques].filter(id => !equipped.includes(id));
        const removed = equipped.filter(id => !g.isTechEquipped(id));
        const trained = known.some(id => g.hasTechnique(id) && g.techLevels[id] !== levels[id]);
        if (!force && !learned.length && !lost.length && !added.length && !removed.length && slots === limit && !trained) return;
        const before = equipped;
        known = [...g.techniques];
        equipped = [...g.equippedTechniques];
        limit = slots;
        levels = Object.fromEntries(known.map(id => [id, g.techLevels[id]]));
        history.push({
            year: g.years, age: g.characterAge(), stage: g.realmIndex + '.' + g.subLevel, reason,
            learned: reason === 'import' ? [] : learned, lost, before, added, removed, equipped, slots,
            alternatives: known.filter(id => !g.isTechEquipped(id)),
            levels
        });
    }

    // В течение одного года может выпасть несколько техник из разных источников.
    const learn = g.learnTechnique;
    g.learnTechnique = function(id) {
        const learned = learn.call(this, id);
        if (learned) {
            record('learn');
            // Игровая автоэкипировка срабатывает внутри получения награды.
            // До следующего действия убираем новое, если оно вне эксперимента.
            const excluded = policy.mode === 'strict' && !policy.techniques.includes(id);
            const overLimit = policy.maxSlots !== null && g.equippedTechniques.length > policy.maxSlots;
            if ((excluded || overLimit) && g.unequipTechnique(id)) record(excluded ? 'strict' : 'maxSlots');
        }
        return learned;
    };
    const ascend = g.ascendTechnique;
    g.ascendTechnique = function(id, usePill = false) {
        const info = this.getTechAscendInfo(id, usePill);
        if (!ascend.call(this, id, usePill)) return false;
        record('ascendTechnique', true);
        history.at(-1).ascension = { id, from: info.from, to: info.to, essence: info.essence };
        if (usePill) history.at(-1).ascension.pill = true;
        return true;
    };
    const leave = g.leaveSect;
    g.leaveSect = function() {
        const left = leave.call(this);
        if (left) record('leaveSect');
        return left;
    };
    return {
        record,
        begin() {
            history = [];
            known = [];
            equipped = [];
            levels = {};
            limit = undefined;
            return history;
        }
    };
}

module.exports = { trackTechniques };
