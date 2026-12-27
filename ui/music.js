// Настройки слушателя хранятся на устройстве, отдельно от жизни и экспорта героя.
document.addEventListener('DOMContentLoaded', () => {
    const player = window.GameMusic;
    if (!player) return;
    const key = 'cultivation_game_music';
    const root = document.getElementById('root-music');
    const enabled = document.getElementById('music-enabled');
    const volume = document.getElementById('music-volume');
    const percent = document.getElementById('music-percent');
    const status = document.getElementById('music-status');
    const retry = document.getElementById('music-retry');

    let prefs;
    try { prefs = JSON.parse(localStorage.getItem(key)); } catch {}
    enabled.checked = root.checked = prefs?.enabled !== false;
    if (Number.isFinite(prefs?.volume)) volume.value = prefs.volume;
    if (prefs?.time > 0 && prefs.time < player.duration) player.seek(prefs.time);
    player.volume = volume.valueAsNumber / 100;
    percent.value = volume.value + '%';
    root.parentElement.hidden = document.getElementById('music-controls').hidden = false;

    let activated = false;
    let lastRunning;
    function save() {
        try {
            localStorage.setItem(key, JSON.stringify({
                enabled:enabled.checked, volume:volume.valueAsNumber, time:player.currentTime
            }));
        } catch {} // Настройки работают и при запрете записи в браузере.
    }

    function running() {
        return !!game.spiritualRoot && !game._paused && !game.gameOver && !game.pendingRebirth;
    }
    function render() {
        const failed = player.state === 'error' && enabled.checked && player.volume > 0;
        retry.hidden = !failed;
        const message = failed ? player.error
            : !enabled.checked || !player.volume ? ''
            : !running() ? 'Музыка продолжится вместе с игрой.'
            : !activated ? 'Начнётся при первом действии в игре.'
            : player.state === 'buffering' ? 'Загрузка следующего фрагмента…'
            : player.state === 'loading' ? 'Загрузка музыки…' : '';
        status.hidden = !message;
        status.textContent = message;
    }
    function sync() {
        lastRunning = running();
        if (lastRunning && activated && enabled.checked && player.volume > 0) {
            if (!player.playing) player.play();
        } else if (player.playing) player.pause();
        render();
    }

    // Смена скорости пересоздаёт игровые часы. Перезапускать трек при этом не нужно.
    window.syncGameMusic = () => {
        if (lastRunning !== running()) sync();
    };
    player.events.addEventListener('change', () => {
        render();
        if (player.state === 'playing' || player.state === 'paused') save();
    });
    for (const control of [root, enabled]) {
        control.addEventListener('change', () => {
            root.checked = enabled.checked = control.checked;
            if (enabled.checked && !player.volume) volume.value = 35;
            changeVolume();
        });
    }
    function changeVolume() {
        activated = true;
        percent.value = volume.value + '%';
        player.volume = volume.valueAsNumber / 100;
        sync();
        save();
    }
    volume.addEventListener('input', changeVolume);
    retry.addEventListener('click', () => {
        activated = true;
        sync();
    });
    // Первый старт — принятие корня. После загрузки профиля достаточно первого
    // игрового действия, включая нажатие «Продолжить» с клавиатуры.
    document.addEventListener('click', event => {
        if (activated || !event.isTrusted || !running()) return;
        const button = event.target.closest('button');
        if (!button || button.closest('#tab-options') || button.dataset.tab === 'options') return;
        activated = true;
        sync();
    });
    window.addEventListener('pagehide', () => {
        if (player.playing) player.pause();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
    sync();
});
