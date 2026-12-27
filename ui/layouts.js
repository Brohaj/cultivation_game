/* Настольные варианты используют те же кнопки, вкладки, журнал и обработчики. */
document.addEventListener("DOMContentLoaded", () => {
    const key = "cultivation_ui_layout";
    const desktop = matchMedia("(min-width: 1024px)");
    const setting = document.getElementById("layout-setting");
    const layouts = Array.from(setting.options, option => option.value);
    const requested = new URLSearchParams(location.search).get("layout");
    let stored;
    try { stored = localStorage.getItem(key); } catch { /* Локальные настройки недоступны. */ }
    let choice = [requested, stored, "classic"].find(value => layouts.includes(value));

    const label = document.createElement("label");
    label.className = "layout-picker";
    label.htmlFor = "layout-switch";
    label.textContent = "Вид";
    const quick = document.createElement("select");
    quick.id = "layout-switch";
    quick.setAttribute("aria-label", "Вид интерфейса");
    for (const option of setting.options) quick.add(new Option(option.text.split(" · ")[0], option.value));
    label.append(quick);
    document.querySelector(".v2-header-actions").prepend(label);

    const main = document.querySelector(".main-layout");
    const tabs = main.querySelector(".tabs");
    const world = document.querySelector(".v2-world");
    const navOrigin = document.createComment("Навигация");
    const worldOrigin = document.createComment("Эпоха и мир");
    tabs.before(navOrigin);
    world.before(worldOrigin);

    // Контуры в одном масштабе, подпись и счётчик остаются живым текстом.
    const symbols = {
        cultivation: "M12 20C7 17 7 11 12 4c5 7 5 13 0 16ZM8 12 4 8c0 6 1 11 8 12 7-1 8-6 8-12l-4 4M5 15l-3-1q2 7 10 6 8 1 10-6l-3 1",
        sect: "M12 2v3M3 9q6 0 9-5 3 5 9 5l-2 2H5ZM6 11v8m4-8v8m4-8v8m4-8v8M4 19h16M2 22h20",
        expeditions: "M2 19l7-13 7 13zM13 13l3-5 6 11h-6M6.5 11l2.5 2 2.5-2M16 3a1.5 1.5 0 1 0 .1 0",
        adventures: "M12 2 2 12l10 10 10-10ZM16 8l-3 5-5 3 3-5z",
        artifacts: "M8 16 6 14 17 3l4-1-1 5L10 18ZM3 12l9 9M6 17l-4 4m1-3 3 3",
        techniques: "M5 3h13a2 2 0 0 1 2 2v12a3 3 0 0 0-3-3H5M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2H5a2 2 0 1 0 0 4M8 7h8m-8 3h5",
        meditation: "M12 3a3 3 0 1 0 .1 0M5 15c2-3 3-5 7-5s5 2 7 5M9 15l-6 3a2 2 0 0 0 2 3h14a2 2 0 0 0 2-3l-6-3m-6 6 6-3",
        body: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-6",
        dao: "M12 2Q9 8 5 12a7 7 0 1 0 14 0Q15 8 12 2ZM8 15q1 3 4 3",
        fate: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5ZM4 3v4M2 5h4"
    };
    for (const button of document.querySelectorAll(".tabs .tab-btn, .activity-row")) {
        const path = symbols[button.dataset.tab || button.dataset.activity];
        if (!path) continue;
        button.insertAdjacentHTML("afterbegin", '<svg class="layout-mark" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>');
    }

    function apply() {
        const variant = desktop.matches && choice !== "classic";
        quick.value = setting.value = choice;
        label.hidden = !desktop.matches;
        if (variant) {
            document.body.dataset.layout = choice;
            if (tabs.parentNode !== main) {
                main.prepend(tabs);
                document.querySelector(".v2-brand").after(world);
            }
        } else {
            delete document.body.dataset.layout;
            if (tabs.parentNode === main) {
                navOrigin.after(tabs);
                worldOrigin.after(world);
            }
        }
        window.refreshV2Tooltip?.();
    }

    function change(event) {
        choice = event.target.value;
        // Прямая ссылка позволяет примерить оформление. Запоминаем только ручной выбор.
        try { localStorage.setItem(key, choice); } catch { /* До закрытия страницы. */ }
        const url = new URL(location.href);
        if (url.searchParams.has("layout")) {
            url.searchParams.set("layout", choice);
            try { history.replaceState(history.state, "", url); } catch { /* file: без History API */ }
        }
        apply();
    }
    quick.addEventListener("change", change);
    setting.addEventListener("change", change);
    desktop.addEventListener("change", apply);
    // В низкой боковой панели начало подтверждения может оказаться под кнопкой.
    const rebirth = document.getElementById("btn-rebirth");
    const confirm = document.getElementById("rebirth-confirm-panel");
    rebirth.addEventListener("click", () => {
        if (!document.body.dataset.layout || !confirm.offsetHeight) return;
        confirm.scrollIntoView({ block: "start" });
        confirm.querySelector(".btn-secondary").focus({ preventScroll: true });
    });
    confirm.querySelector(".btn-secondary").addEventListener("click", () => {
        if (document.body.dataset.layout) rebirth.focus();
    });
    apply();
});
