// Летопись мира. За успешное возвращение выдаётся не больше одной записи.
// Не бросаем кости повторно: Летопись не должна менять добычу или слухи.
function nextForestEntry(g, state, depth) {
    const { visits, found, additions } = state;
    if (!found.leaf) return "leaf";
    if (visits >= 3 && !found.hat) return "hat";
    const elapsed = found.hat ? g.years - found.hat.year : 0;
    if (found.hat?.life === g.prestige.totalRebirths + 1) {
        if (elapsed >= 15 && elapsed < 50 && !additions.hat_work) return "hat_work";
        if (elapsed >= 50 && elapsed < 72 && !additions.hat_fit) return "hat_fit";
    }

    // Увидеть чужое семя можно и после медитации у Древа.
    if (depth >= 1 && !loreCardOpen(FOREST_LORE, state, "seed") && !g.flags.ancient_tree_seed) return "seed";
    if (visits >= 7 && !found.thread) return "thread";
    if (visits >= 12 && !found.branch && !found.jade) return g.sect?.id === "moon_lake" ? "jade" : "branch";
    if (visits >= 16 && (!found.branch || !found.jade)) return found.branch ? "jade" : "branch";
    if (depth === 2 && found.thread && found.branch && found.jade && !found.tablet) return "tablet";
    if (elapsed >= 72 && !additions.hat_legacy) return "hat_legacy";
}

function nextCaveEntry(state, depth, mode) {
    const { visits, found, additions } = state;
    const { pursuit } = CAVE_LORE.additions;
    if (mode === pursuit.mode && depth >= pursuit.minDepth && found[pursuit.target] && !additions.pursuit) {
        return "pursuit";
    }
    // Место в очереди определяется всеми жизнями, доступ к предмету — глубиной
    // этого похода. При раннем углублении вещи верхних ярусов всё ещё можно найти.
    const arrowFirst = found.arrow || (mode === "hunt" && !found.bracer);
    const order = [
        ["tally", 1], ["whistle", 3], ["map", 7],
        [arrowFirst ? "arrow" : "bracer", 8], [arrowFirst ? "bracer" : "arrow", 10],
        ["lamp", 12], ["knife", 13]
    ];
    for (const [key, threshold] of order) {
        const item = CAVE_LORE.findings[key];
        if (visits < threshold || depth < item.minDepth || found[key]) continue;
        if (!item.after || item.after.every(id => found[id])) return key;
    }
}

// В остальных главах порядок задаёт каталог. Победы считаются за все жизни,
// глубина относится только к завершённому походу.
function nextCatalogEntry(book, state, depth) {
    for (const [key, item] of Object.entries(book.findings)) {
        if (state.found[key] || state.visits < item.visits || depth < item.minDepth) continue;
        if (!item.after || item.after.every(id => state.found[id])) return key;
    }
}

function nextLoreObservation(g, book, state, depth, mode) {
    let best;
    let priority = -1;
    for (const note of book.observations) {
        if (state.seen[note.id] || depth < (note.minDepth || 0)) continue;
        if (note.mode && mode !== note.mode) continue;
        if (note.has && !loreCardOpen(book, state, note.has)) continue;
        if (note.forestNote && !g.prestige.lore.forest.seen[note.forestNote]) continue;
        if (note.sect && g.sect?.id !== note.sect) continue;
        if (note.technique && !g.hasTechnique(note.technique)) continue;
        if (note.formation && !(g.isFormationSelected(note.formation) && g.formations[note.formation] > 0)) continue;
        if (note.era && g.getCurrentEra().id !== note.era) continue;

        const rank = note.sect ? 8 : note.mode ? 7 : note.forestNote ? 6 : note.technique ? 5
            : note.formation ? 4 : note.era ? 3 : note.minDepth || 0;
        if (rank > priority) {
            priority = rank;
            best = note;
        }
    }
    return best;
}

Object.assign(game, {
    isLoreUnread(type) {
        return this.prestige.loreUnread.includes(type);
    },

    // У одной находки бывает несколько дополнений. Отмечаем только открытую запись.
    markLoreRead(type) {
        const unread = this.prestige.loreUnread;
        const index = unread.indexOf(type);
        if (index < 0) return false;
        unread.splice(index, 1);
        return true;
    },

    // Для Семени и ивы сохраняем одну строку с данными о награде или кольцах.
    recordLoreEntry(section, key, message) {
        const book = LORE_BOOKS[section];
        const state = this.prestige.lore[section];
        const entries = book.additions[key] ? state.additions : state.found;
        if (entries[key]) return false;
        const stamp = { year: this.years, life: this.prestige.totalRebirths + 1 };
        if (section === "forest" && key === "entrusted") stamp.knewLan = state.found.hat?.life === stamp.life;
        entries[key] = stamp;
        const type = `lore-${section}-${key}`;
        this.prestige.loreUnread.push(type);
        addLog(message || (book.additions[key] || book.findings[key]).log, type);
        return true;
    },

    recordExpeditionLore(locationId, depth, mode) {
        const section = LORE_REGIONS.get(locationId);
        if (!section || (section === "forest" && mode !== "regular")) return;
        const book = LORE_BOOKS[section];
        const state = this.prestige.lore[section];
        state.visits++;
        if (section === "forest" && this.findSpringWillow()) return;
        const key = section === "forest" ? nextForestEntry(this, state, depth)
            : section === "cave" ? nextCaveEntry(state, depth, mode)
            : nextCatalogEntry(book, state, depth);
        if (key) return this.recordLoreEntry(section, key);

        const note = nextLoreObservation(this, book, state, depth, mode);
        if (!note) return;
        state.free++;
        if (state.free % 3 !== 0) return;
        state.seen[note.id] = { year: this.years, life: this.prestige.totalRebirths + 1 };
        addLog(note.text, "lore-observation");
    },

    // Личные улики проверяем при завершении испытания, пока доступны его флаги.
    // Поздняя находка предмета не доказывает, что тогда он уже был с героем.
    recordAdventureLore(adventure) {
        if (!adventure.flags) return;
        for (const [section, book] of Object.entries(LORE_BOOKS)) {
            const state = this.prestige.lore[section];
            for (const [key, clue] of Object.entries(book.additions)) {
                if (clue.adventure === adventure.id && adventure.flags[clue.flag] && state.found[clue.target]) {
                    return this.recordLoreEntry(section, key);
                }
            }
        }
    }
});
