// node docs/beta_walls/early-wisdom.cjs 12345
// Сравнение скорости фарма за фиксированное игровое время, все старты с нуля.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {runPlaytest}=require('../../tools/playtest');
const {createStrategy}=require('../../tools/playtest-strategy');
const {createTechniqueSelector}=require('../../tools/playtest-techniques');
const seed=Number(process.argv[2]||12345);
const wisdom=Array(10).fill('earlyRebirth');
const starter=['wealth','pathMemory'];
const core=[...starter,'pathMemory','pathMemory'];
const extra=process.argv[3]==='extra',dao=process.argv[3]==='dao';
const schedules=dao ? {call:[...core,...wisdom,'daoCall'],call3:[...core,...wisdom,...Array(3).fill('daoCall')]} :
    extra ? {oneBreak:[...core,...wisdom],
    cheap:[...starter,...wisdom.slice(0,5)]} :
    {base:[],wisdom,starter,rush:[...starter,...wisdom],core,coreRush:[...core,...wisdom],deep:starter};
const entries=[];
for(const [variant,queue] of Object.entries(schedules)) {
    let order=queue.slice(), elapsed=0, gross=0, totalCost=0, unlocked=0;
    const records=[];
    function strategyFactory(ctx,options) {
        const g=ctx.run('game');
        ctx.run('saveGame = renderSects = renderDisciples = function() {}');
        options.history.record=()=>{};
        options.select=createTechniqueSelector(ctx,options.policy,{keep:true});
        const bot=createStrategy(ctx,options),act=bot.act,rebirth=bot.rebirth;
        const lvl=()=>g.prestige.karmaUpgrades.earlyRebirth||0;
        // Условие кнопки рассеивания в ui/modals.js и ui/update.js.
        const minAge=()=>150-10*(lvl()+(g.getActiveBodyPerks().freeUpgradeLevel||0));
        const can=()=>!g.gameOver&&!g.pendingRebirth&&g.flags.abyssDemonChoice!=='pending'&&
            g.realmIndex>=(variant==='deep'?6:3)&&g.characterAge()>=minAge()&&
            (!(variant==='oneBreak'||dao)||g.totalBreakthroughs>0);
        let born=g.years, first=null;
        function visit() {
            if(g.realmIndex>=3 && first===null) first=g.characterAge();
            const offer=g.getCoreTechniqueOffer();
            if (offer?.cost===0) g.learnCoreTechnique(offer.ids.includes('stone_meditation')?'stone_meditation':offer.ids[0]);
        }
        bot.act=()=>{
            visit();
            if(can()) return 'retire';
            const res=act();
            if(!g.gameOver&&!g.pendingRebirth) visit();
            if(can()) return 'retire';
            if(res) throw Error('Незапланированная остановка '+res);
        };
        bot.rebirth=()=>{
            const before=lvl(),age=g.characterAge(),limit=minAge(),death=!!(g.gameOver||g.pendingRebirth?.naturalDeath);
            if(!death) assert.ok(can());
            const stage=g.realmIndex+'.'+g.subLevel;
            elapsed+=g.years-born;
            const life=records.length+1;
            const pending=g.beginRebirth(g.gameOver);
            const earned=pending.karmaEarned;
            gross+=earned;
            const purchases=[];
            while(order.length && g.getUpgradeCost(order[0])<=g.prestige.karma) {
                const id=order[0], price=g.getUpgradeCost(id);
                if(!g.buyKarmaUpgrade(id)) break;
                totalCost+=price; order.shift();
                purchases.push({id,cost:price,level:g.prestige.karmaUpgrades[id]});
            }
            const plan=rebirth();
            plan.purchases.push(...purchases);
            assert.equal(g.prestige.karma,gross-totalCost);
            unlocked=g.getQualifiedRebirths();
            const row={variant,seed,life,elapsed,stage,age,firstCore:first??'',before,limit,death:+death,earned,
                gross,cost:totalCost,net:g.prestige.karma,wisdom:lvl(),qualified:unlocked};
            records.push(row); entries.push(row);
            born=g.years;first=null;
            return plan;
        };
        return bot;
    }
    const {result:r}=runPlaytest({seed,sect:'jade_purity',strategyFactory,decisionSeconds:1,
        target:'10.1',years:16560,lives:1000,manageSoul:true,
        strategy:{name:variant,karma:[],karmaChoices:dao?{school:'jade_purity'}:{},bodies:['peasant'],ascendBodies:false,
            artifactSets:true,artifactForge:true,artifactFusion:true,sectDefense:true}});
    assert.equal(r.stop,'years');
    assert.equal(r.elapsed,16560);
    console.log(variant,records.length,unlocked,'gross',gross,'cost',totalCost,'net',gross-totalCost,
        'max at',records.find(x=>x.wisdom===10)?.elapsed,'commands',r.input.clicks);
}
const head=Object.keys(entries[0]);
const suffix=extra?'-extra':dao?'-dao':'';
fs.writeFileSync(path.join(__dirname,'early-wisdom'+suffix+'.csv'),[head.join(','),...entries.map(r=>head.map(k=>r[k]).join(','))].join('\n')+'\n');
