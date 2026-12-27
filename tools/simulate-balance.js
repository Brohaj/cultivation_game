// Детерминированный активный игрок: настоящие тики, годы, награды и перерождения.
// Это контрольный сценарий на 1000 лет жизни, а не оценка времени прохождения.
const { createContext } = require('../tests/test-support');

function simulate(seed = 12345, { quiet = false } = {}) {
    const ctx = createContext();
    ctx.run(`
        let simulationSeed = ${seed >>> 0};
        Math.random = () => {
            simulationSeed = (Math.imul(simulationSeed, 1664525) + 1013904223) >>> 0;
            return simulationSeed / 4294967296;
        };
        renderSects = renderExpeditions = renderAdventures = renderArtifacts = function() {};
        renderFormations = renderTechniques = renderMilestones = function() {};
        game.name = 'Контроль баланса';
        game.selectSpiritualRoot('common');
        game.learnTechnique('basic_breathing');

        function manageArtifacts() {
            const tierValue = {common:1,uncommon:1.5,rare:2,epic:3,legendary:4,divine:6};
            const score = art => tierValue[art.tier] * game.getArtifactEffectMult(art);
            for (const slot of ARTIFACT_SLOTS) {
                const best = game.artifacts.filter(a => a.slot === slot).sort((a,b) => score(b)-score(a))[0];
                if (best && game.equippedArtifacts[slot]?.id !== best.id) game.equipArtifact(best.id);
            }
            const equipped = new Set(Object.values(game.equippedArtifacts).filter(Boolean).map(a => a.id));
            for (const art of [...game.artifacts]) {
                if (!equipped.has(art.id)) game.disassembleArtifact(art.id);
            }
            for (const art of Object.values(game.equippedArtifacts).filter(Boolean)) {
                if (art.enhance < 5) game.enhanceArtifact(art.id, false);
            }
        }

        function manageAdventures() {
            if (game.expedition) return;
            for (const rumor of [...game.adventureRumors]) {
                if (game.activeAdventures.length || game.acceptAdventure(rumor.id)) break;
            }
            const adventure = game.activeAdventures[0];
            if (!adventure?.awaitingChoice) return;
            const definition = ADVENTURES.find(a => a.id === adventure.id);
            // За один визит пройти доступные мгновенные шаги. Платные и закрытые
            // варианты проверяет сама игра до списания ресурсов.
            for (let i=0; i<definition.steps.length && game.activeAdventures[0] === adventure && adventure.awaitingChoice; i++) {
                const choices = definition.steps[adventure.currentStep].choices;
                if (!choices.some((_, index) => game.chooseAdventureOption(0, index))) break;
            }
        }

        let setbacks;
        function act() {
            if (!game.sect && game.canJoinSect('jade_purity')) game.joinSect('jade_purity');
            const requiredDao = game.getRequiredDaoLevel();
            if (game.canBreakthrough() && (game.realmIndex < 3 || !game.sect || game.daoLevel >= requiredDao)) {
                if (game.breakthrough().result === 'demon') setbacks++;
            }
            // Бот вручную тренируется в пути, даже если потратил ци на прорыв.
            game.setActivity(!game.expedition && game.qi < game.qiNeeded() ? 'meditation' :
                game.daoLevel < requiredDao ? game.getSectPracticeActivity() : game.strength < game.spirit ? 'body' : 'dao');
            for (let i=0; i<game.sectMissions.length; i++) game.completeSectMission(i);
            if (game.characterAge() % 5 === 0) {
                manageArtifacts();
                manageAdventures();
                for (const id of ['qiPillar','wardCircle','realmGate']) {
                    if (!game.isFormationSelected(id)) game.selectFormation(id);
                    if (game.stones > 150) game.buyFormation(id);
                }
                const nextRank = game.getNextSectRank();
                if (nextRank && game.realmIndex >= nextRank.realmReq && game.stones > 500) game.donateStones(25);
                if (game.pills > 0 && game.qi < game.qiNeeded() * .7) game.usePill();
            }
            // После похода игрок оставляет время на медитацию: в царстве ци не растёт.
            if (!game.isTravelBusy() && game.realmIndex >= 2 && game.qi >= game.qiNeeded()) {
                const locations = LOCATIONS.filter(loc => game.canStartExpedition(loc.id) &&
                    game.getCombatPower() >= game.getEffectiveDangerLevel(loc));
                locations.sort((a,b) => b.minRealm-a.minRealm || b.rewards.essence?.max/b.duration-a.rewards.essence?.max/a.duration);
                if (locations[0]) game.startExpedition(locations[0].id);
            }
        }
    `);

    if (!quiet) console.log(`Контрольный сценарий: seed=${seed}, до 1000 лет на жизнь, 25 тиков/год, без debug-бонусов.`);
    const rows = [];
    for (let life=1; life<=4; life++) {
        ctx.run(`
            setbacks = 0;
            for (let year=0; year<1000 && !game.gameOver; year++) {
                act();
                for (let tick=0; tick<25; tick++) game.tick();
                game.passYear();
                if (game.years % 3 === 0 && !game.gameOver) game.triggerEvent();
            }
        `);
        const row = ctx.run(`({age:game.characterAge(), realm:game.realmIndex, sub:game.subLevel,
            peakRealm:game.getLifePeakRealm(), setbacks,
            stones:Math.floor(game.stones), essence:Math.floor(game.daoEssence), dust:Math.floor(game.artifactDust),
            pills:game.pills, scrolls:game.daoScrolls, karma:game.calculateKarma(game.gameOver),
            totalKarma:game.prestige.karma+game._getTotalKarmaSpent(), body:game.prestige.lastBody,
            rank:game.getSectRankIndex(), artifacts:game.artifacts.length,
            adventures:game.completedAdventures.length, dead:game.gameOver})`);
        rows.push({life,...row});
        if (!quiet) console.log(JSON.stringify(rows.at(-1)));
        if (life === 4) break;
        ctx.run(`{
            game.beginRebirth(game.gameOver);
            const nextBody = ['alchemist_heir','merchant_son','peasant'].find(id => game.isBodyUnlocked(id));
            // Покупки оплачены только заработанной кармой, начисление один раз.
            // Сохраняем две попытки вложиться в ци после объединения покупок.
            for (const id of ['wealth','pathMemory','memory','enlightenment','enlightenment']) game.buyKarmaUpgrade(id);
            game.rebirth(nextBody, game.gameOver);
            const root = [...game.getAvailableRoots()].sort((a,b) => b.qiMultiplier-a.qiMultiplier)[0];
            game.selectSpiritualRoot(root.id);
            game.learnTechnique('basic_breathing');
        }`);
    }
    if (rows.some(row => Object.values(row).some(value => typeof value === 'number' && (!Number.isFinite(value) || value < 0)))) {
        throw new Error('Некорректные ресурсы после нескольких жизней');
    }
    return rows;
}

if (require.main === module) {
    const args = process.argv.slice(2);
    const jsonOutput = args.includes('--json');
    const seedArgs = args.filter(arg => arg !== '--json');
    const seed = seedArgs.length ? Number(seedArgs[0]) : 12345;
    if (seedArgs.length > 1 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
        console.error('Использование: node tools/simulate-balance.js [seed] [--json]');
        process.exit(2);
    }
    const rows = simulate(seed, { quiet: jsonOutput });
    if (jsonOutput) console.log(JSON.stringify({seed: seed >>> 0, lives: rows}));
}

module.exports = { simulate };
