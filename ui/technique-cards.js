// Печать стихии на свитке. Для техник без стихии — раскрытая книга.
function techniqueSeal(element) {
    const paths = {
        fire: "M12 2c1 6-7 7-7 13a7 7 0 1 0 14 0c0-3-1-5-3-7 0 2-1 4-2 4 1-4 0-7-2-10ZM9 19c-1-2 2-4 3-5 0 2 4 3 3 5",
        water: "M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM8 15q0 3 3 4",
        wood: "M4 20 16 8M6 17C1 7 14 7 20 3c0 11-2 18-14 14ZM11 13l5 1M9 15l-1-4",
        earth: "M2 19 9 5l8 14ZM13 11l3-5 6 13h-5M6 11l3 2 3-2",
        wind: "M3 9h11a3 3 0 1 0-3-3M4 13h15a2.5 2.5 0 1 0-2-4M2 17h10a2.5 2.5 0 1 1-2 4",
        thunder: "M14 2 4 14h7l-1 8L20 9h-8Z",
        void: "M12 3a9 9 0 1 0 9 9 7 7 0 1 1-7-7M12 9a3 3 0 1 1-3 3M19 2v6m-3-3h6",
        book: "M12 7Q8 4 3 5v13q5-1 9 2 4-3 9-2V5q-5-1-9 2v13M6 9l3 1M15 10l3-1"
    };
    return `<span class="tech-seal" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="${paths[element?.id] || paths.book}"/></svg></span>`;
}

function moveTechniqueUI(id, toPractice, target = null) {
    if (!game.moveTechnique(id, toPractice, target)) return;
    saveGame();
    updateUI();
}

// Слушатели остаются на внешней панели при обновлении года и смене набора.
function initTechniqueDrag(panel) {
    if (panel.dataset.dragReady) return;
    panel.dataset.dragReady = "true";
    let source, destination, fromAction;
    function highlight(next) {
        if (next === destination) return;
        destination?.classList.remove("tech-drop-target");
        destination = next;
        destination?.classList.add("tech-drop-target");
    }
    function finish() {
        if (!source) return;
        highlight(null);
        source.classList.remove("tech-dragging");
        source = null;
        delete panel.dataset.dragging;
        endUIInteraction("tech-drag");
    }
    function targetAt(el) {
        if (!source || !(el instanceof Element)) return null;
        if (el.closest(".tech-library")) return source.closest(".tech-loadout") ? panel.querySelector(".tech-library") : null;
        const zone = el.closest(".tech-loadout");
        if (!zone) return null;
        const card = el.closest(".tech-card");
        if (card) return card === source ? null : card;
        if (!source.closest(".tech-library")) return null;
        return el.closest(".tech-slot-empty") || zone.querySelector(".tech-slot-empty");
    }
    panel.addEventListener("pointerdown", event => { fromAction = !!event.target.closest?.("button, a, select"); });
    panel.addEventListener("dragstart", event => {
        const card = event.target.closest?.(".tech-card[draggable=true]");
        if (!card || fromAction) return event.preventDefault();
        source = card;
        beginUIInteraction("tech-drag");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", card.dataset.techId);
        panel.dataset.dragging = card.closest(".tech-library") ? "library" : "practice";
        requestAnimationFrame(() => { if (source === card) card.classList.add("tech-dragging"); });
    });
    panel.addEventListener("dragover", event => {
        const next = targetAt(event.target);
        highlight(next);
        if (!next) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    });
    panel.addEventListener("dragleave", event => {
        if (!panel.contains(event.relatedTarget)) highlight(null);
    });
    panel.addEventListener("drop", event => {
        const next = targetAt(event.target);
        if (!next) return;
        event.preventDefault();
        const id = source.dataset.techId;
        const sameZone = game.isTechEquipped(id) === (panel.dataset.dragging === "practice");
        if (source.contains(document.activeElement)) document.activeElement.blur();
        finish();
        if (sameZone) moveTechniqueUI(id, !next.matches(".tech-library"), next.dataset.techId);
    });
    panel.addEventListener("dragend", finish);
    window.addEventListener("blur", finish);
    window.addEventListener("keydown", event => { if (event.key === "Escape") finish(); });
}
