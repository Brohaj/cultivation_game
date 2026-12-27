// Представление V2: текущая ступень, компактная история и словарь.
// Расчёты и действия всегда берём из общей игровой логики.
(() => {
    let logFilter = "all";
    let unreadLogs = 0;
    const byId = id => document.getElementById(id);
    const setText = (id, text) => { const node = byId(id); if (node && node.textContent !== text) node.textContent = text; };
    const important = entry => {
        if (entry.dataset.important != null) return entry.dataset.important === "1";
        // Старые сохранения и сообщения без пометки различаем по типу, а не по словам.
        if (entry.className.includes("log-lore-")) return !entry.className.includes("log-lore-observation");
        return /\blog-(danger|breakthrough|cultivation)\b/.test(entry.className);
    };
    function readableLog(text) {
        return _v2UpdateCopy(text)
            .replace(/^Озарение(?=\s|×)/, "Обучение техник")
            .replace(/экипированным техникам/g, "используемым техникам")
            .replace(/След\.:/g, "Следующая цена:");
    }

    // В серии видна последняя дата. Исходные текст и время каждой поездки
    // остаются в dataset для «Все», смены часов и сохранения.
    function showTrip(entry, count) {
        const data = entry.dataset;
        const summary = count > 1
            ? `${data.tripName} · ${count} ${_plural(count, "возвращение", "возвращения", "возвращений")}`
            : data.text;
        const text = `[${_getLogTimeLabel(data)}] ${summary}`;
        if (entry.textContent !== text) entry.textContent = text;
    }

    let preview;
    function filterEntry(entry) {
        const data = entry.dataset;
        const show = important(entry);
        if (entry.hidden === show) entry.hidden = !show;
        if (data.breakTrip) preview.lastTrip = null;
        if (!show) return; // Старт, обычная добыча и наблюдения не прерывают серию.
        preview.visible++;
        if (!data.trip || !data.tripName || data.breakTrip) {
            preview.lastTrip = null;
            return;
        }
        const last = preview.lastTrip;
        if (last && last.dataset.trip === data.trip && last.dataset.tripName === data.tripName) {
            last.hidden = true;
            preview.visible--;
            preview.count++;
        } else {
            preview.count = 1;
        }
        preview.lastTrip = entry;
        showTrip(entry, preview.count);
    }

    function refreshLogPreview(appended = false) {
        const log = byId("event-log");
        if (!log) return;
        const total = log.children.length;
        if (logFilter === "important") {
            // При обычном добавлении достаточно одной строки. После загрузки,
            // очистки или удаления начала длинной ленты пересчитываем серии.
            if (appended && preview?.first === log.firstElementChild &&
                preview.tail === log.lastElementChild.previousElementSibling) {
                filterEntry(log.lastElementChild);
            } else {
                preview = { first: log.firstElementChild, visible: 0 };
                for (const entry of log.children) filterEntry(entry);
            }
            preview.tail = log.lastElementChild;
            setText("v2-log-count", `${preview.visible} из ${total}`);
        } else {
            preview = null;
            if (!appended) for (const entry of log.children) {
                if (entry.hidden) entry.hidden = false;
                if (entry.dataset.trip) showTrip(entry, 1);
            }
            setText("v2-log-count", `${total} ${_plural(total, "запись", "записи", "записей")}`);
        }
        updateUnreadIndicator();
    }
    window.refreshLogPreview = refreshLogPreview;

    function updateUnreadIndicator() {
        const latest = byId("v2-log-latest");
        if (latest) {
            latest.hidden = unreadLogs === 0;
            latest.textContent = `↓ Новое: ${unreadLogs}`;
        }
    }

    const baseAddLog = window.addLog;
    window.addLog = function(text, type, meta) {
        const log = byId("event-log");
        const follow = _isLogFollowing();
        baseAddLog(readableLog(text), type, meta);
        refreshLogPreview(true);
        if (log) {
            if (follow) { _scrollLogToBottom(false); unreadLogs = 0; }
            else if (log.lastElementChild && !log.lastElementChild.hidden) unreadLogs++;
        }
        updateUnreadIndicator();
    };
    const baseToggleLogTimeMode = window.toggleLogTimeMode;
    window.toggleLogTimeMode = function() {
        baseToggleLogTimeMode();
        refreshLogPreview();
    };
    const baseTogglePause = window.togglePause;
    window.togglePause = function() {
        baseTogglePause();
        window.updateV2Summary();
    };

    function drawChecks(checks) {
        const box = byId("v2-goal-checklist");
        if (!box) return;
        const signature = JSON.stringify(checks);
        if (box.dataset.checks === signature) return;
        box.dataset.checks = signature;
        box.replaceChildren();
        for (const check of checks) {
            const node = document.createElement("span");
            node.className = "v2-check " + (check.ready ? "ready" : "pending");
            node.textContent = `${check.ready ? "✓" : "○"} ${check.text}`;
            box.appendChild(node);
        }
    }

    let displayedAscension;
    function showAscensionStory(expanded) {
        byId("ascension-story").hidden = !expanded;
        byId("ascension-toggle").setAttribute("aria-expanded", String(expanded));
        byId("first-ascension").scrollTop = 0;
    }

    function updateAscensionStory() {
        const panel = byId("first-ascension");
        const entry = game.prestige.firstAscension;
        if (!panel || displayedAscension === entry) return;
        const justEarned = displayedAscension === null && entry && entry.year === game.years;
        displayedAscension = entry;
        panel.hidden = !entry;
        showAscensionStory(!!justEarned);
        if (!entry) return;
        setText("ascension-date", `Год мира ${entry.year} · Жизнь ${entry.life}`);
        setText("ascension-keepsake", entry.keepsake);
        setText("ascension-ending", window.v2GetBreakthroughLore(10, 1).text);
    }

    function updateDaoProgress(sect, required, ready) {
        const section = byId("dao-bar-section");
        if (!section) return;
        section.style.display = required ? "" : "none";
        if (!required) return;

        setText("dao-level", sect ? `Путь секты · ур. ${game.daoLevel}` : "Путь секты (Дао)");
        setText("dao-requirement", `${ready ? "✓ " : ""}Для прорыва нужен ур. ${required}`);
        byId("dao-requirement").classList.toggle("ready", ready);
        section.querySelector(".dao-bar-container").hidden = !sect;
        if (!sect) {
            setText("dao-desc", "Вступите в секту, чтобы развивать Дао.");
            syncTipText(byId("tip-dao-bar"));
            return;
        }

        const needed = game.daoNeeded();
        const room = game.getDaoProgressRoom();
        const memory = room > 0 ? game.getDaoPracticeMemory() : 1;
        byId("dao-bar").style.width = Math.min(100, game.daoProgress / needed * 100) + "%";
        const stone = game.isStoneMeditationActive();
        const speed = memory * (stone ? 1.5 : 1);
        const boost = speed > 1 ? ` · практика ×${speed.toLocaleString("ru-RU")}` : "";
        setText("dao-text", `Опыт Дао · ${Math.floor(game.daoProgress)} / ${needed}${boost}`);
        const activity = _v2SectTrainingText(sect);
        setText("dao-desc", ready ? "" : `Рост Дао · ${activity.replace(/\.$/, "")}`);

        syncTipText(byId("tip-dao-bar"));
    }

    window.updateV2Summary = function() {
        if (!byId("v2-goal-title")) return;
        updateAscensionStory();
        const top = game.realmIndex >= REALMS.length - 1;
        const nextRealm = game.subLevel === SUB_LEVELS ? game.realmIndex + 1 : game.realmIndex;
        const qiNeeded = game.qiNeeded();
        const lifeEnded = !!(game.gameOver || game.pendingRebirth);
        const sect = game.sect && SECTS.find(item => item.id === game.sect.id);
        const requiredDao = top || lifeEnded ? 0 : game.getRequiredDaoLevel();
        const daoReady = !requiredDao || (!!sect && game.daoLevel >= requiredDao);
        updateDaoProgress(sect, requiredDao, daoReady);
        const barrierReady = game.subLevel !== SUB_LEVELS || game.meetsRealmRequirement(nextRealm);
        const checks = [];
        const title = lifeEnded ? "Следующая жизнь" : top ? "Золотой Бессмертный · вершина пути" : `${REALMS[game.realmIndex].name} · ${SUB_LEVEL_NAMES[game.subLevel - 1].toLowerCase()}`;
        setText("v2-goal-title", title);
        const scene = window.v2GetBreakthroughLore?.(game.realmIndex, game.subLevel);
        const origin = REBIRTH_BODIES.find(body => body.id === game.prestige.lastBody);
        const story = game.totalBreakthroughs === 0 && game.prestige.totalRebirths && origin
            ? origin.opening : scene?.text;
        const description = story ? story.match(/^.*?[.!?](?:\s|$)/)?.[0].trim() || story
            : game.realmIndex === 0 ? "Старый свиток открыт перед вами. За привычным дыханием едва угадывается движение ци." : REALMS[game.realmIndex].desc;
        setText("v2-next-step", lifeEnded ? "Пламя этой жизни угасло. Впереди — новое рождение." : description);
        const readEnding = byId("read-ascension");
        if (readEnding) readEnding.hidden = lifeEnded || scene?.kind !== "ascension" || !game.prestige.firstAscension;
        if (!top && !lifeEnded && !barrierReady) {
            const req = game.getRealmPrestigeRequirement(nextRealm);
            const qualified = game.getQualifiedRebirths();
            checks.push({ ready: qualified >= req.rebirths, text: `Зачётные жизни ${qualified} / ${req.rebirths}` });
            const earnedKarma = game.prestige.karma + game._getTotalKarmaSpent();
            checks.push({ ready: earnedKarma >= req.karma, text: `Карма ${earnedKarma} / ${req.karma}` });
        }
        drawChecks(checks);
        const btBtn = byId("btn-breakthrough");
        if (byId("breakthrough-chance")) byId("breakthrough-chance").hidden = game.realmIndex < 3 || top || lifeEnded;
        if (btBtn) {
            setText("btn-breakthrough", top ? "Последняя ступень" : "Совершить прорыв");
            btBtn.disabled = !game.canBreakthrough() || !daoReady || !barrierReady;
            btBtn.parentElement.tabIndex = btBtn.disabled ? 0 : -1;
            const missing = [];
            if (game.qi < qiNeeded) missing.push(`Накопите ещё ${Math.ceil(qiNeeded - game.qi)} ци.`);
            if (!daoReady) missing.push(sect
                ? `Для прорыва нужен уровень Дао ${requiredDao}. Сейчас ${game.daoLevel}. ${_v2SectTrainingText(sect)}`
                : `Вступите в секту и развейте Дао до уровня ${requiredDao}.`);
            if (checks.length) missing.push("Небесный Барьер · " + checks.map(check => check.text).join(" · "));
            setText("tip-breakthrough", game.pendingRebirth ? "Выберите происхождение для нового пути."
                : game.gameOver ? "Жизнь завершена. Начните новый путь."
                : top ? "Вы достигли последней ступени."
                : game.flags.abyssDemonChoice === "pending" ? "Сначала решите судьбу внутреннего демона."
                : missing.length ? missing.join(" | ")
                : requiredDao ? "Ци и Дао достаточно для попытки прорыва." : "До Золотого Ядра прорыв всегда успешен.");
            const badge = byId("breakthrough-badge");
            if (badge) badge.style.display = btBtn.disabled ? "none" : "";
        }
        if (top) {
            if (game.currentActivity === "meditation") setText("main-progress-title", "Запас ци");
            const risk = byId("v2-breakthrough-risk");
            if (risk) risk.style.display = "none";
            const probabilities = document.querySelector(".breakthrough-info");
            if (probabilities) probabilities.hidden = true;
        } else {
            const probabilities = document.querySelector(".breakthrough-info");
            if (probabilities) probabilities.hidden = lifeEnded;
        }
        const overview = byId("v2-qi-overview");
        if (overview) {
            overview.hidden = game.currentActivity === "meditation" || top;
            setText("v2-qi-overview-text", `Запас ци для прорыва: ${Math.floor(game.qi)} / ${qiNeeded}`);
            byId("v2-qi-overview-bar").style.width = Math.min(100, game.qi / qiNeeded * 100) + "%";
        }
        setText("v2-current-activity", lifeEnded ? "Эта жизнь завершена" : game._paused ? "Игра на паузе" : "");
        if (lifeEnded || game._paused) setText("qi-rate", "0");
        setText("btn-pause", game._paused ? "▶ Продолжить" : "⏸ Пауза");
        if (byId("btn-pause")) {
            byId("btn-pause").classList.toggle("btn-pause-active", !!game._paused);
            byId("btn-pause").disabled = !!(game.gameOver || game.pendingRebirth);
        }
        const activityHelp = byId("v2-activity-help");
        if (activityHelp) {
            activityHelp.hidden = !game.expedition || lifeEnded ||
                (!game.expedition.autoPractice && game.currentActivity !== "meditation");
            if (!activityHelp.hidden) setText("v2-activity-help", expeditionPracticeHint());
        }
        const purposes = { meditation: "Накапливает ци", body: "Повышает силу", dao: "Повышает дух", fate: "Повышает удачу" };
        const sectActivities = sect?.id === "hidden_hermit" ? ["body", "dao", "fate"]
            : Array.isArray(sect?.daoActivity) ? sect.daoActivity : [sect?.daoActivity];
        for (const [key, purpose] of Object.entries(purposes)) {
            const row = document.querySelector(`.activity-row[data-activity="${key}"]`);
            const matchesPath = !!sect && sectActivities.includes(key);
            const developsSect = matchesPath && game.getDaoProgressRoom() > 0;
            row?.setAttribute("aria-pressed", String(game.currentActivity === key));
            if (row) {
                row.classList.toggle('active', game.currentActivity === key);
                row.disabled = lifeEnded;
                row.classList.toggle("activity-sect-path", developsSect);
                if (matchesPath) row.title = `${purpose}. ${developsSect ? "Развивает путь секты." : game.realmIndex < 3 ? "Развивает путь секты с Золотого Ядра." : "Достигнут предел Дао этой ступени."}`;
                else if (key !== "meditation") row.title = purpose;
            }
            const meditation = key === "meditation";
            setText(`activity-info-${key}`, meditation && game.expedition ? "Приостановлена"
                : meditation && game.getAdventureMeditationMultiplier() > 1 ? "×2 · Записи Юнь"
                : developsSect ? `${game.currentActivity === key ? "✓ " : "☯ "}Путь секты` : game.currentActivity === key ? "✓ Выбрано" : purpose);
        }
        const supplies = byId("v2-supplies");
        if (supplies) supplies.hidden = !(game.realmIndex >= 1 || game.prestige.totalRebirths ||
            game.pills || game.refinedPills || game.spiritualPills || game.heavenlyPills);
        const maxAge = game.maxAge(), age = game.characterAge();
        document.querySelector(".v2-age")?.classList.toggle("v2-age-warning", Number.isFinite(maxAge) && maxAge - age <= 15);
        setText("v2-tip-essence", "Для техник, заточки и слияния.");
        setText("v2-tip-dust", "Для заточки, слияния и очистки пилюль.");
        setText("v2-tip-scrolls", "Свиток Воли Дао · +2% к шансу заточки до первого успеха.");
        setText("tip-pills-all", "Мгновенно восполняют ци.");
        for (const [kind, amount] of [["refined", game.refinedPills], ["spiritual", game.spiritualPills], ["heavenly", game.heavenlyPills]]) {
            setText(`v2-${kind}-stock`, amount || 0);
            if (byId(`v2-${kind}-stock-row`)) byId(`v2-${kind}-stock-row`).hidden = !amount;
        }
        const attention = byId("v2-event-attention");
        if (attention) {
            const choices = game.activeAdventures.filter(adv => adv.awaitingChoice).length;
            const rumors = game.adventureRumors.length;
            attention.hidden = choices + rumors === 0;
            setText("v2-event-attention-text", choices ? `Ожидают решения: ${choices}` : `Новые слухи: ${rumors}`);
        }
        window.refreshV2Tooltip?.();
    };

    document.addEventListener("DOMContentLoaded", () => {
        byId("ascension-toggle")?.addEventListener("click", () => showAscensionStory(byId("ascension-story").hidden));
        byId("read-ascension")?.addEventListener("click", () => {
            showAscensionStory(true);
            byId("ascension-toggle").focus({ preventScroll: true });
            byId("first-ascension").scrollIntoView({ block: "center" });
        });
        document.querySelectorAll("[data-log-filter]").forEach(button => {
            button.addEventListener("click", () => {
                logFilter = button.dataset.logFilter;
                document.querySelectorAll("[data-log-filter]").forEach(item => {
                    const active = item === button;
                    item.classList.toggle("active", active);
                    item.setAttribute("aria-pressed", String(active));
                });
                refreshLogPreview();
                _scrollLogToBottom();
                unreadLogs = 0;
                updateUnreadIndicator();
            });
        });
        byId("v2-log-latest")?.addEventListener("click", () => {
            const log = byId("event-log");
            _scrollLogToBottom();
            unreadLogs = 0;
            refreshLogPreview();
        });
        byId("event-log")?.addEventListener("scroll", () => {
            const log = byId("event-log");
            if (unreadLogs && log.scrollHeight - log.scrollTop - log.clientHeight < 36) {
                unreadLogs = 0;
                refreshLogPreview();
            }
        });
        // Информация по наведению также доступна с клавиатуры и по касанию.
        document.querySelectorAll(".stats-panel .stat-with-tip, .v2-world .header-with-tip").forEach(node => { node.tabIndex = 0; });
        window.updateV2Summary();
        refreshLogPreview();
    });
})();
