'use strict';
// node docs/beta_walls/mirror-report.cjs <trial> <fixed> <mirrorWarrior> <mirrorSlots>
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const modes=['trial','fixed','mirrorWarrior','mirrorSlots'];
const dirs=process.argv.slice(2);
assert.equal(dirs.length,modes.length,'Укажите папки четырёх серий в порядке из mirror-study.md');
const school='hidden_hermit', warrior='wandering_warrior';
const total=(xs,f)=>xs.reduce((a,x)=>a+Number(f(x)),0);
const count=(xs,f)=>xs.filter(f).length;
const median=xs=>{
    const v=xs.slice().sort((a,b)=>a-b);
    return v.length?(v[(v.length-1)>>1]+v[v.length>>1])/2:null;
};
const clock=y=>{
    if(y===null) return '—';
    const m=Math.round(Math.abs(y)/12);
    return (y<0?'-':'')+Math.floor(m/60)+':'+String(m%60).padStart(2,'0');
};
function readCSV(name) {
    const [head,...rows]=fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8').trimEnd().split(/\r?\n/);
    const keys=head.split(',');
    return rows.filter(s=>s.startsWith('mirror,')).map(s=>{
        const cells=s.split(',');
        assert.equal(cells.length,keys.length);
        return Object.fromEntries(keys.map((k,i)=>[k,cells[i]]));
    });
}
function writeCSV(name,rows) {
    const keys=Object.keys(rows[0]);
    const lines=rows.map(r=>keys.map(k=>{
        const v=String(r[k]??'');
        assert.doesNotMatch(v,/[,"\r\n]/);
        return v;
    }).join(','));
    fs.writeFileSync(path.join(__dirname,name+'.csv'),[keys.join(','),...lines,''].join('\n'));
}
const pairs=readCSV('karma-pairs');
const runs=[],lives=[];
function record(x,mode,seed,auto) {
    const {row:r,lives:ls,meta:m}=x;
    assert.deepEqual([r.route,r.seed,r.auto,m.experiment],['mirror',seed,auto,mode]);
    assert.equal(r.within23,+(r.reached&&r.years<=16560));
    assert.equal(m.trace.length,ls.length);
    assert.equal(total(ls,l=>l.years),r.years);
    assert.equal(total(m.trace,t=>t.setbacks.length),r.falls);
    if(r.reached) assert.deepEqual([ls.at(-1).sect,ls.at(-1).body,ls.at(-1).end],[school,warrior,'10.1']);
    const attemptLives=ls.slice(3).map(l=>{
        const t=m.trace[l.life-1],k=m.karmaLives[l.life-1];
        assert.equal(t.life,l.life);
        assert.equal(l.falls,t.setbacks.length);
        if(k.prepaidStar) {
            assert.equal(mode,'mirrorWarrior');
            assert.deepEqual([l.body,k.prepaidStar,k.spentBody,t.stars],[warrior,40,40,1]);
        }
        const join=t.joins.find(j=>j.sect===school);
        const first=t.attempts.find(a=>a.sect===school&&a.at==='7.1');
        const rolls7=t.attempts.filter(a=>a.sect===school&&Math.floor(+a.at)===7);
        const age=t.setbacks.find(s=>s.guard);
        const fall=t.setbacks.find(s=>s.sect===school);
        const last=t.setbacks.at(-1);
        const mirror=t.attempts.find(a=>a.mirror);
        const death=l.reason==='death';
        const s=l.stage['7.1']||{};
        const data={mode,seed,auto,life:l.life,body:l.body,stars:t.stars,slots:l.slots,
            book:k.bookId||'',karmaLeft:t.karma,join:join?.stage,ageAtJoin:join?.age,
            daoAtJoin:join?.dao,years:l.years,peak:l.peak,end:l.end,reason:l.reason,years71:s.years||0,daoOnly71:s.waitingDaoOnly||0,
            masteryAtFirst71:first?.mastery,maxMastery7:rolls7.length?Math.max(...rolls7.map(a=>a.mastery)):null,
            firstMirrorRoll:mirror?.at,ageGuard:age?.at,
            falls:t.setbacks.length,firstHiddenFall:fall?.at,firstTo:fall?.to,firstMastery:fall?.mastery,
            firstAge:fall?.age,firstLimit:fall?.after,firstLostDao:fall?.lostDao,lastFall:last?.at,lastMastery:last?.mastery,after:last?.to,
            age:last?.age,newLimit:last?.after,deathBeforeJoin:+(death&&!join),
            deathPeak7:+(death&&join!=null&&Math.floor(Number(l.peak))===7),
            deathPeak8plus:+(death&&join!=null&&Number(l.peak)>=8)};
        lives.push(data);
        return data;
    });
    const first=attemptLives[0];
    const row={mode,seed,auto,reached:r.reached,within23:r.within23,stop:r.stop,years:r.years,
        lives:r.lives,deaths:r.deaths,retires:r.retires,falls:r.falls,prepYears:total(ls.slice(0,3),l=>l.years),
        stars4:first.stars,slots4:first.slots,book4:first.book,join4:first.join,peak4:first.peak,
        firstFall7:count(attemptLives,l=>Math.floor(+l.firstHiddenFall)===7),
        survived7:count(attemptLives,l=>Math.floor(+l.firstHiddenFall)===7&&l.reason==='target'),
        finish4:+(first.reason==='target'),guard4:+!!first.ageGuard,
        guarded:count(attemptLives,l=>l.ageGuard),mirrorRollLives:count(attemptLives,l=>l.firstMirrorRoll)};
    for(const key of ['deathBeforeJoin','deathPeak7','deathPeak8plus','years71','daoOnly71'])
        row[key]=total(attemptLives,l=>l[key]);
    assert.equal(row.deathBeforeJoin+row.deathPeak7+row.deathPeak8plus,count(ls.slice(3),l=>l.reason==='death'));
    runs.push(row);
    return row;
}
for(const auto of [0,1]) for(let seed=1;seed<=20;seed++) {
    const pair=pairs.find(r=>+r.seed===seed&&+r.auto===auto);
    const data=dirs.map(d=>JSON.parse(fs.readFileSync(path.join(d,'mirror-'+seed+'-'+auto+'.json'),'utf8')));
    for(let i=0;i<data.length;i++) {
        const row=record(data[i],modes[i],seed,auto);
        if(!i) for(const key of ['years','reached','within23','lives','deaths','retires','falls'])
            assert.equal(row[key],Number(pair['new_'+key]),'Изменился исход контрольного старта '+seed+'/'+auto);
        if(i>=2) assert.deepEqual(data[i].lives.slice(0,3),data[0].lives.slice(0,3));
    }
}
for(const mode of modes) for(const auto of [0,1]) {
    const group=runs.filter(r=>r.mode===mode&&r.auto===auto);
    const sum=k=>total(group,r=>r[k]);
    const prev=r=>runs.find(z=>z.seed===r.seed&&z.auto===auto&&z.mode==='trial');
    const deltas=group.filter(r=>r.reached&&prev(r).reached).map(r=>r.years-prev(r).years);
    const at23=group.map(r=>r.within23-prev(r).within23);
    console.log(mode,auto,JSON.stringify({
        within23:sum('within23'),reached:sum('reached'),time:clock(median(group.filter(r=>r.reached).map(r=>r.years))),
        gained:count(at23,d=>d>0),lost:count(at23,d=>d<0),faster:count(deltas,d=>d<0),
        paired:deltas.length,delta:clock(median(deltas)),stars4:sum('stars4'),five4:count(group,r=>r.slots4>=5),
        finish4:sum('finish4'),firstFall7:sum('firstFall7'),survived7:sum('survived7'),guard4:sum('guard4'),guarded:sum('guarded'),beforeJoin:sum('deathBeforeJoin'),
        peak7:sum('deathPeak7'),higher:sum('deathPeak8plus'),deaths:sum('deaths'),falls:sum('falls'),
        years71:sum('years71'),daoOnly71:sum('daoOnly71')
    }));
}
writeCSV('mirror-runs',runs);
writeCSV('mirror-lives',lives);
