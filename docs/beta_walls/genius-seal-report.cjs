'use strict';
// node docs/beta_walls/genius-seal-report.cjs OUT_SEAL [OUT_SECOND] [OUT_HOLD]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {collect,inspect,body,clock,csv,limit,median,sum}=require('./genius-rows.cjs');
const [out,second=out,hold=out]=process.argv.slice(2);
const locations={second,hold,hold2:hold,seal:out};
const modes=Object.keys(locations);
const rows=[],lives=[],pairs=[];
const counts=(a,k)=>sum(a,r=>r[k]);
const key=(mode,seed,auto)=>[mode+'-hidden',seed,auto].join(',');
const [header,...lines]=fs.readFileSync(path.join(__dirname,'genius-hold-runs.csv'),'utf8').trimEnd().split(/\r?\n/);
const cols=header.split(',');
const baseline=new Map(lines.filter(l=>l.split(',')[0].endsWith('-hidden')).map(l=>{
    const f=l.split(',');
    return [f.slice(0,3).join(','),Object.fromEntries(cols.map((k,i)=>[k,f[i]]))];
}));
assert.equal(baseline.size,120);
const hasSeal=a=>a.techs.includes('body_sect_prodigy');
const wears=a=>['solitude_breath','dao_heart_mirror'].every(id=>a.techs.includes(id));
function analyze(x,mode,seed,auto){
    const {meta:m}=x,logs=[];
    const r=collect(x,mode+'-hidden',seed,auto,{logs});
    inspect(x,r,logs);
    const heroes=logs.filter(l=>l.body===body);
    const fresh=mode==='seal';
    assert.equal(m.geniusStudy.holdFrom,({hold:0,hold2:2})[mode]);
    if(fresh) assert.deepEqual(Object.keys(m.sealLog).map(Number),heroes.map(l=>l.life));
    for(const l of heroes){
        const {attempts:a,setbacks:f}=m.trace[l.life-1];
        const late=a.filter(t=>+t.at>=7);
        const first61=a.find(t=>t.at==='6.1'),first71=a.find(t=>t.at==='7.1');
        assert.equal(l.rolls71,late.length);
        assert.ok(a.every(t=>t.techs.length<=t.slots&&new Set(t.techs).size===t.techs.length));
        assert.equal(m.geniusLog[l.life].released||0,0);
        Object.assign(l,{reach61:+!!first61,seal61:+!!(first61&&hasSeal(first61)),
            rollsSix:sum(a,t=>t.at.startsWith('6.')),fallsSix:sum(f,t=>t.at.startsWith('6.')),
            reach71:+!!first71,four71:+(first71?.mastery>=4),reach81:+a.some(t=>t.at==='8.1'),
            equipped71:sum(late,wears),mastered4:sum(late,t=>t.mastery>=4),
            falls4:sum(f,t=>t.mastery>=4),falls5:sum(f,t=>t.mastery>=5),spentGuard:sum(f,t=>t.spent)});
        if(!fresh) continue;
        const {four,mirror,lock}=m.sealLog[l.life];
        if(lock) {
            assert.ok(mirror&&four&&four.mastery>=4);
            assert.ok(lock.age>=Math.max(four.age,mirror.age));
            assert.ok(lock.rolls>=Math.max(four.rolls,mirror.rolls));
        }
        const pre=a.filter(t=>!t.learnedMirror),after=a.filter(t=>t.locked);
        assert.ok(a.every((t,i)=>t.locked===(!!lock&&i>=lock.rolls)));
        assert.ok(after.every(t=>t.learnedMirror));
        const first=after[0], recovered=after.find(t=>t.mastery>=4);
        const demons=after.filter(t=>t.result==='demon');
        const earlyFalls=after.slice(0,recovered?after.indexOf(recovered):after.length).filter(t=>t.result==='demon');
        const event=t=>[t.at,t.age,t.mastery];
        assert.deepEqual(a.filter(t=>t.result==='demon').map(event),f.map(event));
        assert.ok(a.every(t=>!t.mirror||t.mirror==='moon_lake'));
        Object.assign(l,{mirror:+!!mirror,mirrorAge:mirror?.age,mirrorStage:mirror?.at,
            four:+!!four,fourAge:four?.age,fourStage:four?.at,locked:+!!lock,
            lockAge:lock?.age,lockStage:lock?.at,lockCount:lock?.mastery,lockSlots:lock?.slots,
            waitForFour:+!!(lock&&four.age>mirror.age),waitForMirror:+!!(lock&&mirror.age>four.age),
            beforeMirror:pre.length,withSeal:sum(pre,hasSeal),afterLock:after.length,
            withPair:sum(after,wears),withFour:sum(after,t=>t.mastery>=4),
            firstAfter:+!!first,firstFour:+(first?.mastery>=4),firstCount:first?.mastery,
            regained:first&&first.mastery<4&&recovered?recovered.age-first.age:null,
            fallsBeforeMirror:sum(pre,t=>t.result==='demon'),
            fallsBeforeMirrorSix:sum(pre,t=>t.result==='demon'&&t.at.startsWith('6.')),
            fallsStillWaiting:sum(a,t=>t.result==='demon'&&t.learnedMirror&&!t.locked),
            exposed:earlyFalls.length,exposedLives:+!!earlyFalls.length,
            fallsLocked:demons.length,fourLocked:sum(demons,t=>t.mastery>=4),
            lostDaoLocked:sum(f.slice(f.length-demons.length),t=>t.lostDao>0),
            firstLost:+!!(first&&lock.mastery>=4&&first.mastery<4),
            firstAtFour:+!!(first&&lock.mastery>=4),
            earlyLock:+!!(lock&&+lock.at<7),beforeII:+!!(lock&&l.stars<2),
            lockOnII:+!!(lock&&l.stars>=2),lateWithLock:sum(late,t=>t.locked),lateNoMirror:sum(late,t=>!t.learnedMirror),
            lateOnlyMirror:sum(late,t=>t.learnedMirror&&!t.locked)});
        lives.push(l);
    }
    const total=k=>counts(heroes,k),first=heroes[0];
    Object.assign(r,{mode,swaps:x.row.swaps,first61:first.reach61,seal61:first.seal61,firstRoll71:first.reach71,
        firstFour71:first.four71,rollsSix:total('rollsSix'),fallsSix:total('fallsSix'),first8:first.reach81,heroFalls:total('falls'),falls4:total('falls4'),
        falls5:total('falls5'),guard:total('spentGuard'),lateRolls:total('rolls71'),bothEquipped:total('equipped71'),
        wornOnII:sum(heroes,l=>l.stars>=2?l.equipped71:0),mastery4:total('mastered4'),
        locks:fresh?total('locked'):null,pre:fresh?total('beforeMirror'):null,
        wornSeal:fresh?total('withSeal'):null,after:fresh?total('afterLock'):null,wornPair:fresh?total('withPair'):null});
    assert.ok(r.two71<=r.wornOnII);
    if(!fresh){
        const old=baseline.get(key(mode,seed,auto));
        for(const [k,v] of Object.entries(r))if(Object.hasOwn(old,k))
            assert.equal(String(v??''),old[k],key(mode,seed,auto)+' '+k);
    }
    rows.push(r);
    return r;
}
for(let seed=1;seed<=20;seed++) for(const auto of [0,1]){
    let start;
    const cases={};
    for(const mode of modes){
        const file=path.join(locations[mode],mode+'-hidden-'+seed+'-'+auto+'.json');
        const x=JSON.parse(fs.readFileSync(file,'utf8'));
        const r=cases[mode]=analyze(x,mode,seed,auto);
        const n=r.prepLives;
        const prep=[x.lives.slice(0,n),x.meta.karmaLives.slice(0,n),x.meta.trace.slice(0,n),x.meta.trace[n].joins];
        start??=prep;
        assert.deepEqual(prep,start,key(mode,seed,auto)+' подготовка и вступление');
    }
    const r=cases.seal;
    for(const mode of modes.slice(0,-1)){
        const o=cases[mode];
        pairs.push({against:mode,seed,auto,oldReached:o.reached,newReached:r.reached,oldWithin:o.within23,
            newWithin:r.within23,oldYears:o.years,newYears:r.years,oldFalls:o.falls,newFalls:r.falls,
            oldSwaps:o.swaps,newSwaps:r.swaps,oldStars:o.peakStars,newStars:r.peakStars,
            deltaYears:r.reached&&o.reached?r.years-o.years:null,
            delta23:Math.min(limit,r.years)-Math.min(limit,o.years),
            deltaWin:r.within23-o.within23,oldFirst71:o.firstRoll71,newFirst71:r.firstRoll71});
    }
}
function metrics(a) {
    const s=k=>counts(a,k);
    const med=k=>median(a.map(r=>r[k]));
    const hit=a.filter(r=>r.reached);
    return {within:s('within23'),reached:hit.length,time:clock(median(hit.map(r=>r.years))),
        modes:[0,1].map(m=>sum(a,r=>r.auto===m&&r.within23)),
        deaths:med('deaths'),retires:med('retires'),falls:med('falls'),lives:med('lives'),
        fallsAll:s('falls'),heroFalls:s('heroFalls'),swaps:med('swaps'),clicks:med('clicks'),
        stars:[1,2,3].map(n=>sum(a,r=>r.peakStars>=n)),
        stars23:[1,2,3].map(n=>sum(a,r=>r.peakStars>=n&&r['star'+n+'Year']<=limit)),
        winStars:[0,1,2,3].map(n=>sum(a,r=>r.within23&&r.winStars===n)),
        first:['first61','seal61','firstRoll71','firstFour71','first8','firstReached94','firstWin'].map(s),
        heroLives:s('geniusLives'),six:[s('rollsSix'),s('fallsSix')],onII:['rolls71','wornOnII','one71','two71'].map(s),
        with8:sum(a,r=>r.two71>0),late:['lateRolls','bothEquipped','mastery4'].map(s),
        falls4:s('falls4'),falls5:s('falls5'),guard:s('guard'),stop:[...new Set(a.map(r=>r.stop))],
        byAuto:[0,1].map(j=>{
            const b=a.filter(r=>r.auto===j);
            return [counts(b,'within23'),counts(b,'reached'),clock(median(b.filter(r=>r.reached).map(r=>r.years)))];
        })};
}
function paired(a){
    const hits=a.filter(p=>p.deltaYears!==null);
    const diffs=hits.map(p=>p.deltaYears);
    // Две настройки удобств для одного сида не являются независимыми.
    const delta=Array.from({length:20},(_,i)=>counts(a.filter(p=>p.seed===i+1),'deltaWin')/2);
    return {both:hits.length,faster:diffs.filter(n=>n<0).length,slower:diffs.filter(n=>n>0).length,
        same:diffs.filter(n=>n===0).length,median:clock(median(diffs)),
        cappedMinutes:Math.round(counts(a,'delta23')/a.length/12),
        gain:sum(a,p=>p.deltaWin>0),loss:sum(a,p=>p.deltaWin<0),
        shared:sum(a,p=>p.oldWithin&&p.newWithin),
        seeds:[delta.filter(x=>x>0).length,delta.filter(x=>x<0).length,delta.filter(x=>x===0).length],
        more71:sum(a,p=>p.newFirst71&&!p.oldFirst71),less71:sum(a,p=>p.oldFirst71&&!p.newFirst71)};
}
function stats(ls){
    const keys=['mirror','four','locked','earlyLock','beforeII','lockOnII','waitForFour','waitForMirror',
        'beforeMirror','withSeal','afterLock','withPair','withFour','firstAfter','firstFour','firstAtFour',
        'firstLost','fallsBeforeMirror','fallsBeforeMirrorSix','fallsStillWaiting','exposed','exposedLives','fallsLocked','fourLocked','lostDaoLocked','lateWithLock','lateNoMirror','lateOnlyMirror','rolls71','two71','falls','falls4'];
    return {lives:ls.length,...Object.fromEntries(keys.map(k=>[k,counts(ls,k)])),
        regainedCount:sum(ls,l=>l.regained!=null),regainedMedian:median(ls.map(l=>l.regained)),
        lateLocks:sum(ls,l=>l.locked&&+l.lockStage>=8),
        firstSmall:sum(ls,l=>l.firstCount===3),firstLow:sum(ls,l=>l.firstCount<3),
        mirrorAge:median(ls.map(l=>l.mirrorAge)),lockAge:median(ls.map(l=>l.lockAge)),
        fourAge:median(ls.map(l=>l.fourAge)),
        afterFour:median(ls.filter(l=>l.locked).map(l=>l.lockAge-l.fourAge)),
        lockBelow:sum(ls,l=>l.locked&&l.lockCount<4)};
}
const result={totals:{},pairs:{},seal:stats(lives),slots:{},stars:{}};
for(const mode of modes){
    result.totals[mode]=metrics(rows.filter(r=>r.mode===mode));
    if(mode!=='seal')result.pairs[mode]=paired(pairs.filter(p=>p.against===mode));
}
for(const n of new Set(lives.filter(l=>l.locked).map(l=>l.lockSlots))){
    const a=lives.filter(l=>l.lockSlots===n);
    result.slots[n]=[a.length,...['firstAtFour','firstLost','afterLock','withFour'].map(k=>counts(a,k))];
}
for(let n=0;n<4;n++){
    const a=lives.filter(l=>l.stars===n);
    result.stars[n]=[a.length,...['four','mirror','locked','firstAtFour','firstLost','rolls71','lateWithLock','two71'].map(k=>counts(a,k))];
}
const d=result.seal;
assert.equal(d.falls,d.fallsBeforeMirror+d.fallsStillWaiting+d.fallsLocked);
assert.equal(d.beforeMirror,d.withSeal);
assert.equal(d.afterLock,d.withPair);
csv('genius-seal-runs',rows);
csv('genius-seal-pairs',pairs);
csv('genius-seal-lives',lives);
console.log(JSON.stringify(result));
