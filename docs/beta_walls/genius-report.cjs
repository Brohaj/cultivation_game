'use strict';
// node docs/beta_walls/genius-report.cjs OUT [архив Гения из mirror-recovery] [--partial]
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {clock,csv,limit,median,sum,body,collect}=require('./genius-rows.cjs');
const [dir,...args]=process.argv.slice(2);
const archive=args.find(x=>!x.startsWith('--')), partial=args.includes('--partial');
const [head,...history]=fs.readFileSync(path.join(__dirname,'mirror-recovery-runs.csv'),'utf8').trimEnd().split(/\r?\n/);
const fields=head.split(',');
const baseline=history.filter(l=>l.startsWith('genius,')).map(row=>{
    const data=row.split(',');
    return Object.fromEntries(fields.map((f,i)=>[f,data[i]]));
});
assert.equal(baseline.length,40);
const runs=[],logs=[],pairs=[];
const studyGroups=['legacy-hidden','normal-hidden','normal-circle','normal-cult','normal-flame','normal-lake','normal-jade','save-hidden','fast-hidden'];
function pair(key,left,right) {
    const complete=left.reached&&right.reached;
    pairs.push({key,seed:left.seed,auto:left.auto,left:left.key,right:right.key,
        leftWithin:left.within23,rightWithin:right.within23,leftStop:left.stop,rightStop:right.stop,
        leftYears:left.years,rightYears:right.years,deltaYears:complete?left.years-right.years:null,
        leftStars:left.peakStars,rightStars:right.peakStars,
        leftFalls:left.falls,rightFalls:right.falls,leftDeaths:left.deaths,rightDeaths:right.deaths});
}

for(let seed=1;seed<=20;seed++) for(const auto of [0,1]) {
    const group={},snap={};
    for(const key of studyGroups) {
        const file=archive&&key==='legacy-hidden'?path.join(archive,'mirror-'+seed+'-'+auto+'.json'):
            path.join(dir,key+'-'+seed+'-'+auto+'.json');
        if(partial&&!fs.existsSync(file))continue;
        const x=JSON.parse(fs.readFileSync(file,'utf8'));
        const r=group[key]=collect(x,key,seed,auto,{logs,baseline});
        runs.push(r);
        const b=snap['legacy-hidden'];
        const n=x.meta.prepLives;
        if(b) {
            assert.equal(n,b.meta.prepLives);
            assert.deepEqual(x.lives.slice(0,n),b.lives.slice(0,n));
            assert.deepEqual(x.meta.karmaLives.slice(0,n),b.meta.karmaLives.slice(0,n));
            if(key.endsWith('-hidden'))assert.deepEqual(x.lives[n],b.lives[n]);
        }
        snap[key]=x;
    }
    const compare=(name,l,r)=>{if(group[l]&&group[r]) pair(name,group[l],group[r]);};
    compare('new-vs-old','normal-hidden','legacy-hidden');
    compare('circle-vs-none','normal-circle','normal-cult');
    compare('save-vs-normal','save-hidden','normal-hidden');
    compare('fast-vs-save','fast-hidden','save-hidden');
    if(snap['normal-circle']&&snap['normal-cult']) {
        const c=snap['normal-circle'].meta,n=snap['normal-cult'].meta;
        const first=c.receivedLife,when=c.geniusLog[first].unlockedAt;
        assert.equal(when,n.geniusLog[first].unlockedAt);
        assert.ok(when>0 && c.geniusLog[first].active16>0);
        const before=m=>m.trace[first-1].attempts.filter(a=>a.age<when);
        assert.deepEqual(before(c),before(n));
    }
}

for(const key of studyGroups) {
    const group=runs.filter(r=>r.key===key);
    if(!group.length)continue;
    const finished=group.filter(r=>r.reached);
    const s=k=>sum(group,r=>r[k]);
    const med=k=>median(group.map(r=>r[k]));
    const hit=group.filter(r=>r.peakStars===3);
    const bought=n=>group.filter(r=>r.peakStars>=n).length;
    const timed=n=>group.filter(r=>r.peakStars>=n&&r['star'+n+'Year']<=limit).length;
    console.log(key,group.length,JSON.stringify({within:s('within23'),
        starsAt23:[0,1,2,3].map(n=>sum(group,r=>r.within23&&r.winStars===n)),
        split:[0,1].map(a=>sum(group,r=>r.auto===a?r.within23:0)),end:s('reached'),
        time:clock(median(finished.map(r=>r.years))),deaths:med('deaths'),retires:med('retires'),
        falls:med('falls'),lives:med('lives'),sumDeaths:s('deaths'),sumFalls:s('falls'),
        stars:[1,2,3].map(bought),by23:[1,2,3].map(timed),wins3:sum(hit,r=>r.reached),
        wins3by23:sum(hit,r=>r.within23),used3:sum(hit,r=>r.thirdRolls>0),
        median1:clock(med('star1Year')),median2:clock(med('star2Year')),
        time3:clock(median(hit.map(r=>r.star3Year))),wonFirst:s('firstWin'),earlyWins:s('winBeforeFourth'),
        back:clock(med('returnYears')),otherLives:s('returnLives'),otherYears:s('returnYears'),
        firstOnLower:s('earlyStar1'),early:s('earlyReturns'),
        any8:sum(group,r=>r.twoMin>0),maybe8:sum(group,r=>r.twoMax>0),rolls:s('level2plusRolls'),
        one:s('oneMin'),two:s('twoMin'),boost:[s('boostMin'),s('boostMax')],
        chances:sum(group,r=>r.thirdWindows>0),miss:sum(group,r=>r.missedWindows>0),
        karmaOnII:med('mostLeftOnII'),thirdChance:sum(group,r=>r.geniusLives>=4),
        usedCircle:sum(group,r=>r.circleRolls>0),cap:sum(group,r=>r.rollsAt16>0),
        pact:sum(group,r=>r.bargains>0),bargains:s('bargains'),devoured:s('devoured'),
        suppressed:s('suppressed'),tainted:s('tainted'),cleansed:s('cleansed')}));
}
for(const key of new Set(pairs.map(r=>r.key))) {
    const a=pairs.filter(r=>r.key===key),both=a.filter(r=>r.deltaYears!=null);
    console.log(key,a.length,JSON.stringify({gained:sum(a,r=>r.leftWithin>r.rightWithin),
        lost:sum(a,r=>r.leftWithin<r.rightWithin),both:both.length,faster:sum(both,r=>r.deltaYears<0),
        slower:sum(both,r=>r.deltaYears>0),equal:sum(both,r=>r.deltaYears===0),
        median:clock(median(both.map(r=>r.deltaYears)))}));
}
function render(out,source) {
    const keys=['key','seed','auto','within23','reached','years','deaths','retires','falls','peakStars','thirdBy23','star3Year'];
    const values=source.map(row=>keys.map(k=>row[k]));
    const data=JSON.stringify(values)+'.map(row=>Object.fromEntries('+JSON.stringify(keys)+'.map((k,i)=>[k,row[i]])))';
    const html=fs.readFileSync(path.join(__dirname,'genius-template.html'),'utf8');
    assert.ok(html.includes('/*GENIUS_DATA*/'));
    fs.writeFileSync(out,html.replace('/*GENIUS_DATA*/',()=>data));
}
if(!partial) {
    assert.equal(runs.length,360);
    assert.equal(pairs.length,160);
    assert.ok(logs.filter(l=>l.body===body).every(l=>l.guaranteed===null||l.guaranteed>=0));
    assert.ok(runs.every(r=>!r.peakStars||r.peakStars<3||r.thirdWindows>0));
    csv('genius-runs',runs);
    csv('genius-lives',logs);
    csv('genius-pairs',pairs);
    render(path.join(__dirname,'genius.html'),runs);
}
