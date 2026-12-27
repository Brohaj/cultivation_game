// В сохранение попадают только ключи и даты. Тексты и рисунки берутся из каталога.
const LORE_BOOKS = {
    forest: FOREST_LORE, cave: CAVE_LORE, ruins: RUINS_LORE, abyss: ABYSS_LORE, palace: PALACE_LORE
};
const LORE_REGIONS = new Map(Object.entries(LORE_BOOKS).map(([id, book]) => [book.locationId, id]));

// Подпись относится к месту самой находки, даже если герой уже ушёл глубже.
function lorePlaceName(book, depth) {
    if (!depth) return book === CAVE_LORE ? "Верхние ярусы" : book.title;
    const places = depth === 2 ? LOCATION_ASCENDED_2 : LOCATION_ASCENDED;
    return places[book.locationId]?.name || book.title;
}

function emptyLore() {
    return Object.fromEntries(Object.keys(LORE_BOOKS).map(id => [id, {
        visits: 0, free: 0, found: {}, additions: {}, seen: {}
    }]));
}

// Личное семя и дощечка могут попасть в книгу раньше историй путника и лодочника.
function loreCardOpen(book, state, id) {
    return !!state.found[id] || Object.keys(state.additions).some(key => book.additions[key]?.target === id);
}

// И при импорте, и при открытии из ленты разрешены только известные записи.
function loreLogKey(type) {
    const match = typeof type === "string" && /^lore-([a-z]+)-([a-z_]+)$/.exec(type);
    if (!match || !Object.hasOwn(LORE_BOOKS, match[1])) return null;
    const [, region, key] = match;
    const book = LORE_BOOKS[region];
    return Object.hasOwn(book.findings, key) || Object.hasOwn(book.additions, key) ? {region, key} : null;
}
