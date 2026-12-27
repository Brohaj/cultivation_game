'use strict';

// Снимаем фактические расходы до передачи хода measureInput.
// Следующая секунда после покупки может оказаться последней в жизни.
module.exports = function installRespec(ctx, state) {
    const g = ctx.run('game');
    const capacity = ctx.run('MAX_FORMATION_SLOTS');
    const reset = g.reset, buy = g.buyFormation, replace = g.replaceFormation;
    const clear = () => Object.assign(state.life ??= {}, {
        formationFrom:'', formationTo:'', formationCredit:0, formationUsed:0,
        formationSpent:0, formationNewSpent:0
    });
    clear();
    g.reset = function(...args) {
        const result = reset.apply(this,args);
        clear();
        return result;
    };
    g.buyFormation = function(id) {
        const row = state.life;
        const before = this.stones, credit = this.getFormationRespecCredit(id);
        const ok = buy.call(this,id);
        if (ok && id === row.formationTo) {
            row.formationUsed += credit - this.getFormationRespecCredit(id);
            row.formationNewSpent += before - this.stones;
        }
        return ok;
    };
    g.replaceFormation = function(from,to) {
        const spent = this.flags.formationSpent?.[from] || 0;
        const ok = replace.call(this,from,to);
        if (ok) Object.assign(state.life,{
            formationFrom:from, formationTo:to, formationSpent:spent,
            formationCredit:this.getFormationRespecCredit(to)
        });
        return ok;
    };

    // У Весны и Фортуны два нефритовых чертежа на три места, обмен не нужен.
    // В остальных маршрутах меняем только временную третью формацию Воина.
    const plans = {
        cult:      ['absorptionAltar','wardCircle','abyss_cult'],
        flame:     ['bodyPagoda','bladeArena','crimson_flame'],
        smith:     ['bodyPagoda','bladeArena','crimson_flame'],
        lakeCult:  ['wisdomLibrary','wardCircle','abyss_cult'],
        lakeFlame: ['wisdomLibrary','bladeArena','crimson_flame'],
        mirror:    ['wisdomLibrary','realmGate','hidden_hermit']
    };
    const chosen = id => g.isFormationSelected(id);
    const known = id => g.prestige.unlockedFormations.includes(id);
    const core = ['qiPillar','breakthroughAltar'];
    function needFinal(id) {
        if (id==='realmGate') return g.daoLevel < g.getRequiredDaoLevel();
        if (g.getEffectiveDemonChance()<=0) return false;
        if (id==='wardCircle') return true;
        const battle = g.getFlameBattle();
        return battle.enabled && battle.power < battle.difficulty*1.5;
    }
    function act() {
        const plan = plans[state.route];
        if (!plan || !g.prestige.karmaUpgrades.formationRespec || g.flags.formationRespecUsed ||
            g.flags.abyssDemonChoice==='pending' || g.gameOver || g.pendingRebirth ||
            g.prestige.lastBody!=='wandering_warrior' || g.realmIndex<3 || g.realmIndex>=10 ||
            !g.daoLevel || g.characterAge()+10>=g.maxAge()) return;
        if (state.route.startsWith('lake') && !state.meta?.receivedLife ||
            state.route==='smith' && !state.meta?.smithTransfer ||
            state.route==='mirror' && g.prestige.totalRebirths<3) return;
        const [from,to,school] = plan;
        if (chosen(to) || !known(from)) return;
        const slots = capacity + (g.getActiveBodyPerks().formationSlots || 0)
            + (g.prestige.karmaUpgrades.formationSlot || 0) + g.getEraFormationSlotBonus();
        // При свободном месте целевую формацию поставит штатная стратегия.
        if (slots>3 || !core.every(known)) return;
        const ready = g.sect?.id===school && known(to) && needFinal(to);
        if (!chosen(from)) {
            // Сначала рост ци, техники или награды за опасные события. Не подменять
            // уже готовую боевую формацию и не занимать место у двух основных.
            if (ready || g.realmIndex>=6 || g.selectedFormations.some(id=>!core.includes(id)) ||
                g.stones<g.getFormationUpgradeCost(from)+300) return;
            for (const id of core) if (!chosen(id) && !g.selectFormation(id)) return;
            if (!g.selectFormation(from)) return;
        }
        if (!ready) {
            if ((g.formations[from]||0)<Math.min(8,g.daoLevel) &&
                g.stones>=g.getFormationUpgradeCost(from)+300) g.buyFormation(from);
            return;
        }
        if (g.selectedFormations.length<slots || !g.canReplaceFormation(from,to)) return;
        const available = g.getFormationRespecAllowance(from);
        if (g.stones+available<g.getFormationUpgradeCost(to)+100) return;
        if (g.replaceFormation(from,to)) {
            // Потратить зачёт сразу, пока хватает Дао. Дальше работает обычный
            // порядок закупок, все проверки и скидки остаются у игры.
            while ((g.formations[to]||0)<g.daoLevel &&
                (g.getFormationRespecCredit(to)>0 || !g.formations[to]) && g.stones>=g.getFormationUpgradeCost(to)+100) {
                if (!g.buyFormation(to)) break;
            }
        }
    }
    return {act};
};
