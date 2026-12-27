// Измеряем принятые игровые команды. Вложенное действие самой игры,
// проверка доступности и повторное нажатие без изменения не стоят времени.
const actions = [
    'joinSect', 'leaveSect', 'donateStones', 'donateDust', 'completeSectMission',
    'hireDisciple', 'donatePillsForMission',
    'startExpedition', 'acceptAdventure', 'chooseAdventureOption', 'plantSpringSeed',
    'selectFormation', 'buyFormation', 'replaceFormation', 'learnCoreTechnique', 'equipTechnique', 'unequipTechnique', 'ascendTechnique',
    'equipArtifact', 'disassembleArtifact', 'enhanceArtifact', 'fuseArtifacts', 'useDaoScroll',
    'setActivity', 'setPracticePlan', 'usePill', 'refinePillTier', 'craftMoonPill', 'chooseMirror', 'bindJadeSeal',
    'breakthrough', 'resolveAbyssChoice', 'cleanseSoul',
    'craftMoonBatch', 'drinkMoonDao', 'openMoonExtracts', 'donateEssence', 'donatePills',
];

function measureInput(g, seconds, afterClick, onAction = () => {}) {
    if (![0, 1].includes(seconds)) throw Error('decisionSeconds должен быть равен 0 или 1');
    let active = false;
    const stats = { seconds, clicks: 0, paused: 0, byAction: {} };
    function count(key, paused = false) {
        stats.clicks++;
        if (paused) stats.paused++;
        stats.byAction[key] = (stats.byAction[key] || 0) + 1;
    }
    // Выбор корня перед запуском. На экране перерождения время мира стоит.
    count('root', true);
    function rebirth(plan) {
        count('rebirth', true);
        count('body', true);
        count('root', true);
        if (plan.ascended) count('ascendBody', true);
        for (const _ of plan.purchases) count('buyKarmaUpgrade', true);
        for (let i = 0; i < (plan.karmaSelections || 0); i++) count('setKarmaChoice', true);
    }
    for (const name of actions) {
        const perform = g[name];
        g[name] = function(...args) {
            if (!active || this !== g) return perform.apply(this, args);
            active = false;
            try {
                const old = name === 'setActivity' ? g.currentActivity : g.pills;
                const realm = g.realmIndex, sub = g.subLevel, qi = g.qi;
                const result = perform.apply(g, args);
                const changed = name === 'setActivity' ? old !== g.currentActivity
                    : name === 'usePill' || name === 'refinePillTier' ? old !== g.pills
                    : name === 'enhanceArtifact' ? !result.reason
                    : name === 'breakthrough' ? !['none', 'blocked'].includes(result.result)
                    : !!result;
                if (changed) {
                    onAction(name, result, realm, sub, g.qi - qi);
                    const paused = g._paused || !g.tickTimer || g.gameOver || !!g.pendingRebirth
                        || result?.result === 'ascension';
                    count(name, paused);
                    if (seconds && !paused) afterClick();
                }
                return result;
            } finally { active = true; }
        };
    }
    function play(fn) {
        active = true;
        try { return fn(); } finally { active = false; }
    }
    return { play, stats, rebirth };
}
module.exports = { measureInput };
