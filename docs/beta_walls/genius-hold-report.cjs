'use strict';
// node docs/beta_walls/genius-hold-report.cjs OUT [архив second] [--partial]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {collect,inspect,body,clock,csv,limit,median,sum}=require('./genius-rows.cjs');
const [dir,...args]=process.argv.slice(2);
const archive=args.find(x=>!x.startsWith('--'))??dir,partial=args.includes('--partial');
const skills={
    hidden:['solitude_breath','dao_heart_mirror'],
    circle:['void_absorption','soul_devour'],cult:['void_absorption','soul_devour'],
    flame:['blazing_fist','flame_tempering'],lake:['moon_cleansing','moon_elixir_body'],
    jade:['jade_meditation','jade_barrier']
};
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const rowKey=(group,seed,auto)=>[group,seed,auto].join('-');
const [fields,...lines]=fs.readFileSync(path.join(__dirname,'genius-second-runs.csv'),'utf8').trimEnd().split(/\r?\n/);
const cols=fields.split(',');
const baseline=new Map(lines.map(line=>{
    const a=line.split(','),r=Object.fromEntries(cols.map((k,i)=>[k,a[i]]));
    return [rowKey(r.key,r.seed,r.auto),r];
}));
assert.equal(baseline.size,240);
const rows=[],lives=[],pairs=[],comparison=[],cache=new Map();
const counts=(a,k)=>sum(a,r=>r[k]);
const joinIds=a=>a?.techs.join('+');
function analyze(x,name,mode,seed,auto) {
    const key=mode+'-'+name;
    const {meta:m}=x;
    const logs=[];
    const row=collect(x,key,seed,auto,{logs});
    inspect(x,row,logs);
    if(mode==='second'){
        const original=baseline.get(rowKey(key,seed,auto));
        for(const [k,v] of Object.entries(original))assert.equal(String(row[k]??''),v,key+' '+seed+' '+k);
    }
    const from={hold:0,hold2:2,second:undefined}[mode];
    assert.equal(m.geniusStudy.holdFrom,from);
    const ids=skills[name];
    const wears=a=>ids.every(id=>a.techs.includes(id));
    let first=null;
    for(const l of logs){
        const index=l.life-1,life=x.lives[index],t=m.trace[index],g=m.geniusLog[l.life];
        const hero=l.body===body,lock=hero&&from!==undefined&&l.stars>=from;
        const late=t.attempts.filter(a=>+a.at>=7);
        const first71=late.find(a=>a.at==='7.1');
        if(hero && l.life===m.receivedLife)first=first71;
        const stats=g?.hold,wear=sum(late,wears);
        if(lock&&l.rolls){
            assert.deepEqual(stats.ids,ids);
            assert.equal(stats.lateWorn,wear);
            assert.equal(stats.worn,sum(t.attempts,wears));
            assert.ok(stats.known>=stats.worn&&stats.late>=wear);
        } else assert.equal(stats,undefined);
        if(hero){
            assert.equal(l.rolls71,late.length);
            assert.ok(l.two71<=wear);
            assert.ok(t.attempts.every(a=>a.techs.length<=a.slots&&new Set(a.techs).size===a.techs.length));
            assert.equal(g.released||0,0,'Снятие закреплённого свитка');
        }
        const stages=Object.values(life.stage);
        Object.assign(l,{lock:+lock,released:g?.released??0,known:stats?.known,equipped:sum(t.attempts,wears),
            known71:stats?.late,equipped71:wear,mastered4:sum(late,a=>a.mastery>=4),mastered5:sum(late,a=>a.mastery===5),
            mirrorOn:sum(late,a=>!!a.mirror),mirrorLake:sum(late,a=>a.mirror==='moon_lake'),
            gear51:joinIds(t.attempts.find(a=>a.at==='5.1')),gear61:joinIds(t.attempts.find(a=>a.at==='6.1')),
            gear71:joinIds(first71),firstMastery:first71?.mastery,firstAgeLeft:first71?first71.max-first71.age:null,
            firstRetention:first71?.retention,firstMirror:first71?.mirror,firstUnused:first71?+first71.remaining:null,
            falls4:sum(t.setbacks,e=>e.mastery>=4),falls5:sum(t.setbacks,e=>e.mastery===5),
            spentGuard:sum(t.setbacks,e=>e.spent),waitQi:counts(stages,'waitingQiOnly'),
            waitDao:counts(stages,'waitingDaoOnly'),waitBoth:counts(stages,'waitingBoth')});
    }
    const heroes=logs.filter(l=>l.body===body),lock=heroes.filter(l=>l.lock);
    const qualifying=heroes.filter(l=>l.stars>=2);
    const acts=heroes.flatMap(l=>m.trace[l.life-1].attempts.filter(a=>+a.at>=7));
    const total=k=>counts(heroes,k);
    Object.assign(row,{sect:name,mode,lockLives:lock.length,lateRolls:acts.length,
        bothEquipped:total('equipped71'),wornOnII:counts(qualifying,'equipped71'),
        lockedRolls:counts(lock,'rolls71'),knownLocked:counts(lock,'known71'),wornLocked:counts(lock,'equipped71'),
        knownLockedAll:counts(lock,'known'),wornLockedAll:counts(lock,'equipped'),released:total('released'),
        mastery4:total('mastered4'),mastery5:total('mastered5'),
        mirrorOn:total('mirrorOn'),mirrorLake:total('mirrorLake'),
        heroFalls:total('falls'),falls4:total('falls4'),falls5:total('falls5'),guard:total('spentGuard'),
        waitQi:total('waitQi'),waitDao:total('waitDao'),waitBoth:total('waitBoth'),swaps:x.row.swaps,
        firstGear51:heroes[0].gear51,firstGear61:heroes[0].gear61,
        firstRoll71:+!!first,firstAge71:first?.age,firstMastery:first?.mastery,firstGear71:joinIds(first),
        firstAgeLeft:first?first.max-first.age:null,firstRetain:first?.retention,
        firstMirror:first?.mirror,firstDemonShield:first?+first.remaining:null,
        first8:+m.trace[m.prepLives].attempts.some(a=>a.at==='8.1'),
        firstDaoBelow7:counts(Object.entries(x.lives[m.prepLives].stage).filter(([at])=>+at<7).map(([,s])=>s),'waitingDaoOnly'),
        firstGYears:heroes[0].years,firstGFalls:heroes[0].falls});
    assert.equal(row.lateRolls,total('rolls71'));
    assert.ok(row.wornOnII>=row.two71);
    if(mode==='hold')assert.equal(row.lateRolls,row.lockedRolls);
    if(mode==='hold2')assert.equal(row.rolls71,row.lockedRolls);
    rows.push(row);
    lives.push(...logs);
    return row;
}
function match(old,x,o,r,name,mode) {
    const n=r.prepLives,tag=rowKey(name,r.seed,r.auto);
    for(const k of ['prepYears','prepLives','seed','auto'])assert.equal(o[k],r[k],tag+' '+k);
    const firstII=old.meta.trace.findIndex(t=>t.body===body&&t.stars>=2);
    const until=mode==='hold2'?(firstII<0?old.lives.length:firstII):n;
    for(const [a,b] of [[x.lives,old.lives],[x.meta.karmaLives,old.meta.karmaLives],[x.meta.trace,old.meta.trace]])
        assert.deepEqual(a.slice(0,until),b.slice(0,until),tag+' до начала удержания');
    assert.deepEqual(x.meta.trace[n].joins,old.meta.trace[n].joins);
    if(mode==='hold2') {
        assert.equal(o.star2Year,r.star2Year);
        if(firstII<0)assert.deepEqual(old.row,x.row);
        if(o.star2Year==null||o.star2Year>limit)assert.equal(o.within23,r.within23);
    }
    const pair={school:name,mode,seed:r.seed,auto:r.auto,oldWithin:o.within23,newWithin:r.within23,
        oldReached:o.reached,newReached:r.reached,oldStop:o.stop,newStop:r.stop,
        oldYears:o.years,newYears:r.years,deltaYears:o.reached&&r.reached?r.years-o.years:null,
        deltaAt23:Math.min(limit,r.years)-Math.min(limit,o.years),
        oldStars:o.peakStars,newStars:r.peakStars,oldDeaths:o.deaths,newDeaths:r.deaths,
        oldRetires:o.retires,newRetires:r.retires,oldFalls:o.falls,newFalls:r.falls,
        oldSwaps:o.swaps,newSwaps:r.swaps,oldLate:o.rolls71,newLate:r.rolls71,
        oldWorn:o.wornOnII,newWorn:r.wornOnII,oldTwo:o.two71,newTwo:r.two71};
    pairs.push(pair);
    comparison.push({school:mode==='hold2'?'late':name,old:o,now:r,pair});
}
const groups=['hidden','late','circle','cult','flame','lake','jade'];
for(const cohort of groups)for(let seed=1;seed<=20;seed++)for(const auto of [0,1]){
    const [mode,name]=cohort==='late'?['hold2','hidden']:['hold',cohort];
    const suffix=rowKey(name,seed,auto)+'.json';
    const src=path.join(dir,mode+'-'+suffix);
    if(partial&&!fs.existsSync(src))continue;
    const old=read(path.join(archive,'second-'+suffix));
    if(!cache.has(suffix))cache.set(suffix,analyze(old,name,'second',seed,auto));
    const x=read(src),row=analyze(x,name,mode,seed,auto);
    match(old,x,cache.get(suffix),row,name,mode);
}
function metrics(a) {
    const s=k=>counts(a,k);
    const med=k=>median(a.map(r=>r[k]));
    const hit=a.filter(r=>r.reached);
    return {
        within:s('within23'),reached:hit.length,time:clock(median(hit.map(r=>r.years))),
        modes:[0,1].map(m=>sum(a,r=>r.auto===m&&r.within23)),
        deaths:med('deaths'),retires:med('retires'),falls:med('falls'),lives:med('lives'),
        fallsAll:s('falls'),heroFalls:s('heroFalls'),swaps:med('swaps'),clicks:med('clicks'),
        stars:[1,2,3].map(n=>sum(a,r=>r.peakStars>=n)),
        stars23:[1,2,3].map(n=>sum(a,r=>r.peakStars>=n&&r['star'+n+'Year']<=limit)),
        winStars:[0,1,2,3].map(n=>sum(a,r=>r.within23&&r.winStars===n)),
        costs:[1,2,3].map(i=>clock(med('star'+i+'Year'))),
        first:[s('firstRoll71'),s('first8'),s('firstReached94'),s('firstWin')],heroLives:s('geniusLives'),
        onII:[s('rolls71'),s('wornOnII'),s('one71'),s('two71')],
        with8:sum(a,r=>r.two71>0),pacts:s('bargains'),
        late:[s('lateRolls'),s('bothEquipped'),s('mastery4'),s('mastery5'),s('mirrorLake')],
        lock:[s('lockedRolls'),s('knownLocked'),s('wornLocked'),s('released'),s('knownLockedAll'),s('wornLockedAll')],
        falls4:s('falls4'),falls5:s('falls5'),guard:s('guard'),
        waits:['waitQi','waitDao','waitBoth'].map(k=>clock(med(k)))};
}
function summarize(group){
    const old=group.map(x=>x.old),now=group.map(x=>x.now),ps=group.map(x=>x.pair);
    const d=ps.map(p=>p.deltaYears).filter(Number.isFinite);
    const n=ps.length;
    const sets=k=>{
        const common=group.filter(x=>x.old[k]&&x.now[k]);
        const uses=(side,skill)=>sum(common,x=>x[side][k].split('+').includes(skill));
        return [common.length,...['body_sect_prodigy','solitude_breath','dao_heart_mirror'].flatMap(id=>
            [uses('old',id),uses('now',id)])];
    };
    const both=group.filter(x=>x.old.firstRoll71&&x.now.firstRoll71);
    const visits=['old','now'].map(key=>{
        const vals=both.map(x=>x[key]);
        const field=k=>median(vals.map(r=>r[k]));
        return {age:clock(field('firstAge71')),dao:clock(field('firstDaoBelow7')),risk:field('firstRisk71'),
            chance:field('firstChance71'),protect:sum(vals,x=>x.firstMastery>=4),
            devour:sum(vals,x=>x.firstGear71.split('+').includes('soul_devour'))};
    });
    return {n,old:metrics(old),now:metrics(now),visits,common61:sets('firstGear61'),common71:sets('firstGear71'),
        early:[sum(ps,p=>p.newWithin>p.oldWithin),sum(ps,p=>p.oldWithin>p.newWithin)],
        finish:[sum(ps,p=>p.newReached>p.oldReached),sum(ps,p=>p.oldReached>p.newReached)],
        paired:[d.length,d.filter(y=>y<0).length,d.filter(y=>y>0).length,d.filter(y=>y===0).length,clock(median(d))],
        deltaAt23:n?Math.round(counts(ps,'deltaAt23')*5/n):null,
        deltas:['newFalls','newDeaths','newSwaps'].map(k=>median(ps.map(p=>p[k]-p[k.replace('new','old')]))),
        fewerFalls:sum(ps,p=>p.newFalls<p.oldFalls),moreFalls:sum(ps,p=>p.newFalls>p.oldFalls)};
}
const summaries={};
for(const school of [...groups,'all']){
    const xs=comparison.filter(x=>school==='all'?x.school!=='late':x.school===school);
    const stats=summaries[school]=summarize(xs);
    console.log(school,JSON.stringify(stats));
}
function render(filename,a) {
    const keys=['seed','auto','within23','reached','years','deaths','retires','falls','rolls71','star2Year','star3Year','wornOnII','two71','swaps'];
    const values=x=>keys.map(k=>x[k]);
    const data=a.map(({school,old,now})=>[school,values(old),values(now)]);
    const js=JSON.stringify(data)+'.map(([school,a,b])=>{const make=r=>Object.fromEntries('+
        JSON.stringify(keys)+'.map((k,i)=>[k,r[i]]));return {school,old:make(a),now:make(b)}})';
    const template=fs.readFileSync(path.join(__dirname,'genius-hold-template.html'),'utf8');
    assert.ok(template.includes('/*GENIUS_HOLD*/'));
    fs.writeFileSync(filename,template.replace('/*GENIUS_HOLD*/',()=>js));
}

if(!partial){
    assert.equal(rows.length,520);
    assert.equal(cache.size,240);
    assert.equal(pairs.length,280);
    csv('genius-hold-runs',rows);
    csv('genius-hold-pairs',pairs);
    csv('genius-hold-lives',lives);
    render(path.join(__dirname,'genius-hold.html'),comparison);
}
