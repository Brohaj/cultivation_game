'use strict';
// node docs/beta_walls/mirror-recovery-report.cjs <корень серии> [<архив прежней серии mt>]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = process.argv[2];
const modes = {
    base:'mirrorBaseline', guard:'trial', bot:'mirrorBotOnly', trained:'mirrorPrepared',
    genius:'mirrorGenius', matched:'mirrorGeniusControl'
};
const hidden = 'hidden_hermit';
const sum = (xs,f) => xs.reduce((a,x)=>a+Number(f(x)),0);
function median(xs) {
    const nums=xs.filter(Number.isFinite).sort((a,b)=>a-b);
    return nums.length ? (nums[(nums.length-1)>>1]+nums[nums.length>>1])/2 : null;
}
function clock(years) {
    if(years==null) return '—';
    const m=Math.round(Math.abs(years)/12);
    return (years<0?'-':'')+Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
}
function write(file,rows) {
    const fields=Object.keys(rows[0]);
    const lines=rows.map(r=>fields.map(k=>{
        const text=String(r[k]??'');
        assert.doesNotMatch(text,/[,"\n\r]/);
        return text;
    }).join(','));
    fs.writeFileSync(path.join(__dirname,file+'.csv'),[fields.join(','),...lines,''].join('\n'));
}

const results=[], journal=[];
const archived=fs.readFileSync(path.join(__dirname,'mirror-runs.csv'),'utf8').trim().split(/\r?\n/);
const columns=archived.shift().split(',');
const original=archived.filter(s=>s.startsWith('trial,')).map(row=>{
    const values=row.split(',');
    return Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
});
function collect(x,mode,seed,auto) {
    const {meta:m,row:r,lives:ls}=x;
    const old=mode==='base'&&!!process.argv[3];
    assert.deepEqual([r.route,r.seed,r.auto,m.experiment],['mirror',seed,auto,old?'trial':modes[mode]]);
    if(mode==='base') {
        const previous=original.find(x=>+x.seed===seed&&+x.auto===auto);
        for(const key of ['within23','reached','years','lives','deaths','retires','falls'])
            assert.equal(r[key],Number(previous[key]),'Не совпадает контрольный старт '+seed+'/'+auto+' '+key);
    }
    const paired=mode==='genius'||mode==='matched';
    const body=mode==='genius'?'sect_genius':'wandering_warrior';
    const prep=paired?m.prepLives:3;
    assert.equal(r.within23,+(r.reached&&r.years<=16560));
    assert.equal(r.years,sum(ls,l=>l.years));
    assert.equal(ls.length,m.trace.length);
    assert.equal(r.falls,sum(m.trace,t=>t.setbacks.length));
    const preparation=sum(ls.slice(0,prep),l=>l.years);
    if(paired) {
        assert.ok(prep>=5);
        assert.equal(preparation,m.prepYears);
        assert.equal(m.receivedLife,prep+1);
        assert.ok(Number(ls[prep-1].end)>=7.1);
        assert.ok(m.prepDaoLimit>=16);
    }
    const rows=ls.slice(prep).map(l=>{
        const t=m.trace[l.life-1];
        const entry=t.joins.find(j=>j.sect===hidden);
        const inSchool=!!entry;
        assert.equal(inSchool,l.sect===hidden);
        if(mode==='genius'&&l.body===body) {
            assert.deepEqual(t.joins.map(j=>j.sect),[hidden]);
            // Память Пути II и выше может поднять саму стартовую ступень.
            assert.equal(entry.stage,Math.max(1,t.levels.pathMemory||0)+'.1');
            assert.equal(entry.dao,0);
            if(l.life===prep+1) assert.equal(entry.stage,'1.1');
        }
        if(inSchool&&body!=='sect_genius') assert.equal(entry.stage,'7.1');
        const attempts=t.attempts.filter(a=>a.sect===hidden);
        const first=attempts.find(a=>a.at==='7.1');
        const falls=t.setbacks.filter(s=>s.sect===hidden);
        const initial=falls[0];
        const activations=falls.filter(s=>old?s.guard:s.spent);
        const proc=activations[0];
        if(!old) assert.ok(activations.length<=1);
        if(proc?.mastery===4) {
            assert.ok(!['bot','base'].includes(mode));
            assert.ok(proc.recovering&&!proc.used);
        }
        const data={
            mode,seed,auto,life:l.life,body:l.body,stars:t.stars,slots:l.slots,
            entry:entry?.stage,entryAge:entry?.age,entryDao:entry?.dao,
            first71Age:first?.age,first71Mastery:first?.mastery,first71Chance:first?.chance,
            first71Risk:first?.risk,first71Shield:first?+first.remaining:null,first71Techs:first?.techs.join('|'),
            years71:l.stage['7.1']?.years??0,daoOnly71:l.stage['7.1']?.waitingDaoOnly??0,
            firstMirror:attempts.find(a=>a.mirror)?.at,firstFall:initial?.at,
            falls:l.falls,hiddenFalls:falls.length,shield:proc?.mastery,shieldAt:proc?.at,
            shieldAge:proc?.age,shieldTo:proc?.to,shieldLimit:proc?.after,
            laterFalls:proc?falls.length-1-falls.indexOf(proc):null,
            yearsAfterShield:proc?l.years-proc.age:null,
            years:l.years,peak:l.peak,end:l.end,reason:l.reason
        };
        journal.push(data);
        return data;
    });
    const joined=rows.filter(l=>l.entry);
    if(paired) {
        assert.equal(joined.length,m.hiddenStarts.length);
        assert.equal(rows.filter(l=>l.body===body).length,m.geniusAttempts);
        assert.equal(rows.filter(l=>l.body!==body).length,m.geniusRecoveries);
        assert.ok(m.hiddenStarts.every(s=>s.direct===(mode==='genius')));
    }
    if(r.reached) {
        assert.deepEqual([r.body,r.school,ls.at(-1).end],[body,hidden,'10.1']);
        assert.ok(m.mirror);
    }
    const outside=rows.filter(l=>l.body!==body);
    const late=joined.filter(l=>Math.floor(+l.firstFall)===7);
    const result={mode,seed,auto,within23:r.within23,reached:r.reached,stop:r.stop,years:r.years,
        prepLives:prep,prepYears:preparation,afterPrep:r.years-preparation,
        lives:r.lives,deaths:r.deaths,retires:r.retires,falls:r.falls,
        firstLifeYears:rows[0].years,finalLifeYears:r.reached?rows.at(-1).years:null,
        firstLifeSuccess:+(rows[0].reason==='target'),firstLifeMastery71:rows[0].first71Mastery,
        beforeJoinDeaths:rows.filter(l=>l.reason==='death'&&!l.entry).length,
        firstLifeBeforeJoinDeath:+(!rows[0].entry&&rows[0].reason==='death'),
        entries:joined.length,entryStage:joined[0]?.entry,firstEntryAge:joined[0]?.entryAge,firstEntryDaoLimit:m.prepDaoLimit,
        returnLives:outside.length,returnYears:sum(outside,l=>l.years),
        deathsBelow7:joined.filter(l=>l.reason==='death'&&+l.peak<7).length,
        deathsPeak7:joined.filter(l=>l.reason==='death'&&Math.floor(+l.peak)===7).length,
        firstFall7:late.length,finishAfterFall7:late.filter(l=>l.reason==='target').length,
        four:joined.filter(l=>l.shield===4).length,
        five:joined.filter(l=>l.shield===5).length,
        fourFinish:joined.filter(l=>l.shield===4&&l.reason==='target').length,
        maxFalls:Math.max(...rows.map(l=>l.falls)),swaps:r.swaps};
    results.push(result);
    return result;
}

for(const auto of [0,1]) for(let seed=1;seed<=20;seed++) {
    const group={};
    for(const mode of Object.keys(modes)) {
        const dir=mode==='base'&&process.argv[3]||path.join(root,mode);
        const x=JSON.parse(fs.readFileSync(path.join(dir,'mirror-'+seed+'-'+auto+'.json'),'utf8'));
        group[mode]=x;
        collect(x,mode,seed,auto);
        assert.deepEqual(x.lives.slice(0,3),group.base.lives.slice(0,3));
    }
    const n=group.genius.meta.prepLives;
    assert.equal(n,group.matched.meta.prepLives);
    assert.deepEqual(group.genius.lives.slice(0,n),group.matched.lives.slice(0,n));
    assert.deepEqual(group.genius.meta.prepRecords,group.matched.meta.prepRecords);
    assert.deepEqual(group.genius.meta.karmaLives.slice(0,n),group.matched.meta.karmaLives.slice(0,n));
    // Даже при прежнем журнале исходы обязаны совпасть, если в паре не сработала защита четырёх.
    for(const [a,b] of [['guard','base'],['trained','bot']]) {
        if(!group[a].meta.trace.some(t=>t.setbacks.some(s=>s.spent&&s.mastery===4))) {
            assert.deepEqual(group[a].lives,group[b].lives);
        }
    }
}

for(const mode of Object.keys(modes)) for(const auto of [0,1,null]) {
    const xs=results.filter(r=>r.mode===mode&&(auto==null||r.auto===auto));
    const ls=journal.filter(l=>l.mode===mode&&(auto==null||l.auto===auto)&&l.entry);
    const entries=ls.filter(l=>l.first71Age!=null);
    const wins=xs.filter(x=>x.reached);
    const s=k=>sum(xs,x=>x[k]);
    const med=k=>median(xs.map(x=>x[k]));
    const other={guard:'base',bot:'base',trained:'guard',genius:'matched'}[mode];
    const pairs=other?xs.map(x=>[x,results.find(r=>r.mode===other&&r.seed===x.seed&&r.auto===x.auto)]):[];
    const delta=pairs.filter(([x,y])=>x.reached&&y.reached).map(([x,y])=>x.years-y.years);
    console.log(mode,auto??'all',JSON.stringify({
        time:clock(median(wins.map(w=>w.years))),within:s('within23'),reached:wins.length,
        prep:clock(med('prepYears')),post:clock(median(wins.map(w=>w.afterPrep))),
        lives:med('lives'),deaths:med('deaths'),retires:med('retires'),falls:med('falls'),
        totalDeaths:s('deaths'),totalFalls:s('falls'),worst:Math.max(...xs.map(x=>x.maxFalls)),
        slots4:s('four'),slots5:s('five'),won4:s('fourFinish'),firstLife:s('firstLifeSuccess'),
        firstFall7:s('firstFall7'),finish7:s('finishAfterFall7'),
        firstDeathBefore:s('firstLifeBeforeJoinDeath'),first3:xs.filter(x=>x.firstLifeMastery71>=3).length,
        first71:xs.filter(x=>x.firstLifeMastery71!=null).length,entries:ls.length,
        first71Age:clock(median(entries.map(l=>l.first71Age))),time71:clock(median(entries.map(l=>l.years71))),
        daoOnly71:clock(median(entries.map(l=>l.daoOnly71))),diedEarly:s('deathsBelow7'),
        recovery:s('returnLives'),recoveryTime:clock(med('returnYears')),
        chance:median(entries.map(l=>l.first71Chance)),risk:median(entries.map(l=>l.first71Risk)),
        shieldLeft:sum(entries,e=>e.first71Shield),rolls:entries.length,
        gain:pairs.filter(([x,y])=>x.within23>y.within23).length,loss:pairs.filter(([x,y])=>x.within23<y.within23).length,
        faster:delta.filter(x=>x<0).length,pairs:delta.length,diff:clock(median(delta))
    }));
}
write('mirror-recovery-runs',results);
write('mirror-recovery-lives',journal);
