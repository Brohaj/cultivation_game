(() => {
    const chapters = document.getElementById("chapters");
    const reading = document.getElementById("reading");
    const mobile = document.getElementById("mobile-nav");
    const query = document.getElementById("query");
    const spoilers = document.getElementById("spoilers");
    let pages, index;
    const normalize = value => value.toLowerCase().replaceAll("ё", "е");
    const catalogRows = "tbody tr, dl > div";
    const aliases = {
        "techniques/practice": "снять снятие выключить деактивация сброс опыта опыт сгорит",
        "techniques/skill-iron_body": "железное тело",
        "techniques/skill-stone_meditation": "каменный будда",
        "techniques/skill-basic_breathing": "дыхание",
        "sects/leave": "уйти выход смена школы предательство секты",
        "resources/reserve": "запас камней снижение дохода"
    };
    const rowName = row => row.firstElementChild.firstChild.textContent.trim();
    const rowKey = row => encodeURIComponent(rowName(row));
    const plainText = el => [...el.querySelectorAll("p,summary,dt,dd,td")].map(node =>
        [...node.childNodes].map(n => n.textContent).join(" ")).join(" · ");

    function buildIndex() {
        pages = pavilionArticles(spoilers.checked);
        index = [];
        const text = document.createElement("div");
        let group = "";
        chapters.replaceChildren();
        mobile.replaceChildren();
        const prompt = new Option("К статьям", "");
        prompt.disabled = true;
        mobile.append(prompt);
        for (const page of pages) {
            if (page.group !== group) {
                group = page.group;
                const heading = document.createElement("h2");
                heading.textContent = group;
                chapters.append(heading);
                const options = document.createElement("optgroup");
                options.label = group;
                mobile.append(options);
            }
            const link = document.createElement("a");
            link.href = "#" + page.id;
            link.textContent = page.title;
            chapters.append(link);
            mobile.lastChild.append(new Option(page.title, page.id));

            // Индексируем только открытые строки. У каждого результата есть адрес в статье.
            index.push({page, title: page.title, body: page.lead, hash: link.hash, keys: page.keywords});
            for (const section of page.sections) {
                text.innerHTML = section.html;
                const rows = [...text.querySelectorAll(catalogRows)].map(row => ({
                    key: rowKey(row), name: normalize(rowName(row)), body: plainText(row)
                }));
                const path = page.id + "/" + section.id;
                index.push({page, title: section.title, body: plainText(text), rows, hash: "#" + path,
                    keys: page.title + " " + (aliases[path] || "")});
            }
        }
    }

    function showArticle(searchText = "") {
        const [id, anchor, row] = location.hash.slice(1).split("/");
        const page = pages.find(p => p.id === id) || pages[0];
        // Ссылка из игры ведёт к одному ответу. Поздняя находка не раскрывает соседние записи.
        let target = page.sections.find(s => s.id === anchor);
        if (anchor && !target && !row && !spoilers.checked) {
            target = pavilionArticles(true).find(p => p.id === id)?.sections.find(s => s.id === anchor);
        }
        const overview = page.sections.filter(s => !s.standalone);
        const sections = target ? [target] : overview;
        const focused = target && !row;
        const title = focused ? target.title : page.title;
        const item = chapters.querySelector('[href="#' + page.id + '"]');
        chapters.querySelector("[aria-current]")?.removeAttribute("aria-current");
        item.setAttribute("aria-current", "page");
        const offset = item.offsetTop - chapters.scrollTop;
        if (offset < 0 || offset + item.offsetHeight > chapters.clientHeight) {
            chapters.scrollTop = item.offsetTop - chapters.clientHeight / 2;
        }
        mobile.value = page.id;
        document.title = title + " · Павильон знаний";
        reading.innerHTML = `
            <header class="panorama">
                <img src="assets/art/${target?.scene || page.scene}.webp" alt="">
                <div class="overline">${target ? `<a href="#${page.id}">← ${page.title}</a>` : page.group}</div>
                <h1>${title}</h1>
                ${target ? "" : `<p>${page.lead}</p>`}
            </header>
            <div class="spread">
                <div class="copy">
                    ${sections.map(s => `
                        <section id="part-${s.id}">
                            ${focused ? "" : `<h2><a href="#${page.id}/${s.id}">${s.title}</a></h2>`}
                            ${s.html}
                        </section>`).join("")}
                    ${page.hasLate && !focused ? '<button type="button" class="unlock">Показать поздние открытия</button>' : ""}
                </div>
                <aside>
                    <nav aria-label="В статье">
                        <h2>В статье</h2>
                        ${overview.map(s => `<a href="#${page.id}/${s.id}"${s === target ? ' aria-current="location"' : ''}>${s.title}</a>`).join("")}
                    </nav>
                    <nav aria-label="Связанные статьи">
                        <h2>См. также</h2>
                        ${page.related.map(key => `<a href="#${key}">${pages.find(p => p.id === key).title}</a>`).join("")}
                    </nav>
                </aside>
            </div>`;
        reading.querySelector(".unlock")?.addEventListener("click", () => {
            spoilers.checked = true;
            spoilers.dispatchEvent(new Event("change"));
        });
        const section = target && document.getElementById("part-" + target.id);
        const found = row && section && [...section.querySelectorAll(catalogRows)].find(el => rowKey(el) === row);
        if (found) {
            const details = found.closest("details");
            if (details) details.open = true;
            found.classList.add("found");
            found.scrollIntoView({block: "center"});
        } else if (page.hasLate && anchor && (!target || row)) {
            const unlock = reading.querySelector(".unlock");
            unlock.classList.add("pending");
            unlock.scrollIntoView({block: "center"});
        } else {
            if (section && searchText) {
                const words = searchWords(searchText);
                for (const fold of section.querySelectorAll("details")) {
                    const body = normalize(plainText(fold));
                    if (words.every(w => wordIndex(body, w) >= 0)) fold.open = true;
                }
            }
            window.scrollTo(0, 0);
        }
    }

    // «Ци» как отдельное слово, без совпадений с «формации» и «медитация».
    const wordIndex = (text, word) => word === "ци" ? text.search(/(?<!\p{L})ци(?!\p{L})/u) : text.indexOf(word);
    function searchWords(term) {
        const words = term.split(/[\s?!,.:]+/).filter(w => w && !["в", "на", "и", "как", "где", "что", "за", "для", "взять", "найти", "получить"].includes(w));
        return words.length ? words : [term];
    }
    function search() {
        const term = normalize(query.value.trim());
        if (!term) return showArticle();
        mobile.selectedIndex = 0;
        const words = searchWords(term);
        const matches = [];
        for (const entry of index) {
            const title = normalize(entry.title);
            if (entry.hash.startsWith("#resources/realm-") && !words.some(w => wordIndex(title, w) >= 0)) continue;
            const full = title + " " + normalize(entry.body) + " " + normalize(entry.keys);
            if (!words.every(w => wordIndex(full, w) >= 0)) continue;
            const row = entry.rows?.find(r => words.every(w => wordIndex(r.name, w) >= 0));
            const excerpt = row?.body || entry.body;
            const body = normalize(excerpt);
            const score = (title === term && entry.page.id === "resources" ? 45 : wordIndex(title, term) >= 0 ? 20 : 0) + (wordIndex(body, term) >= 0 ? 8 : 0)
                + words.filter(w => wordIndex(title, w) >= 0).length * 3 + (entry.title === entry.page.title ? 2 : 0)
                + (row?.name === term ? 22 : row ? 8 : 0);
            let pos = wordIndex(body, term);
            if (pos < 0) pos = words.map(w => wordIndex(body, w)).find(i => i >= 0) ?? 0;
            matches.push({entry, row, excerpt, score, pos});
        }
        matches.sort((a, b) => b.score - a.score);
        reading.innerHTML = '<header class="results"><h1>Поиск</h1><p role="status"></p></header>';
        reading.querySelector('[role="status"]').textContent = matches.length
            ? "Найдено " + matches.length + " " + _plural(matches.length, "совпадение", "совпадения", "совпадений")
            : "Совпадений нет. Попробуйте часть названия" + (spoilers.checked ? "." : " или включите поздние открытия.");
        for (const {entry, row, excerpt, pos} of matches) {
            const link = document.createElement("a");
            link.href = entry.hash + (row ? "/" + row.key : "");
            link.className = "result";
            const head = document.createElement("strong");
            head.textContent = (entry.page.title === entry.title ? "" : entry.page.title + "  /  ") + entry.title;
            const line = document.createElement("span");
            const start = pos > 52 ? excerpt.lastIndexOf(" ", pos - 42) + 1 : 0;
            const end = start + 180;
            const snippet = excerpt.slice(start, end);
            const at = wordIndex(normalize(snippet), term);
            if (start) line.append("…");
            if (at < 0) line.append(snippet);
            else {
                const mark = document.createElement("mark");
                mark.textContent = snippet.slice(at, at + term.length);
                line.append(snippet.slice(0, at), mark, snippet.slice(at + term.length));
            }
            if (end < excerpt.length) line.append("…");
            link.append(head, line);
            reading.append(link);
        }
        window.scrollTo(0, 0);
    }

    function navigate() {
        const searchText = normalize(query.value.trim());
        query.value = "";
        query.blur();
        showArticle(searchText);
    }
    query.addEventListener("input", search);
    mobile.addEventListener("change", () => {
        if (location.hash === "#" + mobile.value) navigate();
        else location.hash = mobile.value;
    });
    spoilers.addEventListener("change", () => {
        const y = window.scrollY;
        const pending = reading.querySelector(".unlock.pending");
        buildIndex();
        search();
        if (!query.value.trim() && !pending && !reading.querySelector(".found, .pending")) window.scrollTo(0, y);
    });
    window.addEventListener("hashchange", navigate);
    document.addEventListener("click", event => {
        // При повторном переходе на тот же адрес браузер не вызывает hashchange.
        const link = event.target.closest('a[href^="#"]');
        if (link && link.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            navigate();
        }
    });
    document.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (event.key === "/" && event.target !== query) {
            event.preventDefault();
            query.focus();
            query.select();
        } else if (event.key === "Escape" && query.value) {
            event.preventDefault();
            navigate();
        } else if (event.target === query && event.key === "Enter") {
            reading.querySelector(".result")?.click();
        } else if (event.target === query && event.key === "ArrowDown" && query.value) {
            event.preventDefault();
            reading.querySelector(".result")?.focus();
        }
    });
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    query.value = "";
    buildIndex();
    showArticle();
})();
