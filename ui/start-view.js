// Прямая ссылка на раздел; состояние загружает обычный initGame.
// Подключён после ui/init.js, поэтому обработчик выполняется после восстановления сейва.
document.addEventListener("DOMContentLoaded", () => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get("view") || params.get("demo");
    if (game.gameOver || game.pendingRebirth) return;
    // Галерея показывает позднего героя. У нового героя этот раздел может быть закрыт.
    if (params.has("layout") && (view === "sect" || view === "expeditions")
        && document.getElementById("tab-btn-" + view)?.style.display === "none") return;
    if (view === "disciples" || view === "sect") switchTab("sect");
    if (view === "expeditions") switchTab("expeditions");
});
