// Летопись мира и переходы из хроник.
function loreElement(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
}

function loreIcon(book, item) {
    const img = loreElement("img");
    img.src = book.art + item.icon;
    img.alt = "";
    return img;
}

// Тип записи и её исходный текст переживают смену часов и загрузку.
function decorateLoreLog(entry, type) {
    const match = loreLogKey(type);
    if (!match || !loreReader) return;
    const { region, key } = match;
    const book = LORE_BOOKS[region], state = game.prestige.lore?.[region];
    if (!state || !(Object.hasOwn(state.found, key) || Object.hasOwn(state.additions, key))) return;
    const id = book.additions[key]?.target || key;
    const item = book.findings[id];
    const button = loreElement("button", "", "lore-log-button");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    if (item.icon) button.append(loreIcon(book, item));
    const heading = loreElement("strong", item.title);
    const stamp = loreElement("span", "[" + _getLogTimeLabel(entry.dataset) + "] ", "lore-time");
    const caption = loreElement("span");
    caption.append(stamp, heading);
    button.append(caption, loreElement("span", entry.dataset.text, "lore-excerpt"));
    button.onclick = () => loreReader.open(region, id, key);
    entry.replaceChildren(button);
    document.getElementById("btn-findings").hidden = false;
}

const loreReader = (() => {
    const el = id => document.getElementById(id);
    const dialog = el("lore-book");
    if (!dialog) return; // Логические тесты и симулятор без разметки.
    const cards = el("lore-cards"), article = el("lore-article"), notes = el("lore-notes");
    const history = el("lore-personal"), launch = el("btn-findings");
    const regions = dialog.querySelectorAll("[data-region]");
    const modes = dialog.querySelectorAll("[data-mode]");
    const press = (button, on) => button.setAttribute("aria-pressed", String(on));
    const date = mark => "Год " + mark.year + " · Жизнь " + mark.life;
    const byDate = (a, b) => a.mark.year - b.mark.year || a.mark.life - b.mark.life;
    const selected = {};
    let region, mode, owner, signature, opener, lastEvent, lastBadge;

    function unread(section, id) {
        return game.prestige.loreUnread.map(loreLogKey).filter(row => {
            if (!row || (section && row.region !== section)) return false;
            return !id || (LORE_BOOKS[row.region].additions[row.key]?.target || row.key) === id;
        });
    }

    function badge(button, count) {
        if (count) {
            button.dataset.unread = count;
            button.title = "Новых записей — " + count;
        } else {
            delete button.dataset.unread;
            button.removeAttribute("title");
        }
    }

    function updateBadges() {
        const n = game.prestige.loreUnread.length;
        if (lastBadge !== n) badge(launch, lastBadge = n);
        if (!dialog.open) return;
        for (const b of regions) badge(b, unread(b.dataset.region).length);
        for (const b of cards.children) if (b.dataset.id) badge(b, unread(region, b.dataset.id).length);
    }

    // В книге остаются следы поступков. Свойства тела видны при его выборе.
    function appendWillowNotes(level) {
        const spring = game.prestige.spring;
        const current = SPRING_STAGES[level - 1];
        const retry = springRetryHints(level);
        const betrayed = game.flags.betrayedSect && level < 4;
        const status = betrayed ? " · Новые ступени закрыты до перерождения" : retry ? " · Повторите испытание" : "";
        const details = loreElement("aside", "", "willow-notes");
        details.append(loreElement("strong", `Вечная Весна ${current.name} · Записи об иве${status}`));
        if (retry) details.insertAdjacentHTML("beforeend", retry);
        else if (current.hint) {
            details.append(loreElement("p", current.hint));
            const found = SPRING_STAGES[level].marks.find(key => spring.marks[key]);
            if (found) details.append(loreElement("p", {
                lake: "Вы уже поделились ци с озером.",
                gift: "Ладонь помнит тепло искры Праотца.",
                herd: "Вы уже провели десять лет у водопоя.",
                memory: "В кристалле памяти журчит ручей.",
                open: "Вы уже открыли дверь узнице.",
                breath: "Вы уже сидели в медитации у Сердца Бездны."
            }[found]));
        }
        if (spring.interval) {
            const { end, birth } = spring.interval;
            details.append(loreElement("p", `Из книги смотрителей. «Год ${end}. Показался росток. Год ${birth}. Ива перестала расти». Число колец — ${birth - end}.`));
        }
        history.append(details);
    }

    function renderHistory() {
        history.replaceChildren();
        let life;
        const kind = { letter: "Письмо", parting: "Прощание", memorial: "Память", student: "Ученики",
            demon: "Внутренний демон", adventure: "Приключение",
            death: "Конец жизни", ascension: "Бессмертие", trace: "Прошлая жизнь", sect: "Секта" };
        const spring = game.getSpringLevel(true);
        if (spring) {
            kind.spring = "Вечная Весна";
            appendWillowNotes(spring);
        }
        for (const row of game.prestige.personalHistory.slice().reverse()) {
            if (life !== row.life) {
                life = row.life;
                history.append(loreElement("h4", "Жизнь " + life));
            }
            const block = loreElement("section");
            const label = Object.hasOwn(kind, row.kind) ? " · " + kind[row.kind] : "";
            block.append(loreElement("small", "Год " + row.year + label), loreElement("p", row.text));
            history.append(block);
        }
    }

    function appendReturn(block, state, mark) {
        const home = FOREST_LORE.additions.home;
        const interval = game.prestige.spring?.interval;
        if (!interval) return;
        const { end, birth } = interval;
        block.append(loreElement("p", home.dates.replace("{end}", end).replace("{birth}", birth)
            .replace("{rings}", birth - end), "lore-dates"));
        const planted = state.additions.entrusted;
        if (planted && mark.life > planted.life + 1) block.append(loreElement("p", home.late));
        block.append(loreElement("p", home.register), loreElement("p", planted?.knewLan ? home.letter : home.village));
    }

    function appendPlanting(state) {
        const controls = FOREST_LORE.controls;
        if (game.canPlantSpringSeed()) {
            const button = loreElement("button", controls.plant);
            button.id = "lore-plant";
            button.type = "button";
            button.onclick = () => {
                if (!game.plantSpringSeed()) return;
                render("entrusted", true);
                article.focus({ preventScroll: true });
            };
            article.append(loreElement("p", controls.hint, "lore-hint"), button);
        } else if (state.additions.entrusted) {
            const hint = state.additions.home ? "" : " " + controls.returnHint;
            article.append(loreElement("p", controls.planted + hint, "lore-hint"));
        }
    }

    function read(id, anchor, consume = true) {
        const book = LORE_BOOKS[region], state = owner[region];
        const item = book.findings[id];
        if (consume) anchor ||= unread(region, id).at(-1)?.key;
        selected[region] = id;
        for (const button of cards.children) press(button, id === button.dataset.id);
        const depth = item.minDepth || 0;
        const scene = new URL("assets/art/expeditions/" + book.locationId + "-" + depth + ".webp", document.baseURI);
        el("lore-banner").style.setProperty("--view", 'url("' + scene.href + '")');
        const feature = loreElement("div", "", "lore-feature");
        const title = loreElement("div");
        const place = lorePlaceName(book, depth);
        title.append(loreElement("div", place, "lore-kicker"), loreElement("h4", item.title));
        if (item.icon) feature.append(loreIcon(book, item));
        feature.append(title);
        article.replaceChildren(feature);

        const entries = [];
        if (state.found[id]) entries.push({ key: id, row: item, mark: state.found[id] });
        for (const [key, row] of Object.entries(book.additions)) {
            if (row.target === id && state.additions[key]) entries.push({ key, row, mark: state.additions[key] });
        }
        let target;
        for (const { key, row, mark } of entries.sort(byDate)) {
            const block = loreElement("section", "", "lore-record");
            block.dataset.entry = key;
            block.append(loreElement("small", date(mark)), loreElement("p", row.log, "lore-quote"), loreElement("p", row.entry));
            if (region === "forest" && key === "home") appendReturn(block, state, mark);
            if (key === anchor) {
                block.classList.add("is-target");
                if (key !== entries[0].key) target = block;
            }
            article.append(block);
        }
        if (region === "forest" && id === "seed") appendPlanting(state);
        article.scrollTop = target ? target.offsetTop - 14 : 0;
        if (consume && anchor && game.markLoreRead("lore-" + region + "-" + anchor)) saveGameIfCurrent();
        updateBadges();
    }

    function render(anchor, consume = false) {
        signature = version();
        lastEvent = game.prestige.personalHistory.at(-1);
        for (const b of regions) {
            const section = b.dataset.region;
            b.hidden = section === "personal" ? !lastEvent && !game.getSpringLevel(true) : !hasItems(owner[section]);
            press(b, section === region);
        }
        const personal = region === "personal";
        history.hidden = !personal;
        el("lore-banner").hidden = personal;
        dialog.querySelector(".lore-row").hidden = personal;
        if (personal) {
            el("lore-reading").hidden = notes.hidden = true;
            renderHistory();
            updateBadges();
            return;
        }
        const book = LORE_BOOKS[region], state = owner[region];
        el("lore-location").textContent = book.title;
        el("lore-story").textContent = book.story;
        const hasNotes = Object.keys(state.seen).length > 0;
        if (!hasNotes) mode = "findings";
        const showingNotes = mode === "observations";
        for (const b of modes) {
            b.hidden = b.dataset.mode === "observations" && !hasNotes;
            press(b, b.dataset.mode === mode);
        }
        el("lore-reading").hidden = showingNotes;
        notes.hidden = !showingNotes;
        const count = el("lore-count");
        notes.replaceChildren();
        if (showingNotes) {
            count.textContent = "";
            const rows = book.observations.filter(o => state.seen[o.id]).map(o => ({ text: o.text, mark: state.seen[o.id] }));
            for (const row of rows.sort(byDate)) {
                const note = loreElement("div");
                note.append(loreElement("small", date(row.mark)), loreElement("p", row.text));
                notes.append(note);
            }
            updateBadges();
            return;
        }
        cards.replaceChildren();
        cards.classList.toggle("lore-names", !book.art);
        let first, total = 0, opened = 0;
        for (const [id, item] of Object.entries(book.findings)) {
            const button = loreElement("button");
            button.type = "button";
            total++;
            if (loreCardOpen(book, state, id)) {
                opened++;
                first ||= id;
                button.dataset.id = id;
                button.append(item.icon ? loreIcon(book, item) : loreElement("span", String(total).padStart(2, "0")), item.title);
                button.onclick = () => read(id);
            } else {
                button.disabled = true;
                button.textContent = "?";
            }
            cards.append(button);
        }
        count.textContent = "Открыто " + opened + " из " + total;
        if (consume && !anchor) anchor = unread(region).at(-1)?.key;
        if (anchor) selected[region] = book.additions[anchor]?.target || anchor;
        read(loreCardOpen(book, state, selected[region]) ? selected[region] : first, anchor, consume);
        if (consume) cards.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    function hasItems(s) {
        return s && (Object.keys(s.found).length || Object.keys(s.additions).length);
    }

    // Время идёт, пока открыта книга. Не пересобирать её и не сбрасывать
    // прокрутку при каждом тике, если содержание осталось прежним.
    function version() {
        return Object.values(owner).map(s => Object.keys(s.found).length + "/" +
            Object.keys(s.additions).length + "/" + Object.keys(s.seen).length).join(":")
            + game.canPlantSpringSeed() + "/" + game.getSpringLevel(true) + "/" + !!game.flags.betrayedSect;
    }

    function sync() {
        const lore = game.prestige.lore;
        if (owner !== lore) {
            if (dialog.open) dialog.close();
            cards.replaceChildren();
            article.replaceChildren();
            notes.replaceChildren();
            history.replaceChildren();
            lastBadge = null;
            owner = lore;
            region = null;
            for (const key of Object.keys(selected)) delete selected[key];
        }
        const hasFindings = owner && Object.values(owner).some(hasItems);
        const hasHistory = game.prestige.personalHistory.length > 0 || game.getSpringLevel(true) > 0;
        launch.hidden = !hasFindings && !hasHistory;
        const label = hasHistory ? "Летопись" : "Находки";
        if (launch.textContent !== label) launch.textContent = label;
        if (lastBadge !== game.prestige.loreUnread.length) updateBadges();
        if (!dialog.open || (signature === version() && lastEvent === game.prestige.personalHistory.at(-1))) return;
        const y = article.scrollTop, top = cards.scrollTop, scroll = notes.scrollTop;
        const x = cards.scrollLeft, h = history.scrollTop, offset = history.scrollHeight;
        const focused = document.activeElement?.dataset?.id;
        render(article.querySelector(".is-target")?.dataset.entry);
        article.scrollTop = y;
        cards.scrollTop = top;
        cards.scrollLeft = x;
        notes.scrollTop = scroll;
        if (h) history.scrollTop = h + history.scrollHeight - offset;
        if (focused) cards.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }

    function open(section, id, anchor) {
        sync();
        if (!owner) return;
        region = section || unread().at(-1)?.region || region || Object.keys(owner).find(k => hasItems(owner[k])) || "personal";
        if (region === "personal" ? !game.prestige.personalHistory.length && !game.getSpringLevel(true) : !hasItems(owner[region])) return;
        if (id) selected[region] = id;
        mode = "findings";
        opener = document.activeElement;
        dialog.showModal();
        render(anchor || id, true);
        if (region === "personal") history.focus();
        else cards.querySelector('[aria-pressed="true"]')?.focus();
    }

    el("btn-findings").onclick = () => open();
    el("lore-close").onclick = () => dialog.close();
    dialog.addEventListener("close", () => {
        if (opener?.isConnected && !opener.hidden) opener.focus({ preventScroll: true });
    });
    dialog.addEventListener("click", e => {
        if (e.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
    for (const b of regions) b.onclick = () => {
        region = b.dataset.region;
        mode = "findings";
        render(null, true);
        if (region === "personal") history.scrollTop = 0;
    };
    for (const b of modes) b.onclick = () => { mode = b.dataset.mode; render(); };
    cards.onkeydown = e => {
        const buttons = Array.from(cards.children);
        const cols = getComputedStyle(cards).gridTemplateColumns.split(" ").length;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
        if (!step) return;
        e.preventDefault();
        let i = buttons.indexOf(e.target) + step;
        while (buttons[i]?.disabled) i += step;
        buttons[i]?.focus();
        buttons[i]?.click();
    };
    return { open, sync };
})();
