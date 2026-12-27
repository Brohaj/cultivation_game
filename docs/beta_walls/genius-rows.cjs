'use strict';
// Общие определения результата, звёзд и времени для серий Гения.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {schools}=require('./genius-study.cjs');
const limit=16560, body='sect_genius';
const sum=(xs,f)=>xs.reduce((s,x)=>s+Number(f(x)||0),0);
const median=xs=>{
    const a=xs.filter(Number.isFinite).sort((a,b)=>a-b);
    return a.length?(a[a.length>>1]+a[(a.length-1)>>1])/2:null;
};
const clock=n=>{
    if(n===null) return '—';
    const m=Math.round(Math.abs(n)/12);
    return (n<0?'-':'')+Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
};
function csv(file,rows) {
    const keys=Object.keys(rows[0]);
    const lines=rows.map(r=>keys.map(k=>{
        const text=String(r[k]??'');
        assert.doesNotMatch(text,/[,"\r\n]/);
        return text;
    }).join(','));
    fs.writeFileSync(path.join(__dirname,file+'.csv'),[keys.join(','),...lines,''].join('\n'));
}
function collect(x,key,seed,auto,{logs,baseline}) {
    const [mode,name]=key.split('-'),legacy=mode==='legacy',school=schools[name];
    const {meta:m,row:r,lives:ls}=x;
    assert.deepEqual([r.seed,r.auto],[seed,auto]);
    if(m.geniusStudy) assert.deepEqual([m.geniusStudy.name,m.geniusStudy.mode,m.geniusStudy.sect],[name,mode,school]);
    if(legacy) {
        const original=baseline.find(y=>+y.seed===seed&&+y.auto===auto);
        for(const f of ['years','lives','deaths','retires','falls','within23','reached','prepYears','prepLives']) {
            assert.equal(['prepYears','prepLives'].includes(f)?m[f]:r[f],+original[f],key+' '+seed+' '+f);
        }
    }
    assert.equal(r.years,sum(ls,l=>l.years));
    assert.equal(r.falls,sum(m.trace,t=>t.setbacks.length));
    assert.equal(r.within23,+(r.reached&&r.years<=limit));
    assert.ok(r.reached||r.years>limit,'Срок наблюдения меньше 23 ч');
    if(r.reached) assert.deepEqual([r.school,r.body,ls.at(-1).end],[school,body,'10.1']);
    assert.equal(m.prepYears,sum(ls.slice(0,m.prepLives),l=>l.years));
    assert.equal(m.prepLives+1,m.receivedLife);
    const start={key,seed,auto};
    const bought=[null,null,null,null];
    let elapsed=m.prepYears, peak=0, paid=0;
    const tail=ls.slice(m.prepLives).map(l=>{
        const t=m.trace[l.life-1],k=m.karmaLives[l.life-1],genius=l.body===body;
        const log=m.geniusLog?.[l.life];
        if(genius) {
            assert.deepEqual(t.joins.map(j=>j.sect),[school]);
            assert.equal(l.sect,school);
            if(!legacy) assert.ok(log);
            // До первого выбора Гения завершены пять зачётных жизней. Проверяем
            // квалификацию каждой закрытой жизни Гением по старту и пику.
            assert.ok(+t.joins[0].stage<3);
            if(l.reason==='death'||l.reason==='retire') assert.ok(+l.peak>=3);
            if(t.stars!==peak) {
                assert.equal(t.stars,peak+1);
                const cost=(legacy?[0,80,160,300]:['second','hold','hold2','seal','hybrid'].includes(mode)?[0,40,60,100]:[0,40,80,160])[t.stars];
                assert.equal(k.spentBody,cost);
                peak=t.stars;paid+=cost;
                bought[peak]=elapsed;
                assert.ok(+ls[l.life-2].end>=(legacy?7.1:5.1));
            } else assert.equal(k.spentBody,0);
            if(t.stars===3) assert.ok(log.advanced&&log.rankAtEntry===2);
            if(log && name!=='circle') assert.equal(log.circleMax,0);
            if(log && t.stars<2) assert.equal(log.one+log.two,0);
        }
        const at71=t.attempts.find(a=>a.at==='7.1');
        const data={...start,life:l.life,body:l.body,school:l.sect,startYear:elapsed,years:l.years,
            age71:at71?.age,chance71:at71?.chance,risk71:at71?.risk,dao71:at71?.dao,
            reached94:+t.attempts.some(a=>a.at==='9.4'),
            stars:genius?t.stars:null,spentBody:k.spentBody,bodyEntryFrom:ls[l.life-2].end,
            karmaLeft:t.karma,earned:l.karma,slots:l.slots,entry:t.joins[0]?.stage,
            startRank:log?.rankAtEntry,advancedAtJoin:log?+log.advanced:null,
            peak:l.peak,end:l.end,reason:l.reason,falls:l.falls,
            rolls:t.attempts.length,guaranteed:log?log.rolls-t.attempts.length:null,
            oneAllSteps:log?.one,twoAllSteps:log?.two,
            circleUnlockAge:log?.unlockedAt,circlePaid:log?.circlePaid,circleCost:log?.circleCost,
            circleMax:log?.circleMax,circleRolls:log?.circleRolls,rollsAt16:log?.active16,
            accepted:log?.accepted,devoured:log?.devoured,suppressed:log?.suppressed,
            firstProtection:log?.protected};
        elapsed+=l.years;
        logs.push(data);
        return data;
    });
    const heroes=tail.filter(l=>l.body===body),others=tail.filter(l=>l.body!==body);
    assert.equal(heroes.length,m.geniusAttempts);
    assert.equal(heroes.length,m.hiddenStarts.length);
    assert.equal(others.length,m.geniusRecoveries);
    assert.equal(heroes[0].life,m.prepLives+1);
    assert.equal(heroes[0].stars,0);
    if(!legacy) assert.equal(sum(heroes,l=>l.accepted),r.pact);
    const jumps=heroes.filter(l=>l.stars===1&&l.spentBody>0&&+l.bodyEntryFrom<7.1);
    const total=k=>sum(heroes,l=>l[k]);
    // Для III после II нужна ещё одна жизнь и право снова выбрать Гения.
    // Бот покупает максимум одну звезду при каждом перерождении.
    const windows=heroes.filter((l,i)=>i>=3&&heroes[i-1].stars===2);
    const missed=windows.filter(l=>l.stars===2);
    const out={...start,reached:r.reached,within23:r.within23,years:r.years,stop:r.stop,
        prepLives:m.prepLives,prepYears:m.prepYears,lives:r.lives,deaths:r.deaths,retires:r.retires,falls:r.falls,
        geniusLives:heroes.length,returnLives:others.length,returnYears:sum(others,l=>l.years),
        firstRisk71:heroes[0].risk71,firstChance71:heroes[0].chance71,firstReached94:heroes[0].reached94,
        firstWin:+(heroes[0].reason==='target'),winBeforeFourth:+(r.reached&&heroes.length<4),
        winStars:r.reached?heroes.at(-1).stars:null,peakStars:peak,starCost:paid,
        star1Year:bought[1],star2Year:bought[2],star3Year:bought[3],
        thirdBy23:+(bought[3]!==null&&bought[3]<=limit),earlyStar1:jumps.length,
        earlyReturns:heroes.filter(l=>+l.bodyEntryFrom<7.1).length,
        thirdWindows:windows.length,missedWindows:missed.length,
        mostLeftOnII:missed.length?Math.max(...missed.map(l=>l.karmaLeft)):null,
        level2plusRolls:sum(heroes,l=>l.stars>=2?l.rolls:0),
        // Исключаем гарантированные ступени. Если до 3.1 технику уже освоили,
        // даём консервативную нижнюю границу, а не приписываем бонус всем шагам.
        oneMin:sum(heroes,l=>Math.max(0,l.oneAllSteps-l.guaranteed)),
        twoMin:sum(heroes,l=>Math.max(0,l.twoAllSteps-l.guaranteed)),
        twoMax:sum(heroes,l=>Math.min(l.rolls,l.twoAllSteps)),
        boostMin:sum(heroes,l=>Math.max(0,l.oneAllSteps+l.twoAllSteps-l.guaranteed)),
        boostMax:sum(heroes,l=>Math.min(l.rolls,l.oneAllSteps+l.twoAllSteps)),
        thirdRolls:sum(heroes,l=>l.stars===3?l.rolls:0),
        maxCircle:Math.max(...heroes.map(l=>l.circleMax||0)),circleCost:total('circleCost'),
        circleRolls:total('circleRolls'),rollsAt16:total('rollsAt16'),
        bargains:r.pact,devoured:total('devoured'),suppressed:total('suppressed'),
        tainted:r.tainted,cleansed:r.cleansed,clicks:r.clicks};
    return out;
}

function inspect(x,r,ls) {
    const {meta:m}=x;
    assert.ok(m.geniusStudy.prioritySecond && !m.geniusStudy.saveStars && !m.geniusStudy.fastReturn);
    let star=0;
    for(const l of ls){
        const t=m.trace[l.life-1],s=m.karmaLives[l.life-1].prioritySecond;
        const purchases=x.purchases.filter(a=>a.from===l.life);
        const spent=sum(purchases,p=>p.cost);
        const genius=l.body===body;
        if(star===1) {
            assert.ok(s,'Проверка приоритета после I');
            assert.equal(s.price,60);
            assert.equal(s.spent,s.eligible && s.before-s.reserve>=60?60:0);
            assert.equal(l.spentBody,s.spent);
            if(!s.spent)assert.equal(spent,0);
            if(s.spent)assert.ok(genius&&l.stars===2);
            assert.equal(s.before-s.spent-spent,t.karma);
        } else assert.equal(s,undefined);
        if(genius)star=l.stars;
        const detail=m.geniusLog[l.life]?.mastery;
        const all=detail?.all||[0,0,0],wall=detail?.wall||[0,0,0];
        if(genius){
            assert.equal(sum(all,n=>n),l.rolls);
            assert.equal(sum(wall,n=>n),t.attempts.filter(a=>+a.at>=7).length);
            if(star<2)assert.equal(all[1]+all[2],0);
        }
        Object.assign(l,{checkSecond:+!!s,beforeSecond:s?.before,reserve:s?.reserve,
            eligibleSecond:s?+s.eligible:null,paidSecond:s?.spent,otherSpent:spent,
            one:all[1],two:all[2],rolls71:sum(wall,n=>n),one71:wall[1],two71:wall[2]});
    }
    const late=ls.filter(l=>l.stars>=2);
    const total=k=>sum(late,l=>l[k]);
    const offer=ls.find(l=>l.checkSecond),ready=ls.find(l=>l.checkSecond&&l.body===body);
    Object.assign(r,{prioritized:+!!offer,firstCheck:offer?.startYear,firstReturn:ready?.startYear,
        priorityBy23:+!!(offer&&offer.startYear<=limit),returnBy23:+!!(ready&&ready.startYear<=limit),
        waits:sum(ls,l=>l.checkSecond&&!l.paidSecond),
        spentAfterSecond:sum(ls,l=>l.paidSecond?l.otherSpent:0),one:total('one'),two:total('two'),
        rolls71:total('rolls71'),one71:total('one71'),two71:total('two71')});
    assert.ok(r.one>=r.oneMin && r.two>=r.twoMin && r.two<=r.twoMax);
    assert.ok(r.one+r.two>=r.boostMin&&r.one+r.two<=r.boostMax);
    assert.equal(r.starCost,[0,40,100,200][r.peakStars]);
    assert.ok(r.peakStars<2||r.prioritized);
}
module.exports={clock,csv,limit,median,sum,body,collect,inspect};
