'use strict';
// node docs/beta_walls/genius-second-report.cjs OUT [архив normal] [--partial]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {collect,inspect,clock,csv,limit,median,sum}=require('./genius-rows.cjs');
const [dir,...args]=process.argv.slice(2);
const archive=args.find(x=>!x.startsWith('--')),partial=args.includes('--partial');
const schools=['hidden','circle','cult','flame','lake','jade'];
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const id=(s,n,a)=>[s,n,a].join('-');
const plus=v=>v===''?null:Number.isFinite(+v)?+v:v;
function csvRows(filename) {
    const [header,...lines]=fs.readFileSync(path.join(__dirname,filename+'.csv'),'utf8').trimEnd().split(/\r?\n/);
    const keys=header.split(',');
    return lines.filter(l=>l.startsWith('normal-')).map(line=>{
        const values=line.split(',');
        assert.equal(keys.length,values.length);
        return Object.fromEntries(keys.map((k,i)=>[k,plus(values[i])]));
    });
}
const previous=csvRows('genius-runs'),pastLives=csvRows('genius-lives');
const key=r=>id(r.key.slice(7),r.seed,r.auto);
const index=new Map(previous.map(r=>[key(r),r]));
assert.equal(index.size,240);
const rows=[],lives=[],pairs=[],comparison=[];
const originalPreps=new Map();
function match(x,r,ls,old,name) {
    for(const k of ['seed','auto','prepLives','prepYears','firstWin','firstRisk71','firstChance71','firstReached94','star1Year'])
        assert.equal(r[k]??null,old[k],name+' '+r.seed+' '+k);
    const oldLs=pastLives.filter(l=>key(l)===key(old));
    let end=oldLs.findIndex(l=>l.stars===1)+1;
    if(!end)end=oldLs.length;
    const prefix=oldLs.slice(0,end);
    for(const [i,l] of prefix.entries()){
        for(const [k,v] of Object.entries(l)) {
            if(k==='key')continue;
            assert.equal(plus(String(ls[i][k]??'')),v,'До приоритета II '+name+' '+r.seed+' '+k);
        }
    }
    if(!r.priorityBy23)assert.equal(r.within23,old.within23);
    if(!r.prioritized){
        for(const k of Object.keys(old))if(k!=='key')
            assert.equal(r[k]??null,old[k],'Без выбора II '+name+' '+r.seed+' '+k);
    }
    if(archive){
        const ref=read(path.join(archive,old.key+'-'+old.seed+'-'+old.auto+'.json'));
        const n=r.prepLives+prefix.length;
        for(const k of ['years','stop','reached','within23','lives','deaths','retires','falls'])
            assert.equal(old[k],ref.row[k]);
        for(const [a,b] of [[x.lives,ref.lives],[x.meta.karmaLives,ref.meta.karmaLives],[x.meta.trace,ref.meta.trace]])
            assert.deepEqual(a.slice(0,n),b.slice(0,n));
    }
    const prep=x.lives.slice(0,r.prepLives);
    const tag=r.seed+'-'+r.auto;
    if(originalPreps.has(tag))assert.deepEqual(prep,originalPreps.get(tag));
    else originalPreps.set(tag,prep);
    const paired=k=>r[k]!=null&&old[k]!=null?r[k]-old[k]:null;
    const pair={school:name,seed:r.seed,auto:r.auto,prioritized:r.prioritized,
        priorityBy23:r.priorityBy23,oldWithin23:old.within23,newWithin23:r.within23,
        deltaAt23:Math.min(limit,r.years)-Math.min(limit,old.years),oldReached:old.reached,newReached:r.reached,
        oldStop:old.stop,newStop:r.stop,oldYears:old.years,newYears:r.years,
        deltaYears:r.reached&&old.reached?paired('years'):null,
        oldStars:old.peakStars,newStars:r.peakStars,
        oldSecond:old.star2Year,newSecond:r.star2Year,deltaSecond:paired('star2Year'),
        oldThird:old.star3Year,newThird:r.star3Year,oldDeaths:old.deaths,newDeaths:r.deaths,
        oldRetires:old.retires,newRetires:r.retires,oldFalls:old.falls,newFalls:r.falls};
    pairs.push(pair);
    comparison.push({school:name,old,now:r,pair});
}
for(const name of schools)for(let seed=1;seed<=20;seed++)for(const auto of [0,1]){
    const src=path.join(dir,id('second-'+name,seed,auto)+'.json');
    if(partial&&!fs.existsSync(src))continue;
    const x=read(src),logs=[];
    const row=collect(x,'second-'+name,seed,auto,{logs});
    inspect(x,row,logs);
    match(x,row,logs,index.get(id(name,seed,auto)),name);
    rows.push(row);
    lives.push(...logs);
}
function metrics(a) {
    const s=f=>sum(a,f);
    const med=k=>median(a.map(r=>r[k]));
    const hits=a.filter(r=>r.reached);
    return {
        within:s(r=>r.within23),reached:hits.length,time:clock(median(hits.map(r=>r.years))),
        bothModes:[0,1].map(m=>s(r=>r.auto===m&&r.within23)),
        deaths:med('deaths'),retires:med('retires'),falls:med('falls'),
        stars:[1,2,3].map(n=>s(r=>r.peakStars>=n)),
        timed:[1,2,3].map(n=>s(r=>r.peakStars>=n&&r['star'+n+'Year']<=limit)),
        winStars:[0,1,2,3].map(n=>s(r=>r.within23&&r.winStars===n)),
        winThird:s(r=>r.reached&&r.winStars===3),second:clock(med('star2Year')),third:clock(med('star3Year')),
        attempts:s(r=>r.level2plusRolls),pacts:s(r=>r.bargains)
    };
}
function summarize(group){
    const old=group.map(x=>x.old),now=group.map(x=>x.now),ps=group.map(x=>x.pair);
    const pairDelta=k=>{
        const both=ps.map(p=>p[k]).filter(Number.isFinite);
        return [both.length,both.filter(n=>n<0).length,both.filter(n=>n>0).length,clock(median(both))];
    };
    const tally=k=>sum(now,r=>r[k]);
    return {n:group.length,old:metrics(old),now:metrics(now),priority:tally('prioritized'),
        priorityBy23:tally('priorityBy23'),returnBy23:tally('returnBy23'),
        gEnd:sum(ps,p=>p.newReached>p.oldReached),lEnd:sum(ps,p=>p.newReached<p.oldReached),
        earned2:sum(ps,p=>p.newStars>=2&&p.oldStars<2),missed2:sum(ps,p=>p.newStars<2&&p.oldStars>=2),
        deltaTime23:ps.length?Math.round(sum(ps,p=>p.deltaAt23)/ps.length/12):null,
        after:sum(now,r=>r.spentAfterSecond>0),gains:sum(ps,p=>p.newWithin23>p.oldWithin23),
        losses:sum(ps,p=>p.oldWithin23>p.newWithin23),paired:pairDelta('deltaYears'),stars:pairDelta('deltaSecond'),
        active:[tally('one'),tally('two')],late:[tally('rolls71'),tally('one71'),tally('two71')],
        iiiUsed:sum(now,r=>r.thirdRolls>0),windows:sum(now,r=>r.thirdWindows>0)};
}
const summaries=Object.fromEntries([...schools,'all'].map(n=>[n,summarize(comparison.filter(x=>n==='all'||x.school===n))]));
for(const [name,v] of Object.entries(summaries))console.log(name,JSON.stringify(v));
function render(filename,a) {
    const keys=['seed','auto','within23','reached','years','deaths','retires','falls','returnYears','star2Year','star3Year','thirdBy23','peakStars'];
    const values=x=>keys.map(k=>x[k]);
    const data=a.map(({school,old,now})=>[school,values(old),values(now)]);
    const js=JSON.stringify(data)+'.map(([school,a,b])=>{const make=r=>Object.fromEntries('+
        JSON.stringify(keys)+'.map((k,i)=>[k,r[i]]));return {school,old:make(a),now:make(b)}})';
    const template=fs.readFileSync(path.join(__dirname,'genius-second-template.html'),'utf8');
    assert.ok(template.includes('/*GENIUS_SECOND*/'));
    fs.writeFileSync(filename,template.replace('/*GENIUS_SECOND*/',()=>js));
}
if(!partial) {
    assert.equal(rows.length,240);
    assert.equal(pairs.length,240);
    assert.equal(originalPreps.size,40);
    csv('genius-second-runs',rows);
    csv('genius-second-pairs',pairs);
    csv('genius-second-lives',lives);
    render(path.join(__dirname,'genius-second.html'),comparison);
}
