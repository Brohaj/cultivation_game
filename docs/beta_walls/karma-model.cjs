'use strict';
// Только в изолированной VM маршрута, никогда не подключается страницей игры.
const assert = require('node:assert/strict');
const costs = {
    daoCall:[30,60,110], pathMemory:[10,100,200], pastLifeBook:[40,80],
    enlightenment:[20,30,50,80,120], memory:[15,25,45,80], formationRespec:[60,60]
};
const jade='jade_purity', flame='crimson_flame', cult='abyss_cult', hidden='hidden_hermit', lake='moon_lake';
const value = (g,key) => g.prestige.karmaUpgrades[key] || 0;
const fresh = life => ({life,focus:'even',flow:'even',school:'',extraDao:0,
    qiActive:0,qiIdle:0,qiBefore:0,levels:{},spentBody:0});

// Покупки, выбор на перерождении и все эффекты применяет сама игра.
// Здесь только счётчики фактического использования в отчёте.
function observe(ctx,state) {
    const g=ctx.run('game');
    const train=g.getDaoTrainingGain;
    g.getDaoTrainingGain=function(years) {
        const gain=train.call(this,years);
        // Экипировка считает возможные походы через Object.create(game).
        // Их прогнозы не являются практикой персонажа.
        if(this===g && gain>0 && value(this,'daoCall')) {
            const r=state.life;
            const base=this.getBaseDaoMemoryLimit(), end=this.getDaoMemoryLimit();
            if(end>base && this.daoLevel<end && this.daoLevel>=this.getHiddenDaoLimit() &&
                (this.daoLevel>=base || (this.daoLevel+1===base && this.daoProgress+gain>this.daoNeeded()))) r.extraDao++;
        }
        return gain;
    };
    const tick=g.qiPerSec;
    g.qiPerSec=function() {
        const v=tick.call(this);
        if(this===g && v>0 && value(this,'enlightenment')) {
            if(this.realmIndex<3) state.life.qiBefore++;
            else if(this.flags.karmaChoices?.flow==='dao' && this.daoLevel<this.getRequiredDaoLevel()) state.life.qiIdle++;
            else state.life.qiActive++;
        }
        return v;
    };
    require('./karma-book.cjs')(ctx,state);
    return require('./karma-respec.cjs')(ctx,state);
}

// Цели по уровням. Пропущенный из-за условия покупки пункт можно купить позже.
// Тело, смена сект, подготовка наследства, камни и жертвы демону остаются штатными.
const plans = {
    cult:     [['enlightenment',1],['memory',2],['daoCall',1]],
    fortune:  [['daoCall',1],['enlightenment',2],['memory',2]],
    spring:   [['daoCall',1],['enlightenment',1],['memory',2]],
    lake:     [['pastLifeBook',1],['enlightenment',1],['pastLifeBook',2]],
    mirror:   [['techSlots',2],['pastLifeBook',1],['memory',2],['pastLifeBook',2]],
    smith:    [['formationRespec',2],['memory',2],['enlightenment',1]],
    flame:    [['memory',2],['enlightenment',1],['daoCall',1]]
};
function choose(g,route,meta,row,mode) {
    const n=g.prestige.totalRebirths+1;
    const cooking=route.startsWith('lake') && !meta.receivedLife && !(g.getRebirthInheritance('wandering_warrior').moon.length===3);
    const school=route==='mirror'?[jade,flame,lake][n]||hidden : cooking ? lake :
        ['flame','lakeFlame','smith'].includes(route)?flame : ['cult','lakeCult'].includes(route)?cult : jade;
    const records=g.prestige.daoLevels||{};
    const familiar=records[school]?school:records[jade]?jade:'';
    const schoolActuallyUseful=school===hidden && (records[school]||0)<=Math.max(...[jade,flame,lake,cult].map(id=>records[id]||0));
    row.school=schoolActuallyUseful ? (records[jade]?jade:'') : familiar;
    row.focus=cooking?'luck':route==='mirror'?'spirit':
        ['flame','lakeFlame','smith','cult','lakeCult','spring'].includes(route)?'strength':'even';
    row.flow=['flame','cult','smith','lakeFlame','lakeCult','fortune'].includes(route) && !cooking?'dao':'even';
    if(mode==='uniform' || mode==='dao') row.flow=mode==='dao'?'dao':'even';
}
function install(ctx,options,meta,route,mode) {
    assert.ok(['trial','uniform','dao','fixed','smithFree','mirrorSlots','mirrorWarrior',
        'mirrorBaseline','mirrorBotOnly','mirrorPrepared','mirrorGenius','mirrorGeniusControl'].includes(mode));
    if(mode==='smithFree') assert.equal(route,'smith');
    if(mode.startsWith('mirror')) assert.equal(route,'mirror');
    const g=ctx.run('game'), p=options.policy;
    // Контроль до правки Скрытой. Восстанавливаем прежний прогноз до применения
    // защит Озера, Весны и Второго Дыхания, не вмешиваясь в расход защиты пяти.
    if(mode==='mirrorBaseline'||mode==='mirrorBotOnly') {
        const apply=g.applyHiddenSetback;
        g.applyHiddenSetback=function(setback) {
            const before=setback.maxAge;
            const next=apply.call(this,setback);
            if(next.hiddenGuardMastery===4) {
                delete next.hiddenAge;
                delete next.hiddenGuard;
                delete next.hiddenGuardMastery;
                next.maxAge=before;
            }
            return next;
        };
    }
    meta.experiment=mode;
    meta.karmaLives=[fresh(1)];
    const state={route,meta,life:meta.karmaLives[0]};
    const respec=observe(ctx,state), shop=ctx.run('KARMA_UPGRADES');
    const plan=plans[route.startsWith('lake')?'lake':route]
        .filter(([id])=>mode!=='smithFree'||id!=='formationRespec')
        .map(([id,n])=>[id,mode==='mirrorSlots'&&id==='techSlots'?3:n]);
    const queue=p.karma.slice();
    const fixed=mode==='fixed';
    const order=['heavenly_shield','void_perception','six_paths_breathing','sword_of_ten_thousand',
        'wood_rejuvenation','stone_meditation','iron_body','thunder_fist','basic_breathing'];
    function prepare(saving,extra) {
        assert.ok(g.beginRebirth(g.gameOver));
        state.life=fresh(g.prestige.totalRebirths+2);
        meta.karmaLives.push(state.life);
        if(fixed) return saving;
        choose(g,route,meta,state.life,mode);
        const {focus,flow,school}=state.life;
        p.karmaChoices={focus,flow,school};
        const ascended=g.flags.ascendedTechniques || {};
        p.inherit=[...order].sort((a,b)=>Number(!!ascended[b])-Number(!!ascended[a]));
        if(saving) return true;
        const reserve=options.soul.karmaReserve();
        // Вручную 40 кармы тратятся вместо Книги. Если 90 ушли на автоматику,
        // покупаем звезду перед третьим местом. Первая звезда доступна лишь
        // после зачётной жизни Воина и при выборе этого же тела.
        if(mode==='mirrorWarrior' && state.life.life>=4 && g.prestige.lastBody==='wandering_warrior' &&
            g.isBodyUnlocked('wandering_warrior') && g.getBodyLives('wandering_warrior') &&
            !g.getBodyAscensionLevel('wandering_warrior')) {
            if(g.prestige.karma-g.getBodyAscendCost('wandering_warrior')<reserve) return true;
            const before=g.prestige.karma;
            assert.ok(g.ascendBody('wandering_warrior'));
            state.life.prepaidStar=before-g.prestige.karma;
        }
        for(const [id,target] of [['wealth',1],['pathMemory',1],['techSlots',1],...plan]) {
            if(state.life.prepaidStar && id==='pastLifeBook' && target===1) continue;
            if(id==='daoCall' && !state.life.school) continue;
            const def=shop.find(x=>x.id===id);
            if(def.requirement && !def.requirement(g)) continue;
            while(value(g,id)<target) {
                const before=g.prestige.karma;
                if(before-g.getUpgradeCost(id)<reserve) return true;
                assert.ok(g.buyKarmaUpgrade(id));
                extra.push({id,level:value(g,id),cost:before-g.prestige.karma});
            }
        }
        return false;
    }
    function record(result) {
        const row=state.life;
        if(row.prepaidStar) {
            assert.equal(result.body,'wandering_warrior');
            assert.ok(!result.ascended);
            result.ascended=true;
            result.ascensionCost+=row.prepaidStar;
            result.karmaSpent+=row.prepaidStar;
            result.karmaBefore+=row.prepaidStar;
        }
        row.levels={...g.prestige.karmaUpgrades};
        row.spentBody=result.ascensionCost;
        const chosen=g.flags.karmaChoices;
        row.school=chosen?.school || '';
        row.flow=chosen?.flow || 'even';
        row.focus=chosen?.focus || 'even';
        assert.equal(g.daoLevel,0);
        assert.equal(row.life,g.prestige.totalRebirths+1);
    }
    function act() {
        if (route==='smith' && meta.smithTransfer && (value(g,'formationRespec') || mode==='smithFree')) {
            // Иначе прежний список немедленно занимает последнее место Ареной,
            // даже если пока нет поединков, а Пагода уже доступна.
            const before=g.getEffectiveDemonChance()<=0 && !g.flags.formationRespecUsed &&
                g.prestige.unlockedFormations.includes('bodyPagoda');
            p.formations=before?['qiPillar','bodyPagoda','breakthroughAltar']:null;
        }
        respec.act();
    }
    return {prepare,record,act,queue};
}
module.exports={install,observe,fresh,costs};
