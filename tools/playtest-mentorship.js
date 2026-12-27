// Решения игрока. Списание, выдачу наград, проверки ранга и работу
// учеников выполняют штатные методы игры, в том числе при платных кликах.
const contexts = new WeakMap();
const fields = { pills: 'pills', stones: 'stones', dust: 'artifactDust', essence: 'daoEssence' };
const donate = { pills: 'donatePills', essence: 'donateEssence', dust: 'donateDust', stones: 'donateStones' };
const tradeBatch = 20;

function spare(g, reserve, key) {
    return Math.max(0, Math.floor(g[fields[key]] - Math.max(0, reserve[key] ?? 0)));
}

function active(g, sect) {
    return g.sect === sect && !g.gameOver && !g.pendingRebirth && g.flags.abyssDemonChoice !== 'pending';
}

function nextGoal(g, targetRank) {
    if (g.getSectRankIndex() >= targetRank) return null;
    const next = g.getNextSectRank();
    return next && g.realmIndex >= next.realmReq && g.sect.contribution < next.contribution ? next : null;
}

function claimMissions(g, sect, reserve, settings) {
    // Бесплатные награды могут покрыть цену платного поручения. Сначала
    // учитываем их, затем сдаём пилюли с уже обновлённой ставкой ранга.
    const paid = [];
    for (let i = 0; i < g.sectMissions.length; i++) {
        const m = g.sectMissions[i];
        if (!m?.reward || m.cooldown > 0) continue;
        if (m.templateId === 'donate_pills_sect' || m.cost) {
            paid.push(i);
            continue;
        }
        if (!g.canCompleteSectMission(i)) continue;
        if (!settings.fastRank && g.canAutoCompleteDiscipleMission(i)
            && g.maxAge() - g.characterAge() > 1) continue;
        g.completeSectMission(i);
        if (!active(g, sect)) return;
    }
    for (const i of paid) {
        const m = g.sectMissions[i];
        if (!m?.reward || m.cooldown > 0 || g.isDiscipleSlotBlocked(i)) continue;
        if (m.cost && Object.entries(m.cost).some(([key, n]) => n > spare(g, reserve, key)
            || (settings.saveStones && key === 'stones' && n > (m.reward.stones || 0)))) continue;
        const needed = g.getSectPillDonationRemaining(i);
        if (needed !== null) {
            const available = spare(g, reserve, 'pills');
            if (needed > available) continue;
            const toRank = settings.spend && nextGoal(g, settings.targetRank) ? g.getSectDonationToRank('pills') : 0;
            // Одна партия одновременно закрывает поручение и повышает ранг.
            if (needed && toRank > needed && toRank <= available) g.donatePills(toRank);
            else g.donatePillsForMission(i);
        } else if (g.canCompleteSectMission(i)) g.completeSectMission(i);
        if (!active(g, sect)) return;
    }
}

function promote(g, sect, reserve, settings) {
    const keys = settings.fastRank ? ['pills', 'essence', 'dust'] : ['pills'];
    if (settings.fastRank && !settings.saveStones) keys.push('stones');
    let goal;
    while ((goal = nextGoal(g, settings.targetRank))) {
        // Если ранга пока не хватит, сохраняем материалы и обходимся без
        // мелких пожертвований. Нет смысла отдавать их по старой ставке.
        const rank = g.getSectRankIndex();
        let total = 0;
        const sources = [];
        for (const key of keys) {
            const free = spare(g, reserve, key);
            const quote = free && g.getSectDonationPreview(key, free);
            if (!quote?.canGive) continue;
            total += quote.contribution + (quote.mission?.contribution || 0);
            sources.push(key);
            if (total + sect.contribution >= goal.contribution) break;
        }
        if (total + sect.contribution < goal.contribution) break;
        for (const key of sources) {
            // Между кликами могли пройти год, событие или автоматическая сдача.
            const amount = Math.min(spare(g, reserve, key), g.getSectDonationToRank(key));
            if (!amount || !g[donate[key]](amount) || !active(g, sect)) return;
            if (g.getSectRankIndex() !== rank) break;
        }
        if (g.getSectRankIndex() <= rank) return;
    }
    // С Ядрового Ученика за пилюли возвращают камни, Главе ещё и эссенцию.
    // Перед порогом ступени держим их до повышения ставки.
    const free = spare(g, reserve, 'pills');
    if (free < tradeBatch || (!goal && g.getNextSectRank())) return;
    if (g.getSectDonationPreview('pills', free)?.stones > 0) g.donatePills(free);
}

// Считаем только доход хозяйства на текущем ранге. Первый заработок
// приходит через год после найма, в год смерти ученик уже не работает.
// Опыт начисляется перед выплатой. Достаточно пройти границы уровней.
function projectedProfit(g, config, candidate, heroYears, perWorker) {
    const years = Math.min(heroYears, candidate.remainingYears) - 1;
    if (years <= 0 || perWorker * years <= candidate.cost) return -Infinity;
    const pupil = { quality: candidate.quality, level: 1 };
    let xp = 0, paid = 0, income = 0;
    while (paid < years) {
        xp += g.getDiscipleXpNeeded(pupil);
        const through = Math.min(years, Math.ceil(xp / config.xpPerYear) - 1);
        income += (through - paid) * perWorker * g.getDiscipleSkill(pupil);
        paid = through;
        pupil.level++;
    }
    return Math.floor(income + 1e-9) - candidate.cost;
}

function recruit(g, sect, config, reserve, settings) {
    if (settings.saveStones || g.isDiscipleAutoHireEnabled() || !g.getDiscipleCapacity()) return;
    if (settings.fastRank && g.getSectRankIndex() >= settings.targetRank) return;
    while (active(g, sect) && g.disciplesState.roster.length < g.getDiscipleCapacity()) {
        const free = spare(g, reserve, 'stones');
        if (!free) return;
        const offers = g.getDiscipleCandidates().filter(c => c.canHire && c.cost <= free);
        if (!offers.length) return;
        const years = g.maxAge() - g.characterAge();
        const rate = g.getDiscipleHouseholdCap() / config.maxRoster;
        let chosen, best = 0;
        for (const c of offers) {
            const gain = projectedProfit(g, config, c, years, rate);
            if (gain > best) { chosen = c; best = gain; }
        }
        if (!chosen || !g.hireDisciple(chosen.id)) return;
    }
}

function manageSectEconomy(ctx, reserve = {}, options = {}) {
    if (!contexts.has(ctx)) contexts.set(ctx, ctx.run('({g:game, config:DISCIPLE_CONFIG})'));
    const { g, config } = contexts.get(ctx);
    const sect = g.sect;
    if (!sect || !active(g, sect)) return;
    const settings = { targetRank: 4, ...options, spend: options.allowSpending !== false && !options.temporary };
    claimMissions(g, sect, reserve, settings);
    if (!settings.spend || !active(g, sect)) return;
    promote(g, sect, reserve, settings);
    if (active(g, sect)) recruit(g, sect, config, reserve, settings);
}

module.exports = { manageSectEconomy };
