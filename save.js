// ============================================================
// SAVE.JS — Сохранение и загрузка игры
// ============================================================

const SAVE_KEY = "cultivation_game_prototype_save";
const SAVE_MIGRATION_KEY = "cultivation_game_migrated_to_v07";
const AUTO_SAVE_INTERVAL = 30000; // 30 секунд
let _importInProgress = false;
let _deferredSave = false;
let _lastStoredSave = null;
let _saveReadBlocked = false;
let _saveWarning = "";

function getSaveableState() {
    return {
        name: game.name,
        qi: game.qi,
        daoProgress: game.daoProgress,
        daoLevel: game.daoLevel,
        daoMemoryRecords: game.daoMemoryRecords,
        jadeMeditationTicks: game.jadeMeditationTicks,
        bodyLegacy: game.bodyLegacy,
        realmIndex: game.realmIndex,
        _maxRealmThisLife: Math.max(game.realmIndex, game._maxRealmThisLife || 0),
        _startingRealmThisLife: game._startingRealmThisLife || 0,
        subLevel: game.subLevel,
        years: game.years,
        birthYear: game.birthYear,
        strength: game.strength,
        spirit: game.spirit,
        luck: game.luck,
        stones: game.stones,
        pills: game.pills,
        daoEssence: game.daoEssence,
        artifactDust: game.artifactDust,
        refinedPills: game.refinedPills || 0,
        spiritualPills: game.spiritualPills || 0,
        heavenlyPills: game.heavenlyPills || 0,
        enhanceFailstacks: game.enhanceFailstacks,
        daoScrolls: game.daoScrolls,
        scrollFailstacksApplied: game.scrollFailstacksApplied,
        flags: game.flags,
        techniques: game.techniques,
        equippedTechniques: game.equippedTechniques,
        techLevels: game.techLevels,
        techAscendedTiers: game._getAscendedTiers(),
        spiritualRoot: game.spiritualRoot,
        milestones: game.milestones,
        totalMeditations: game.totalMeditations,
        meditationYears: game.meditationYears,
        totalBreakthroughs: game.totalBreakthroughs,
        worldEvent: game.worldEvent,
        lastWorldEventYear: game.lastWorldEventYear,
        currentActivity: game.currentActivity,
        activityXP: game.activityXP,
        techXP: game.techXP,
        _pendingInsightXP: game._pendingInsightXP,
        _insightTicksLeft: game._insightTicksLeft || 0,
        sect: game.sect,
        sectMissions: game.sectMissions,
        sectMissionTimer: game.sectMissionTimer,
        disciplesState: game.disciplesState,
        startingTechniqueId: game.startingTechniqueId,
        practicePlan: game.practicePlan,
        _autoAscendEnabled: game._autoAscendEnabled !== false,
        _autoExpeditionEnabled: game._autoExpeditionEnabled !== false,
        _autoRefineEnabled: game._autoRefineEnabled !== false,
        expedition: game.expedition,
        _insightUses: game._insightUses || 0,
        ascendedLocations: game.ascendedLocations || {},
        expeditionCompletions: game.expeditionCompletions || {},
        lastExpeditionReward: game.lastExpeditionReward || null,
        _lastExpeditionId: game._lastExpeditionId || null,
        _lastExpeditionMode: game._lastExpeditionMode,
        adventureRumors: game.adventureRumors || [],
        activeAdventures: game.activeAdventures || [],
        completedAdventures: game.completedAdventures || [],
        adventureDiscovery: game.adventureDiscovery,
        lastAdventureReward: game.lastAdventureReward || null,
        artifacts: game.artifacts,
        equippedArtifacts: game.equippedArtifacts,
        formations: game.formations,
        selectedFormations: game.selectedFormations,
        gameOver: game.gameOver,
        prestige: game.prestige,
        pendingRebirth: game.pendingRebirth,
        paused: !!game._paused,
        pausedTimerProgress: game._paused ? game._pauseTimerProgress : null,
        _minRootTier: game._minRootTier || null,
        logEntries: _getLogEntries(),
        version: 18
    };
}

function _warnSaveOnce(message) {
    if (_saveWarning !== message) addLog(message, "danger");
    _saveWarning = message;
    return false;
}

function _writeProfile(replace = false) {
    // Открытие окна перерождения и обновление списка учеников сами вызывают
    // saveGame. При импорте записываем профиль один раз, после всех этих действий.
    if (_importInProgress) {
        _deferredSave = true;
        return false;
    }
    try {
        const current = localStorage.getItem(SAVE_KEY);
        if (!replace) {
            if (_saveReadBlocked) return false;
            if (current !== _lastStoredSave) {
                return _warnSaveOnce("Сохранение изменилось в другой вкладке. Запись остановлена. Скопируйте текущий прогресс перед перезагрузкой.");
            }
        }
        const raw = JSON.stringify(getSaveableState());
        localStorage.setItem(SAVE_KEY, raw);
        _lastStoredSave = raw;
        _saveReadBlocked = false;
        _saveWarning = "";
        return true;
    } catch (e) {
        return _warnSaveOnce("Не удалось сохранить игру в браузере. Скопируйте сохранение в настройках.");
    }
}

function saveGame() {
    return _writeProfile();
}

function saveGameIfCurrent() {
    return !game.gameOver && saveGame();
}

function _blockDamagedSave(error) {
    console.error("Ошибка загрузки:", error);
    _saveReadBlocked = true;
    _warnSaveOnce("Не удалось прочитать сохранение. Запись остановлена. Проверьте доступ к хранилищу и перезагрузите страницу или импортируйте копию.");
}

function loadGame() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        // Заполненное хранилище не должно мешать чтению уже записанной игры.
        if (raw !== null) {
            const data = JSON.parse(raw);
            if (!Number.isInteger(data?.realmIndex) || !REALMS[data.realmIndex]) throw new Error("Повреждён профиль.");
            _lastStoredSave = raw;
            _saveReadBlocked = false;
            return data;
        }
        _lastStoredSave = null;
        if (localStorage.getItem(SAVE_MIGRATION_KEY) !== "1") {
            // Новый единый интерфейс принимает прежний профиль один раз, не изменяя исходную копию.
            for (const key of ["cultivation_game_save_v2", "cultivation_game_save"]) {
                const previous = localStorage.getItem(key);
                if (!previous) continue;
                let data;
                try {
                    data = JSON.parse(previous);
                    _validateImportedSave(data);
                }
                catch { continue; }
                try {
                    localStorage.setItem(SAVE_KEY, previous);
                    _lastStoredSave = previous;
                    localStorage.setItem(SAVE_MIGRATION_KEY, "1");
                } catch {
                    _saveWarning = "Удалось прочитать прежнюю игру, но не сохранить её в браузере. Скопируйте сохранение в настройках.";
                }
                return data;
            }
        }
        _saveReadBlocked = false;
        return null;
    } catch (e) {
        _blockDamagedSave(e);
        return null;
    }
}

function hasSave() {
    return loadGame() !== null;
}

function deleteSave() {
    try {
        localStorage.setItem(SAVE_MIGRATION_KEY, "1");
        localStorage.removeItem(SAVE_KEY);
        _lastStoredSave = null;
        _saveReadBlocked = false;
        _saveWarning = "";
        return true;
    } catch {
        addLog("Не удалось удалить сохранение из хранилища браузера.", "danger");
        return false;
    }
}

function applyLoadedState(data) {
    if (!data) return false;

    // Импорт заменяет текущую жизнь: не переносить мутации глобальных техник
    // из предыдущего сейва. Техники загруженной секты зарегистрируем ниже.
    for (const tech of new Set([...TECHNIQUES, ...Object.values(SECT_TECHNIQUES)])) {
        if (TECHNIQUES_ORIGINAL_TIERS[tech.id]) tech.tier = TECHNIQUES_ORIGINAL_TIERS[tech.id];
        if (TECHNIQUES_ORIGINAL_NAMES[tech.id]) tech.name = TECHNIQUES_ORIGINAL_NAMES[tech.id];
        if (TECHNIQUES_ORIGINAL_DESCRIPTIONS[tech.id]) tech.description = TECHNIQUES_ORIGINAL_DESCRIPTIONS[tech.id];
    }
    for (let i = TECHNIQUES.length - 1; i >= 0; i--) {
        if (TECHNIQUES[i].source === "sect") TECHNIQUES.splice(i, 1);
    }

    game.name = data.name || "Культиватор";
    game.qi = data.qi || 0;
    game.daoProgress = data.daoProgress || 0;
    game.daoLevel = data.daoLevel || 0;
    game.daoMemoryRecords = { ...data.daoMemoryRecords };
    game.bodyLegacy = data.bodyLegacy ? { ...data.bodyLegacy } : null;
    game.realmIndex = data.realmIndex || 0;
    game._maxRealmThisLife = Math.max(game.realmIndex, Number.isFinite(data._maxRealmThisLife) ? data._maxRealmThisLife : 0);
    game._startingRealmThisLife = Number.isInteger(data._startingRealmThisLife) && data._startingRealmThisLife >= 0
        && data._startingRealmThisLife < REALMS.length ? data._startingRealmThisLife : 0;
    game.subLevel = data.subLevel || 1;
    game.years = data.years ?? 16;
    game.birthYear = data.birthYear || 0;
    game.strength = data.strength || 1;
    game.spirit = data.spirit || 1;
    game.luck = data.luck || 1;
    game.stones = data.stones || 0;
    game.pills = data.pills || 0;
    game.daoEssence = data.daoEssence || 0;
    game.artifactDust = data.artifactDust || 0;
    game.refinedPills = data.refinedPills || 0;
    game.spiritualPills = data.spiritualPills || 0;
    game.heavenlyPills = data.heavenlyPills || 0;
    // Миграция: конвертировать старые пилюли (pillsUsedThisLife больше не нужен)
    game.enhanceFailstacks = data.enhanceFailstacks || 0;
    game.daoScrolls = data.daoScrolls || 0;
    game.scrollFailstacksApplied = data.scrollFailstacksApplied || 0;
    game.gameOver = data.gameOver || false;
    game.flags = { ...data.flags };
    // Письма старой версии больше не требуют решения или оплаты.
    delete game.flags.discipleTrainingOffer;
    delete game.flags.discipleTrainingDecision;
    game.techniques = data.techniques || [];
    game.techLevels = data.techLevels || {};
    // Пустой массив означает осознанно снятые техники; только отсутствующее
    // поле требует миграции. Лимит старого сейва рассчитаем после prestige.
    if (Array.isArray(data.equippedTechniques)) {
        game.equippedTechniques = data.equippedTechniques.filter(tid => game.techniques.includes(tid));
    } else {
        game.equippedTechniques = [];
    }
    game.spiritualRoot = data.spiritualRoot || null;
    if (game.spiritualRoot) {
        const root = SPIRITUAL_ROOTS.find(r => r.id === game.spiritualRoot.id);
        if (root) {
            game.spiritualRoot.name = root.name;
            game.spiritualRoot.description = root.description;
        }
    }
    game.milestones = data.milestones || [];
    // Миграция переименованных milestone ID
    const _milestoneRenames = {
        "ten_meditations": "five_breakthroughs",
        "hundred_med": "ten_breakthroughs"
    };
    for (const [oldId, newId] of Object.entries(_milestoneRenames)) {
        const replaceIn = (arr) => {
            const idx = arr.indexOf(oldId);
            if (idx !== -1) {
                if (!arr.includes(newId)) arr[idx] = newId;
                else arr.splice(idx, 1);
            }
        };
        replaceIn(game.milestones);
    }
    game.totalMeditations = data.totalMeditations || 0;
    game.meditationYears = data.meditationYears || 0;
    game.totalBreakthroughs = data.totalBreakthroughs || 0;
    game.worldEvent = data.worldEvent || null;
    if (game.worldEvent && game.worldEvent.id === "secret_realm") {
        const eventDefinition = WORLD_EVENTS.find(event => event.id === "secret_realm");
        game.worldEvent.name = eventDefinition.name;
        game.worldEvent.modifiers = { ...eventDefinition.modifiers };
    }
    if (game.worldEvent && game.years >= game.worldEvent.startYear + game.worldEvent.duration) {
        game.worldEvent = null;
    }
    game.lastWorldEventYear = data.lastWorldEventYear || 0;
    game.currentActivity = data.currentActivity || "meditation";
    game.activityXP = data.activityXP || { strength: 0, spirit: 0, luck: 0 };
    game.techXP = data.techXP || {};
    game._pendingInsightXP = data._pendingInsightXP || null;
    game._insightTicksLeft = data._insightTicksLeft || 0;
    game.sect = data.sect || null;
    game.jadeMeditationTicks = game.sect?.id === "jade_purity" && Number.isSafeInteger(data.jadeMeditationTicks)
        ? Math.max(0, Math.min(data.jadeMeditationTicks, game.getJadePreparation().maxTicks)) : 0;
    // Миграция: старый sectMission (одиночный) → sectMissions (массив)
    if (data.sectMission && !data.sectMissions) {
        game.sectMissions = [data.sectMission];
    } else {
        game.sectMissions = Array.isArray(data.sectMissions) ? data.sectMissions : [];
    }
    game.sectMissions = game.sectMissions.map(mission => mission || { cooldown: 1 });
    // Дополнить до 3 слотов если их меньше (миграция или старое сохранение)
    if (game.sect && game.sectMissions.length > 0 && game.sectMissions.length < 3) {
        while (game.sectMissions.length < 3) {
            game.sectMissions.push({ cooldown: 1 });
        }
    }
    game.sectMissionTimer = data.sectMissionTimer || 0;
    game.disciplesState = data.disciplesState || null;
    game.startingTechniqueId = data.startingTechniqueId || "basic_breathing";
    game.practicePlan = data.practicePlan || null;
    game._autoAscendEnabled = data._autoAscendEnabled !== false;
    game._autoExpeditionEnabled = data._autoExpeditionEnabled !== false;
    game._autoRefineEnabled = data._autoRefineEnabled !== false;
    game.expedition = data.expedition || null;
    game._insightUses = data._insightUses || 0;
    game.ascendedLocations = data.ascendedLocations || {};
    game.expeditionCompletions = data.expeditionCompletions || {};
    game.lastExpeditionReward = data.lastExpeditionReward || null;
    if (game.expedition) game.expedition.mode ??= "regular";
    game._lastExpeditionId = game.expedition?.locationId ?? data._lastExpeditionId ?? null;
    game._lastExpeditionMode = game.expedition?.mode ?? data._lastExpeditionMode ?? "regular";
    game.adventureRumors = data.adventureRumors || [];
    game.activeAdventures = data.activeAdventures || [];
    game.completedAdventures = data.completedAdventures || [];
    game.adventureDiscovery = data.adventureDiscovery || {
        poolKey: "", waitYears: 0,
        lastCompleteYear: data.lastAdventureReward ? data.lastAdventureReward.year : null
    };
    game._yearsSinceAdventure = 0;
    game._lastAdventureCompleteYear = game.adventureDiscovery.lastCompleteYear || 0;
    game.lastAdventureReward = data.lastAdventureReward || null;
    game.artifacts = data.artifacts || [];
    game.equippedArtifacts = data.equippedArtifacts || { weapon: null, armor: null, accessory: null, treasure: null };
    game.formations = data.formations || {};
    game.selectedFormations = data.selectedFormations || [];
    game.prestige = data.prestige || { karma: 0, karmaSpent: 0, totalRebirths: 0, permanentMilestones: [], karmaUpgrades: {}, lastBody: "peasant", bodyAscensions: {}, worldAge: 0, daoLevels: {}, unlockedFormations: [] };
    game.prestige.lifetimeBreakthroughs = Math.max(game.totalBreakthroughs,
        Number.isSafeInteger(game.prestige.lifetimeBreakthroughs) ? game.prestige.lifetimeBreakthroughs : 0);
    // В прежнем профиле известны только успешные походы текущей жизни.
    // Они уже входят в новый общий счётчик, поэтому второй раз их не прибавляем.
    game.prestige.expeditionsCompleted ??= LOCATIONS.reduce((sum, loc) =>
        sum + (game.expeditionCompletions[loc.id] || 0), 0);
    game.prestige.karma ??= 0;
    game.prestige.totalRebirths ??= 0;
    game.prestige.karmaUpgrades ||= {};
    game.prestige.permanentMilestones ||= [];
    game.pendingRebirth = data.pendingRebirth || null;
    game.prestige.qualifiedRebirths ??= 0;
    game.prestige.previousLife ??= null;
    game.prestige.firstAscension ??= null;
    game.prestige.lastNineSunsYear ??= null;
    game.prestige.bodyLives ||= {};
    game.prestige.hiddenTechMemory ||= {};
    game.prestige.moonArmorPriority ??= false;
    // Миграция переименованных milestone ID в permanentMilestones
    if (game.prestige.permanentMilestones) {
        for (const [oldId, newId] of Object.entries(_milestoneRenames)) {
            const idx = game.prestige.permanentMilestones.indexOf(oldId);
            if (idx !== -1) {
                if (!game.prestige.permanentMilestones.includes(newId)) {
                    game.prestige.permanentMilestones[idx] = newId;
                } else {
                    game.prestige.permanentMilestones.splice(idx, 1);
                }
            }
        }
    }
    // Миграция v9→v10: формации из prestige в game (перманентные → за жизнь)
    if (data.version < 10 && game.prestige.formations) {
        // Старые перманентные формации убираются — камни уже потрачены
        delete game.prestige.formations;
    }
    // Миграция worldAge: старые сейвы без worldAge
    if (game.prestige.worldAge === undefined) game.prestige.worldAge = 0;
    // Миграция bodyAscensions: старые сейвы
    if (!game.prestige.bodyAscensions) game.prestige.bodyAscensions = {};
    // Не реконструируем расходы по ценам: это завышало заработанную карму.
    if (!Number.isFinite(game.prestige.karmaSpent) || game.prestige.karmaSpent < 0) {
        game.prestige.karmaSpent = 0;
    }
    // Миграция v11→v12: дао уровни и формации
    if (!game.prestige.daoLevels) game.prestige.daoLevels = {};
    if (!game.prestige.unlockedFormations) game.prestige.unlockedFormations = [];
    if (!game.prestige.heavenlyStats) game.prestige.heavenlyStats = {};
    game._minRootTier = data._minRootTier || null;
    // Миграция артефактов: старые сейвы с level/maxLevel → enhance, transcend
    for (const art of game.artifacts) {
        art.enhance ??= 0;
        art.investedEssence ??= 0;
        art.investedDust ??= 0;
        art.transcend ??= 0;
    }
    for (const slot of ARTIFACT_SLOTS) {
        const art = game.equippedArtifacts[slot];
        if (art && art.enhance === undefined) {
            art.enhance = 0;
            art.investedEssence = 0;
            art.investedDust = 0;
        }
        if (art && art.transcend === undefined) art.transcend = 0;
    }
    // Связать equippedArtifacts с объектами из artifacts (JSON.parse создаёт копии)
    for (const slot of ARTIFACT_SLOTS) {
        const eq = game.equippedArtifacts[slot];
        if (eq) {
            const real = game.artifacts.find(a => a.id === eq.id);
            if (real) {
                game.equippedArtifacts[slot] = real;
            } else {
                game.equippedArtifacts[slot] = null;
            }
        }
    }
    // Миграция: убрать техники сект, в которых игрок не состоит (старые сейвы до правки leaveSect)
    const currentSectId = game.sect ? game.sect.id : null;
    for (const sect of SECTS) {
        if (sect.id === currentSectId) continue; // текущая секта — не трогать
        const sectTechIds = [];
        if (sect.technique && SECT_TECHNIQUES[sect.technique]) sectTechIds.push(SECT_TECHNIQUES[sect.technique].id);
        if (sect.advancedTechnique && SECT_TECHNIQUES[sect.advancedTechnique]) sectTechIds.push(SECT_TECHNIQUES[sect.advancedTechnique].id);
        for (const tid of sectTechIds) {
            const idx = game.techniques.indexOf(tid);
            if (idx !== -1) game.techniques.splice(idx, 1);
            const eqIdx = game.equippedTechniques.indexOf(tid);
            if (eqIdx !== -1) game.equippedTechniques.splice(eqIdx, 1);
        }
    }

    // Миграция v12→v13: синхронизация sect.rank с реальным рангом
    if (game.sect && typeof game.getSectRankIndex === "function") {
        const realRank = game.getSectRankIndex();
        game.rememberMoonLeadership?.(realRank);
        if (game.sect.rank !== realRank) {
            game.sect.rank = realRank;
        }
    }
    // Миграция v12→v13: восстановить ascendedLocations из completedAdventures
    if (game.completedAdventures) {
        const ascendMap = {
            ascend_spirit_forest: ["spirit_forest", 1],
            ascend_beast_cave: ["beast_cave", 1],
            ascend_forgotten_ruins: ["forgotten_ruins", 1],
            ascend_heavenly_auction: ["heavenly_auction", 1],
            ascend_demon_abyss: ["demon_abyss", 1],
            ascend_immortal_palace: ["immortal_palace", 1],
            ascend2_spirit_forest: ["spirit_forest", 2],
            ascend2_beast_cave: ["beast_cave", 2],
            ascend2_forgotten_ruins: ["forgotten_ruins", 2],
        };
        if (!game.ascendedLocations) game.ascendedLocations = {};
        for (const [advId, [locId, tier]] of Object.entries(ascendMap)) {
            if (game.completedAdventures.includes(advId)) {
                if ((game.ascendedLocations[locId] || 0) < tier) {
                    game.ascendedLocations[locId] = tier;
                }
            }
        }
    }

    // Миграция: добавить техники сект в глобальный массив TECHNIQUES
    if (game.sect) {
        const sect = SECTS.find(s => s.id === game.sect.id);
        if (sect) {
            // Базовая техника секты
            const baseTech = SECT_TECHNIQUES[sect.technique];
            if (baseTech && !TECHNIQUES.find(t => t.id === baseTech.id)) {
                TECHNIQUES.push(baseTech);
            }
            // Продвинутая техника (если ранг >= core и техника не выдана)
            if (sect.advancedTechnique && game.sect.rank >= 2) {
                const advTech = SECT_TECHNIQUES[sect.advancedTechnique];
                if (advTech) {
                    if (!TECHNIQUES.find(t => t.id === advTech.id)) {
                        TECHNIQUES.push(advTech);
                    }
                    if (!game.techniques.includes(advTech.id)) {
                        game.techniques.push(advTech.id);
                        // Сохранить существующий уровень если есть
                        if (!game.techLevels[advTech.id]) game.techLevels[advTech.id] = 1;
                    }
                }
            }
        }
    }

    // Техники секты добавляются динамически, поэтому их тиры восстанавливаем
    // только после регистрации. Отсутствующая карта означает исходные тиры.
    game._restoreAscendedTiers(data.techAscendedTiers || {});
    if (!Array.isArray(data.equippedTechniques)) {
        game.equippedTechniques = game.techniques.slice(0, game.getMaxTechSlots());
    }
    _restoreLogEntries(data.logEntries || []);
    game._checkMilestone(SEASONED_TRAVELER);
    game.ensureExpeditionRewardSnapshot();
    if (game.expedition) {
        // Сохранения до автопрактики оставляли в походе медитацию на паузе.
        // Выбранную в старой версии тренировку не переопределяем.
        game.expedition.autoPractice ??= game.currentActivity === "meditation";
        game.syncExpeditionPractice();
    }

    // Старый оплаченный опыт выдаётся после восстановления всех техник и тиров.
    // Новые покупки начисляют XP сразу; сохранённая очередь остаётся миграцией.
    if (typeof game._flushPendingInsightXP === "function") game._flushPendingInsightXP();
    if (typeof game._restoreDiscipleState === "function") game._restoreDiscipleState(game.disciplesState);
    game.syncEarnedDepths();
    game.resumeSectCrisis();
    if (typeof game._restorePauseState === "function") game._restorePauseState(data);

    return true;
}

// === ХРОНИКИ: сохранение/загрузка ===

function _getLogEntries() {
    const log = document.getElementById("event-log");
    if (!log || !log.children) return [];
    const entries = [];
    const children = log.children;
    const start = Math.max(0, children.length - 50);
    for (let i = start; i < children.length; i++) {
        const el = children[i];
        entries.push({
            text: el.dataset.text || el.textContent,
            type: el.className.split(/\s+/).find(name => name.startsWith("log-") && name !== "log-entry")?.slice(4) || "system",
            worldYear: el.dataset.worldYear || "",
            charAge: el.dataset.charAge || ""
        });
    }
    return entries;
}

function _restoreLogEntries(entries) {
    const log = document.getElementById("event-log");
    if (!log) return;
    log.innerHTML = "";
    for (const e of entries) {
        const el = document.createElement("div");
        el.className = `log-entry log-${e.type}`;
        el.dataset.worldYear = e.worldYear;
        el.dataset.charAge = e.charAge;
        el.dataset.text = e.text;
        el.textContent = `[${_getLogTimeLabel(e)}] ${e.text}`;
        log.appendChild(el);
    }
    if (typeof _scrollLogToBottom === "function") _scrollLogToBottom();
    else log.scrollTop = log.scrollHeight;
}

async function _copySaveText(json, message) {
    try {
        await navigator.clipboard.writeText(json);
        addLog(message, "system");
    } catch {
        // При запуске из файла браузер может не предоставить Clipboard API.
        prompt("Скопируйте текст ниже:", json);
    }
}

function exportSave() {
    return _copySaveText(JSON.stringify(getSaveableState()), "Сохранение скопировано в буфер обмена.");
}

function exportDetailedSave() {
    const save = getSaveableState();
    // Убрать logEntries — занимает много места и не нужен для анализа
    delete save.logEntries;

    // Добавить computed-данные
    const realm = REALMS[game.realmIndex];
    const root = game.spiritualRoot;
    const rank = game.getCurrentSectRank();
    const nextRank = game.getNextSectRank();
    const sect = game.sect ? SECTS.find(s => s.id === game.sect.id) : null;
    const era = game.getCurrentEra();
    const bodyPerks = game.getActiveBodyPerks();
    const body = REBIRTH_BODIES.find(b => b.id === (game.prestige.lastBody || "peasant"));

    save._computed = {
        // --- Персонаж ---
        characterAge: game.characterAge(),
        maxAge: game.maxAge(),
        realmName: realm ? realm.name : "?",
        subLevelName: SUB_LEVEL_NAMES[game.subLevel - 1],
        rootName: root ? root.name : "нет",
        rootTier: root ? root.tier : "нет",
        rootElements: root && root.elements ? root.elements : [],
        rootQiMultiplier: root ? root.qiMultiplier : 1,
        bodyName: body ? body.name : "?",
        bodyId: game.prestige.lastBody || "peasant",

        // --- Ци ---
        qiPerSec: game.qiPerSec(),
        qiNeeded: game.qiNeeded(),
        qiPct: game.qiNeeded() === Infinity ? 0 : Math.round(game.qi / game.qiNeeded() * 10000) / 100,
        spiritMult: game.getSpiritMultiplier(),
        spiritBaseMult: game.getSpiritBaseMultiplier(),
        meditationMult: game.getMeditationBoostMultiplier(),
        strengthMult: game.getStrengthMultiplier(),
        qiMultiplier: game.getQiMultiplier(),
        techQiMult: game.getTechQiMultiplier(),
        karmaQiMult: game.getKarmaQiMultiplier(),
        elementalMult: game.getElementalMultiplier(),
        formationQiMult: 1 + game.getFormationBonus("qi"),
        artifactQiMult: 1 + game.getArtifactBonus("qi") * 0.01,
        sectQiMult: 1 + game.getSectBonus("qi"),

        // --- Бой ---
        combatPower: game.getCombatPower(),
        artifactStrength: game.getArtifactBonus("strength"),
        artifactCombatPower: game.getArtifactBonus("combatPower"),
        techCombatMult: 1 + game.getTechBonus("combatPower"),
        sectCombatMult: 1 + game.getSectBonus("combatPower"),

        // --- Дао ---
        daoProgress: game.daoProgress || 0,
        daoLevel: game.daoLevel || 0,
        daoNeeded: typeof game.daoNeeded === "function" ? game.daoNeeded() : 0,
        daoPct: typeof game.daoNeeded === "function" && game.daoNeeded() > 0 ? Math.round((game.daoProgress || 0) / game.daoNeeded() * 10000) / 100 : 0,
        daoPath: sect ? (sect.daoPath || "нет") : "нет",
        daoName: sect ? (sect.daoName || "нет") : "нет",
        daoActivity: sect ? (sect.daoActivity || "нет") : "нет",
        daoLevelsAll: game.prestige.daoLevels || {},
        daoMemoryLimit: game.getDaoMemoryLimit(),
        daoTrainingPerYear: game.getDaoTrainingPerYear(),
        jadePreparation: game.getJadePreparation(),
        bodyLegacy: game.bodyLegacy,
        hiddenTechMemory: game.prestige.hiddenTechMemory,
        unlockedFormations: game.prestige.unlockedFormations || [],

        // --- Прорыв ---
        breakthroughChance: Math.round(game.getBreakthroughChance() * 10000) / 100,
        demonChance: Math.round(game.getEffectiveDemonChance() * 10000) / 100,
        techBreakthroughBonus: game.getTechBonus("breakthroughBonus"),
        artifactBreakthroughBonus: game.getArtifactBonus("breakthroughBonus") * 0.01,
        sectBreakthroughBonus: game.getSectBonus("breakthroughBonus"),
        formationBreakthroughBonus: game.getFormationBonus("breakthroughBonus"),
        qiRetention: game.getQiRetention(),

        // --- Статы ---
        statXpPerTick_strength: game.statXpPerTick("strength"),
        statXpPerTick_spirit: game.statXpPerTick("spirit"),
        statXpPerTick_luck: game.statXpPerTick("luck"),
        statXpNeeded_strength: game.statXpNeeded("strength"),
        statXpNeeded_spirit: game.statXpNeeded("spirit"),
        statXpNeeded_luck: game.statXpNeeded("luck"),
        totalLuck: game.luck + game.getFormationBonus("luck") + game.getArtifactBonus("luck"),

        // --- Техники (развёрнутые) ---
        techSlots: `${game.equippedTechniques.length}/${game.getMaxTechSlots()}`,
        techniquesDetail: game.techniques.map(tid => {
            const t = TECHNIQUES.find(x => x.id === tid);
            if (!t) return { id: tid, error: "not found" };
            return {
                id: tid,
                name: t.name,
                tier: t.tier,
                equipped: game.isTechEquipped(tid),
                level: game.techLevels[tid] || 1,
                maxLevel: t.maxLevel,
                xp: game.techXP[tid] || 0,
                xpNeeded: game.techXpNeeded(tid),
                xpPerTick: game.isTechEquipped(tid) ? game.techXpPerTick(tid) : 0,
                effects: t.effects,
                element: t.element || null
            };
        }),

        // --- Артефакты (развёрнутые) ---
        equippedDetail: Object.entries(game.equippedArtifacts).map(([slot, art]) => {
            if (!art) return { slot, empty: true };
            return {
                slot,
                name: art.name,
                tier: art.tier,
                enhance: art.enhance || 0,
                transcend: art.transcend || 0,
                effects: art.effects,
                enhanceMult: Math.pow(1.2, art.enhance || 0) * (typeof TRANSCEND_MULTS !== "undefined" ? (TRANSCEND_MULTS[art.transcend || 0] || 1) : 1)
            };
        }),

        // --- Формации (активные) ---
        activeFormations: (game.selectedFormations || []).map(fid => {
            const f = CULT_FORMATIONS.find(x => x.id === fid);
            if (!f) return { id: fid, error: "not found" };
            const level = game.formations[fid] || 0;
            const daoCap = f.sect ? (game.daoLevel || 0) : f.maxLevel;
            return {
                id: fid,
                name: f.name,
                effectKey: f.effectKey,
                level: level,
                maxLevel: f.maxLevel,
                daoCap: daoCap,
                effectiveMax: Math.min(f.maxLevel, daoCap),
                sect: f.sect || null,
                totalBonus: level * f.effectPerLevel
            };
        }),

        // --- Секта ---
        sectName: sect ? sect.name : "нет",
        sectRankName: rank ? rank.name : "нет",
        sectRankMult: rank ? rank.bonusMult : 0,
        sectContribution: game.sect ? game.sect.contribution : 0,
        sectNextRank: nextRank ? { name: nextRank.name, contribution: nextRank.contribution } : null,
        sectTechniqueElementMatch: !!(sect && sect.element && root?.elements?.includes(sect.element)),

        // --- Эпоха и мир ---
        eraName: era ? era.name : "?",
        eraQiMult: era ? era.qiMultiplier : 1,
        eraDangerWeight: era ? era.dangerWeight : 1,
        eraRewardWeight: era ? era.rewardWeight : 1,
        worldEventName: game.worldEvent ? game.worldEvent.name : "нет",

        // --- Перки тела ---
        bodyPerks: bodyPerks,

        // --- Скорость ---
        speedMultiplier: game.getSpeedMultiplier(),
        debugSpeed: game.debugSpeed,

        // --- Пейсинг (время до ключевых событий) ---
        pacing: (() => {
            const qps = game.qiPerSec();
            const qiLeft = game.qiNeeded() - game.qi;
            const secsToBreakthrough = qps > 0 && qiLeft > 0 ? Math.ceil(qiLeft / qps) : 0;
            const btChance = game.getBreakthroughChance();
            // Среднее число попыток = 1/chance, каждая попытка = накопить ци заново
            const avgAttempts = btChance > 0 ? Math.ceil(1 / btChance) : Infinity;
            const secsPerAttempt = qps > 0 ? Math.ceil(game.qiNeeded() / qps) : Infinity;

            const statPacing = {};
            for (const stat of ["strength", "spirit", "luck"]) {
                const xpLeft = game.statXpNeeded(stat) - (game.activityXP[stat] || 0);
                const xpTick = game.statXpPerTick(stat);
                statPacing[stat] = {
                    level: game[stat],
                    xpLeft: Math.max(0, Math.round(xpLeft * 100) / 100),
                    secsToNextLevel: xpTick > 0 ? Math.ceil(Math.max(0, xpLeft) / xpTick) : Infinity,
                    secsToNextLevel_passive: xpTick > 0 ? Math.ceil(Math.max(0, xpLeft) / (xpTick * 0.15)) : Infinity
                };
            }

            // Дао пейсинг
            const daoNeeded = typeof game.daoNeeded === "function" ? game.daoNeeded() : 0;
            const daoLeft = Math.max(0, daoNeeded - (game.daoProgress || 0));
            const daoPct = daoNeeded > 0 ? Math.round((game.daoProgress || 0) / daoNeeded * 100) : 0;

            return {
                secsToQiFull: secsToBreakthrough,
                minsToQiFull: Math.round(secsToBreakthrough / 60 * 10) / 10,
                breakthroughChancePct: Math.round(btChance * 100 * 100) / 100,
                avgAttemptsToBreakthrough: avgAttempts,
                avgSecsPerBreakthrough: secsPerAttempt * avgAttempts,
                avgMinsPerBreakthrough: Math.round(secsPerAttempt * avgAttempts / 60 * 10) / 10,
                yearsToMaxAge: game.maxAge() === Infinity ? Infinity : game.maxAge() - game.characterAge(),
                daoPct: daoPct,
                daoLeft: Math.floor(daoLeft),
                daoNeeded: daoNeeded,
                stats: statPacing
            };
        })(),

        // --- Прорыв: провалы по реалмам ---
        breakthroughFails: game.flags.breakthroughFails || {},
        pills: { basic: game.pills, refined: game.refinedPills || 0, spiritual: game.spiritualPills || 0, heavenly: game.heavenlyPills || 0 },
        pillBreakthroughBonus: game.flags._pillBreakthroughBonus || 0,
        heavenlyStats: game.prestige.heavenlyStats || {},

        // --- Доход ресурсов ---
        income: (() => {
            const stonePerYear = game._calcStoneIncome();
            const totalSpeed = game.getSpeedMultiplier() * (game.debugSpeed || 1);
            const yearMs = 5000 / totalSpeed;
            const yearsPerMinute = 60000 / yearMs;
            return {
                stonesPerYear: stonePerYear,
                stonesPerMinute: Math.round(stonePerYear * yearsPerMinute * 10) / 10,
                yearsPerMinuteRealtime: Math.round(yearsPerMinute * 10) / 10,
                expeditionActive: game.expedition ? {
                    location: game.expedition.locationId,
                    mode: game.expedition.mode,
                    reservedSlots: game.expedition.mode === "hunt" ? 1 : 0,
                    cultivationYears: game.expedition.cultivationReward?.duration,
                    timeLeft: Math.max(0, game.getAdjustedExpeditionDuration() - (game.years - game.expedition.startYear))
                } : null
            };
        })(),

        // --- Инвентарь артефактов (все, не только экипированные) ---
        allArtifacts: (game.artifacts || []).map(art => ({
            id: art.id,
            name: art.name,
            slot: art.slot,
            tier: art.tier,
            enhance: art.enhance || 0,
            transcend: art.transcend || 0,
            effects: art.effects,
            equipped: Object.values(game.equippedArtifacts).some(eq => eq && eq.id === art.id)
        })),

        // --- Вознесение царств ---
        expeditionPractice: {
            completedAllLives: SEASONED_TRAVELER.progress(game),
            required: SEASONED_TRAVELER.target,
            unlocked: game.hasExpeditionPractice()
        },
        expeditions: (() => {
            const result = {};
            for (const loc of LOCATIONS) {
                const completions = (game.expeditionCompletions || {})[loc.id] || 0;
                const ascTier = (game.ascendedLocations || {})[loc.id] || 0;
                if (completions > 0 || ascTier > 0) {
                    const nextId = (ascTier === 0 ? "ascend_" : "ascend2_") + loc.id;
                    const hasNext = ascTier < 2 && ADVENTURES.some(adv => adv.id === nextId);
                    const required = hasNext ? game.getLocationAscensionRequirement(loc.id, ascTier + 1) : null;
                    const earned = game.adventureRumors.some(adv => adv.id === nextId)
                        || game.activeAdventures.some(adv => adv.id === nextId);
                    result[loc.id] = {
                        name: game.getLocationName(loc.id),
                        completions: completions,
                        ascendTier: ascTier,
                        entryCostMult: Math.min(3, ascTier + 1),
                        rewardMult: game.getExpeditionRewardMultipliers(loc).ascend,
                        nextAscend: hasNext ? `${completions}/${required}` : ascTier ? "макс" : "нет",
                        trialUnlocked: hasNext && (earned || completions >= required)
                    };
                }
            }
            return result;
        })(),

        // --- Дао скорость ---
        daoSpeedMult: typeof game.getDaoSpeedMultiplier === "function" ? game.getDaoSpeedMultiplier() : 1,

        // --- Усиление медитации (statXpSpeed): отдельный множитель ци, не XP характеристик ---
        statXpSpeedTotal: (() => {
            const form = game.getFormationBonus("statXpSpeed");
            const sect = game.getSectBonus("statXpSpeed");
            const art = game.getArtifactBonus("statXpSpeed") * 0.01;
            const tech = game.getTechBonus("statXpSpeed");
            const karma = ((game.prestige.karmaUpgrades.statSpeed || 0) + (bodyPerks.freeUpgradeLevel || 0)) * 0.05;
            return { formation: form, sect: sect, artifact: art, technique: tech, karma,
                total: form + sect + art + tech + karma, multiplier: game.getMeditationBoostMultiplier() };
        })(),

        // --- Мастерство техник (techXpSpeed) ---
        techXpSpeedTotal: (() => {
            const form = game.getFormationBonus("techXpSpeed");
            const sect = game.getSectBonus("techXpSpeed");
            const art = game.getArtifactBonus("techXpSpeed") * 0.01;
            const tech = game.getTechBonus("techXpSpeed");
            return { formation: form, sect: sect, artifact: art, technique: tech, total: form + sect + art + tech };
        })(),

        // --- Приключения ---
        adventureStats: {
            totalAdventures: game.prestige.totalAdventures || 0,
            completedThisLife: (game.completedAdventures || []).length,
            activeRumors: game.adventureRumors.length,
            activeAdventures: game.activeAdventures.length
        },

        // --- Стоимости (что можно купить прямо сейчас) ---
        costs: (() => {
            const costs = {};
            // Формации
            costs.formations = (game.selectedFormations || []).map(fid => {
                const f = CULT_FORMATIONS.find(x => x.id === fid);
                if (!f) return null;
                const lvl = game.formations[fid] || 0;
                return lvl < f.maxLevel ? { name: f.name, nextLevelCost: game.getFormationUpgradeCost(fid), currentLevel: lvl } : null;
            }).filter(Boolean);
            // Заточка экипированных
            costs.enhance = Object.entries(game.equippedArtifacts).map(([slot, art]) => {
                if (!art) return null;
                const lvl = art.enhance || 0;
                const chance = typeof game.getEnhanceChance === "function" ? Math.round(game.getEnhanceChance(art) * 100) + "%" : "?";
                return { slot, name: art.name, enhance: lvl, nextChance: chance, failstacks: game.enhanceFailstacks };
            }).filter(Boolean);
            // Страховка прорыва
            costs.breakthroughInsurance = 50 + game.realmIndex * 20;
            // Свиток озарения
            costs.insightScroll = typeof game.getInsightCost === "function" ? game.getInsightCost() : "?";
            return costs;
        })(),

        // --- Долголетие ---
        lifespan: (() => {
            const techLifespan = game.getTechBonus("lifespan");
            const artLifespan = game.getArtifactBonus("lifespan") * 0.01;
            return {
                baseMaxAge: REALMS[game.realmIndex] ? REALMS[game.realmIndex].maxAge : "?",
                techBonus: techLifespan,
                artifactBonus: artLifespan,
                totalBonus: techLifespan + artLifespan,
                effectiveMaxAge: game.maxAge()
            };
        })(),

        // --- Удержание ци (разбивка) ---
        qiRetentionBreakdown: (() => {
            const tech = game.getTechBonus("qiRetention");
            const art = game.getArtifactBonus("qiRetention") * 0.01;
            const sect = game.getSectBonus("qiRetention");
            const body = (game.getActiveBodyPerks().retention || 0);
            return { technique: tech, artifact: art, sect: sect, body: body, total: game.getQiRetention() };
        })(),

        // --- Карма ---
        karma: {
            current: game.prestige.karma,
            totalSpent: typeof game._getTotalKarmaSpent === "function" ? game._getTotalKarmaSpent() : 0,
            totalEver: game.prestige.karma + (typeof game._getTotalKarmaSpent === "function" ? game._getTotalKarmaSpent() : 0),
            karmaPreview: typeof game.calculateKarma === "function" ? game.calculateKarma(false) : 0,
            karmaPreviewNatural: typeof game.calculateKarma === "function" ? game.calculateKarma(true) : 0,
            upgrades: game.prestige.karmaUpgrades || {},
            bodyAscensions: game.prestige.bodyAscensions || {}
        },

        // --- Экспедиция: опасность ---
        expeditionDanger: (() => {
            if (!game.expedition) return null;
            const loc = LOCATIONS.find(l => l.id === game.expedition.locationId);
            if (!loc) return null;
            const timeLeft = game.getExpeditionTimeLeft();
            const risk = game.getExpeditionRisk(loc, timeLeft);
            return {
                dangerLevel: game.getEffectiveDangerLevel(loc),
                combatPower: game.getCombatPower(),
                failChancePerYear: risk.annual,
                failChanceRemaining: risk.total,
                duration: game.getAdjustedExpeditionDuration(),
                timeLeft
            };
        })(),

        // --- Мировое событие ---
        worldEventDetail: game.worldEvent ? {
            name: game.worldEvent.name,
            yearsLeft: Math.max(0, (game.worldEvent.startYear + game.worldEvent.duration) - game.years),
            modifiers: game.worldEvent.modifiers
        } : null,

        // --- Элементальный резонанс ---
        elementalResonance: (() => {
            if (!game.spiritualRoot || !game.spiritualRoot.elements || game.spiritualRoot.elements.length === 0) return { count: 0, techs: [] };
            const matching = (game.equippedTechniques || []).filter(tid => {
                const t = TECHNIQUES.find(x => x.id === tid);
                return t && t.element && game.spiritualRoot.elements.includes(t.element);
            }).map(tid => {
                const t = TECHNIQUES.find(x => x.id === tid);
                return { id: tid, name: t.name, element: t.element };
            });
            return { count: matching.length, techs: matching };
        })(),

        // --- Bottleneck (что лимитирует прогресс) ---
        bottleneck: (() => {
            const qps = game.qiPerSec();
            const btChance = game.getBreakthroughChance();
            const age = game.characterAge();
            const maxAge = game.maxAge();
            const qiLeft = game.qiNeeded() - game.qi;
            const secsToFull = qps > 0 ? qiLeft / qps : Infinity;
            const yearsToFull = secsToFull / (5 / game.getSpeedMultiplier());
            const yearsLeft = maxAge === Infinity ? Infinity : maxAge - age;

            const issues = [];
            if (maxAge !== Infinity && yearsToFull > yearsLeft * 0.8) {
                issues.push("LIFESPAN: не хватает лет жизни для накопления ци");
            }
            if (btChance < 0.10) {
                issues.push(`LOW_BREAKTHROUGH: шанс прорыва ${Math.round(btChance*100)}% — нужны бонусы`);
            }
            if (game.getEffectiveDemonChance() > 0.30) {
                issues.push(`HIGH_DEMON: шанс демона ${Math.round(game.getEffectiveDemonChance()*100)}%`);
            }
            if (qps < game.qiNeeded() * 0.001) {
                issues.push("SLOW_QI: очень медленный набор ци относительно требования");
            }
            if (game.realmIndex >= 3 && !game.sect) {
                issues.push("NO_SECT: реалм 3+, но нет секты — нет Пути Дао, прорыв реалма заблокирован");
            }
            if (game.realmIndex >= 3 && game.sect && game.subLevel >= SUB_LEVELS) {
                const daoNeeded = typeof game.daoNeeded === "function" ? game.daoNeeded() : 0;
                const daoPct = daoNeeded > 0 ? (game.daoProgress || 0) / daoNeeded : 0;
                if (daoPct < 0.5) {
                    issues.push(`LOW_DAO: постижение Дао ${Math.round(daoPct*100)}% — нужны экспедиции, тренировки, задания`);
                }
            }
            if (game.realmIndex >= 9 && game.prestige.totalRebirths === 0) {
                issues.push("SHOULD_REBIRTH: реалм 9+, но ни одного перерождения");
            }
            if (issues.length === 0) issues.push("OK: прогресс сбалансирован");
            return issues;
        })(),

        // --- Достижения (развёрнутые) ---
        milestonesDetail: (() => {
            const tierCounts = {};
            const catCounts = {};
            const achieved = [];
            const locked = [];

            for (const m of MILESTONES) {
                const t = m.tier || "bronze";
                const c = m.category || "cultivation";
                if (!tierCounts[t]) tierCounts[t] = { done: 0, total: 0 };
                if (!catCounts[c]) catCounts[c] = { done: 0, total: 0 };
                tierCounts[t].total++;
                catCounts[c].total++;

                if (game.milestones.includes(m.id)) {
                    tierCounts[t].done++;
                    catCounts[c].done++;
                    achieved.push({ id: m.id, name: m.name, tier: t, category: c });
                } else {
                    const description = m.unlock ? `${m.description} · ${m.progress(game)}/${m.target}. ${m.unlock}` : m.description;
                    locked.push({ id: m.id, name: m.name, tier: t, category: c, description });
                }
            }

            return {
                total: MILESTONES.length,
                achieved: achieved.length,
                byTier: tierCounts,
                byCategory: catCounts,
                achievedList: achieved,
                lockedList: locked
            };
        })()
    };

    return _copySaveText(JSON.stringify(save, null, 2), "Подробный отчёт скопирован в буфер обмена.");
}

// Не требуем новых полей от старых версий, но проверяем форму переданных данных
// до миграций, регистрации техник секты и смены таймеров.
function _validateImportedSave(data) {
    const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
    const text = value => typeof value === "string";
    const id = value => text(value) && /^[a-zA-Z0-9_-]+$/.test(value);
    const count = value => Number.isSafeInteger(value) && value >= 0;
    const amount = value => Number.isFinite(value) && value >= 0;
    const list = (items, valid) => Array.isArray(items) && items.every(valid);
    const map = (obj, valid) => record(obj) && Object.values(obj).every(valid);
    const check = (valid, field) => {
        if (!valid) throw new Error(`Некорректное поле «${field}».`);
    };
    check(record(data) && count(data.realmIndex) && data.realmIndex < REALMS.length, "realmIndex");
    check(text(data.name) && data.name.trim().length > 0, "name");
    check(count(data.years), "years");
    check(count(data.birthYear) && data.birthYear <= data.years, "birthYear");
    check(amount(data.stones), "stones");
    check(count(data.subLevel) && data.subLevel >= 1 && data.subLevel <= SUB_LEVEL_NAMES.length, "subLevel");
    for (const key of ["totalBreakthroughs", "daoLevel", "totalMeditations", "meditationYears"]) {
        if (key in data) check(count(data[key]), key);
    }
    for (const key of ["qi", "daoProgress", "strength", "spirit", "luck", "pills", "daoEssence",
        "artifactDust", "refinedPills", "spiritualPills", "heavenlyPills", "daoScrolls", "enhanceFailstacks"]) {
        if (key in data) check(amount(data[key]), key);
    }
    for (const key of ["gameOver", "paused", "_autoAscendEnabled", "_autoExpeditionEnabled", "_autoRefineEnabled"]) {
        if (key in data) check(typeof data[key] === "boolean", key);
    }
    for (const key of ["techniques", "equippedTechniques", "milestones", "completedAdventures", "selectedFormations"]) {
        if (key in data) check(list(data[key], id), key);
    }
    for (const key of ["flags", "prestige", "equippedArtifacts", "spiritualRoot", "sect", "expedition", "worldEvent",
        "pendingRebirth", "disciplesState", "adventureDiscovery", "practicePlan", "pausedTimerProgress"]) {
        if (data[key] != null) check(record(data[key]), key);
    }
    if (data.expeditionCompletions != null) {
        check(map(data.expeditionCompletions, count)
            && count(Object.values(data.expeditionCompletions).reduce((sum, n) => sum + n, 0)), "expeditionCompletions");
    }
    for (const key of ["activityXP", "techLevels", "techXP", "formations", "_pendingInsightXP"]) {
        if (data[key] != null) check(map(data[key], amount), key);
    }
    if ("adventureRumors" in data) check(list(data.adventureRumors, item => record(item)
        && text(item.id) && count(item.appearedYear)), "adventureRumors");
    if ("activeAdventures" in data) check(list(data.activeAdventures, item => record(item)
        && count(item.currentStep) && ADVENTURES.some(adv => adv.id === item.id && adv.steps[item.currentStep])
        && record(item.flags) && Array.isArray(item.completedSteps)
        && count(item.stepStartYear) && amount(item.stepDuration) && typeof item.awaitingChoice === "boolean")
        && data.activeAdventures.length <= 1, "activeAdventures");
    if (data.sect) check(SECTS.some(sect => sect.id === data.sect.id) && amount(data.sect.contribution), "sect");
    if (data.spiritualRoot) check(amount(data.spiritualRoot.qiMultiplier) && list(data.spiritualRoot.elements, text), "spiritualRoot");
    if (data.worldEvent) check(count(data.worldEvent.startYear) && amount(data.worldEvent.duration)
        && map(data.worldEvent.modifiers, Number.isFinite), "worldEvent");
    if ("currentActivity" in data) check(["meditation", "body", "dao", "fate"].includes(data.currentActivity), "currentActivity");
    if (data.practicePlan) check(typeof data.practicePlan.enabled === "boolean"
        && ["strength", "spirit", "luck"].includes(data.practicePlan.stat)
        && count(data.practicePlan.target) && data.practicePlan.target >= 1 && data.practicePlan.target <= 10000, "practicePlan");
    const validMode = (mode, loc) => mode === "regular" || (mode === "hunt" && loc === CRIMSON_HUNT.locationId);
    if ("_lastExpeditionMode" in data) check(validMode(data._lastExpeditionMode, data._lastExpeditionId), "_lastExpeditionMode");
    if (data.expedition) {
        const trip = data.expedition;
        if ("entry" in trip) check(record(trip.entry) && count(trip.entry.cost)
            && count(trip.entry.credit) && trip.entry.credit <= 30, "expedition.entry");
        check(LOCATIONS.some(loc => loc.id === trip.locationId) && count(trip.startYear)
            && (!("mode" in trip) || validMode(trip.mode, trip.locationId))
            && (!("travelDuration" in trip) || (count(trip.travelDuration) && trip.travelDuration >= 10))
            && (!("autoPractice" in trip) || typeof trip.autoPractice === "boolean"), "expedition");
        // Орден нужен при отправлении. Позже герой вправе уйти в другую школу.
        if (trip.mode === "hunt") {
            check(trip.travelDuration > 10 && trip.travelDuration <= CRIMSON_HUNT.duration
                && count(trip.huntDepth) && trip.huntDepth <= 2
                && (data.artifacts?.length ?? 0) < ARTIFACT_MAX_INVENTORY, "expedition.hunt");
        }
    }
    if (data.sectMissions) check(list(data.sectMissions, item => item === null || record(item)), "sectMissions");
    if (data.artifacts) check(list(data.artifacts, art => record(art) && id(art.id) && text(art.name) && !art.name.includes("<")
        && ARTIFACT_SLOTS.includes(art.slot) && Object.hasOwn(ARTIFACT_TIERS, art.tier) && map(art.effects, Number.isFinite)
        && Object.keys(art.effects).every(id)
        && ["enhance", "transcend", "investedEssence", "investedDust"].every(key => !(key in art) || amount(art[key]))), "artifacts");
    if (data.artifacts) check(new Set(data.artifacts.map(art => art.id)).size === data.artifacts.length, "artifacts.id");
    if (data.logEntries) check(list(data.logEntries, entry => record(entry) && text(entry.text)), "logEntries");
    if (data.ascendedLocations) check(map(data.ascendedLocations, tier => count(tier) && tier <= 2), "ascendedLocations");
    if (data.techAscendedTiers) check(map(data.techAscendedTiers, tier => text(tier) && Object.hasOwn(TIER_ORDER, tier)), "techAscendedTiers");
    const prestige = data.prestige || {};
    const flags = data.flags || {};
    const canRemember = key => id(key) && TECHNIQUES.some(t => t.id === key && !["sect", "body"].includes(t.source));
    const legacy = data.bodyLegacy;
    if (legacy != null) {
        check(record(legacy), "bodyLegacy");
        const keys = Object.keys(legacy);
        // Остаток после использования одноразового дара — пустой объект.
        check(!keys.length || (keys.length === 1 && (
            (count(legacy.combatPower) && legacy.combatPower > 0 && legacy.combatPower <= 20)
            || canRemember(legacy.familiarId) || legacy.recommendation === true
            || legacy.firstFormation === true || legacy.travelCredit === 30
        )) || (keys.length === 2 && canRemember(legacy.trainingId) && count(legacy.trainingTarget)
            && legacy.trainingTarget >= 2 && legacy.trainingTarget <= HIDDEN_TRAINING_LIMIT), "bodyLegacy");
    }
    if (data.sect && "recommended" in data.sect) check(data.sect.recommended === true && !legacy?.recommendation, "sect.recommended");
    if (data.pendingRebirth) {
        const pending = data.pendingRebirth;
        if ("armorFirst" in pending) check(typeof pending.armorFirst === "boolean", "pendingRebirth.armorFirst");
        if ("legacyTechniqueId" in pending) check(canRemember(pending.legacyTechniqueId)
            && data.techniques?.includes(pending.legacyTechniqueId)
            && data.techLevels?.[pending.legacyTechniqueId] >= 2, "pendingRebirth.legacyTechniqueId");
    }
    if (flags.abyssDemonChoice != null) {
        check(["pending", "suppressed", "accepted"].includes(flags.abyssDemonChoice), "flags.abyssDemonChoice");
        if (flags.abyssDemonChoice === "pending") {
            check(data.paused === true && flags.demonFailsafeUsed === true && data.sect?.id === "abyss_cult"
                && data.realmIndex >= 3 && !data.gameOver && !data.pendingRebirth && data.spiritualRoot
                && typeof flags.abyssResume === "boolean", "flags.abyssDemonChoice.pending");
        }
    }
    if ("abyssResume" in flags) check(flags.abyssDemonChoice === "pending" && typeof flags.abyssResume === "boolean", "flags.abyssResume");
    if ("daoMemoryRecords" in data) check(map(data.daoMemoryRecords, count)
        && Object.keys(data.daoMemoryRecords).every(key => SECTS.some(sect => sect.id === key)), "daoMemoryRecords");
    if ("jadeMeditationTicks" in data) check(count(data.jadeMeditationTicks)
        && data.jadeMeditationTicks <= game.getJadePreparation().maxTicks
        && (!data.jadeMeditationTicks || data.sect?.id === "jade_purity"), "jadeMeditationTicks");
    const techMap = (obj, valid) => map(obj, valid) && Object.keys(obj).every(key => Object.hasOwn(TECHNIQUES_ORIGINAL_NAMES, key));
    if ("hiddenTraining" in flags) check(techMap(flags.hiddenTraining, v => amount(v) && v <= HIDDEN_TRAINING_LIMIT - 1), "flags.hiddenTraining");
    if ("hiddenMemorySpent" in flags) check(techMap(flags.hiddenMemorySpent, v => v === true), "flags.hiddenMemorySpent");
    if ("hiddenTechMemory" in prestige) check(techMap(prestige.hiddenTechMemory, v => count(v) && v >= 2 && v <= HIDDEN_TRAINING_LIMIT), "prestige.hiddenTechMemory");
    if ("moonArmorPriority" in prestige) check(typeof prestige.moonArmorPriority === "boolean", "prestige.moonArmorPriority");
    if (prestige.previousLife != null) {
        const memory = prestige.previousLife;
        check(record(memory) && count(memory.year) && memory.year <= data.birthYear
            && id(memory.trace) && Object.hasOwn(LIFE_TRACES, memory.trace), "prestige.previousLife");
    }
    if (prestige.firstAscension != null) {
        const ending = prestige.firstAscension;
        check(record(ending) && count(ending.year) && ending.year <= data.years && count(ending.life)
            && ending.life > 0 && text(ending.keepsake) && ending.keepsake.length <= 512, "prestige.firstAscension");
    }
    if (prestige.lastNineSunsYear != null) check(count(prestige.lastNineSunsYear)
        && prestige.lastNineSunsYear <= data.years, "prestige.lastNineSunsYear");
    if (data.lastAdventureReward?.ending != null) check(text(data.lastAdventureReward.ending), "lastAdventureReward.ending");
    for (const key of ["karma", "karmaSpent", "totalRebirths", "qualifiedRebirths", "totalAdventures", "worldAge", "lifetimeBreakthroughs", "expeditionsCompleted"]) {
        if (key in prestige) check(count(prestige[key]), key);
    }
    for (const key of ["permanentMilestones", "unlockedFormations"]) {
        if (key in prestige) check(list(prestige[key], id), key);
    }
    for (const key of ["karmaUpgrades", "bodyAscensions", "bodyLives", "daoLevels", "heavenlyStats"]) {
        if (key in prestige) check(map(prestige[key], count), key);
    }
}

function _activateProfile(data, importing = false) {
    _validateImportedSave(data);
    const previous = {...game};
    const oldTimers = [game.tickTimer, game.yearTimer, game.eventTimer, autoSaveTimer];
    const techniques = [...TECHNIQUES];
    const definitions = [...new Set([...techniques, ...Object.values(SECT_TECHNIQUES)])]
        .map(tech => [tech, {name:tech.name, tier:tech.tier, description:tech.description}]);
    const log = document.getElementById("event-log");
    const entries = Array.from(log?.children || []);
    const modals = ["root-modal", "rebirth-modal"].map(id => document.getElementById(id))
        .filter(Boolean).map(el => [el, el.classList.contains("active")]);

    // Вся загрузка синхронная. До успешной записи старые таймеры остаются
    // зарегистрированными, но stop() и start() работают только с новыми.
    game.tickTimer = game.yearTimer = game.eventTimer = autoSaveTimer = null;
    _importInProgress = true;
    _deferredSave = false;
    try {
        applyLoadedState(data);
        resumeLoadedGame(previous._paused);
        _importInProgress = false;
        if (importing) {
            if (!_writeProfile(true)) throw new Error("Не удалось записать сохранение в хранилище браузера.");
        } else if (_deferredSave) {
            // При обычной загрузке можно продолжить даже в режиме только для чтения.
            saveGame();
        }
    } catch (error) {
        _importInProgress = true;
        game.stop();
        if (!previous._visHandler && game._visHandler) game._stopVisibilityHandler();
        for (const key of Object.keys(game)) if (!Object.hasOwn(previous, key)) delete game[key];
        Object.assign(game, previous);
        autoSaveTimer = oldTimers[3];
        TECHNIQUES.splice(0, TECHNIQUES.length, ...techniques);
        for (const [tech, props] of definitions) Object.assign(tech, props);
        log?.replaceChildren?.(...entries);
        for (const [el, active] of modals) el.classList.toggle("active", active);
        _syncPauseButton();
        updateUI();
        throw error;
    } finally {
        _importInProgress = false;
        _deferredSave = false;
    }
    for (const timer of oldTimers) {
        clearInterval(timer);
        clearTimeout(timer);
    }
}

function importSave(json) {
    if (!json) {
        json = prompt("Вставьте строку сейва:");
        if (!json) return false;
    }
    try {
        // Сначала разбираем исходный текст, чтобы не вырезать даты и имена из хроник.
        let data;
        try {
            data = JSON.parse(json);
        } catch {
            const cleaned = json.replace(/\[\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}\]\s*[^:]*:\s*/g, "");
            data = JSON.parse(cleaned.slice(cleaned.indexOf("{"), cleaned.lastIndexOf("}") + 1));
        }
        _activateProfile(data, true);
        addLog("Сейв успешно загружен!", "system");
        return true;
    } catch (e) {
        addLog("Ошибка импорта: " + e.message, "danger");
        return false;
    }
}

let autoSaveTimer = null;

function startAutoSave() {
    if (autoSaveTimer) clearInterval(autoSaveTimer);
    autoSaveTimer = setInterval(() => {
        if (!document.hidden) saveGameIfCurrent();
    }, AUTO_SAVE_INTERVAL);
}

function stopAutoSave() {
    if (autoSaveTimer) {
        clearInterval(autoSaveTimer);
        autoSaveTimer = null;
    }
}
