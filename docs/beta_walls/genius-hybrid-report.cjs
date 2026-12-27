'use strict';
// node docs/beta_walls/genius-hybrid-report.cjs OUT_HYBRID [OUT_SEAL]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {collect,inspect,body,limit,median,sum,clock,csv}=require('./genius-rows.cjs');
const [out,prior=out]=process.argv.slice(2);
const modes=['second','hold','hold2','seal','hybrid'];
const [keys,...lines]=fs.readFileSync(path.join(__dirname,'genius-seal-runs.csv'),'utf8').trim().split(/\r?\n/);
const cols=keys.split(',');
const archive=new Map(lines.map(line=>{
    const f=line.split(',');
    const row=Object.fromEntries(cols.map((k,i)=>[k,f[i]===''?null:Number.isFinite(+f[i])?+f[i]:f[i]]));
    return [[row.mode,row.seed,row.auto].join('-'),row];
}));
assert.equal(archive.size,160);
const table=[],pairs=[],audit=[];
const fields=('mode seed auto reached within23 years stop prepLives prepYears lives deaths retires falls swaps '+
    'firstWin geniusLives peakStars winStars star2Year star3Year rolls71 two71').split(' ');
const select=r=>Object.fromEntries(fields.map(k=>[k,r[k]]));
const read=(dir,mode,id)=>JSON.parse(fs.readFileSync(path.join(dir,mode+'-hidden-'+id+'.json'),'utf8'));
const both=a=>['solitude_breath','dao_heart_mirror'].every(skill=>a.techs.includes(skill));
for(let seed=1;seed<=20;seed++)for(const auto of [0,1]){
    const id=seed+'-'+auto,logs=[];
    const x=read(out,'hybrid',id),z=read(prior,'seal',id);
    const m=x.meta,n=m.receivedLife;
    assert.equal(m.geniusStudy.holdFrom,2);
    assert.deepEqual(Object.keys(m.sealLog),[String(n)]);
    assert.equal(n,z.meta.receivedLife);
    // Включая всё первое прохождение Гением, до решения о следующем теле.
    for(const [a,b] of [[x.lives,z.lives],[m.trace,z.meta.trace],[m.karmaLives,z.meta.karmaLives]])
        assert.deepEqual(a.slice(0,n),b.slice(0,n),id+' первая жизнь Гением');
    assert.deepEqual(m.sealLog[n],z.meta.sealLog[n]);
    const r=collect(x,'hybrid-hidden',seed,auto,{logs});
    inspect(x,r,logs);
    Object.assign(r,{mode:'hybrid',swaps:x.row.swaps});
    const check={seed,auto,adaptive:0,hold:0,known:0,worn:0,seal:0,locked:0};
    for(const l of logs.filter(l=>l.body===body)){
        const g=m.geniusLog[l.life],a=m.trace[l.life-1].attempts;
        assert.equal(g.released||0,0);
        if(l.life===n) {
            assert.ok(a.every(t=>t.learnedMirror||t.techs.includes('body_sect_prodigy')));
            assert.ok(a.every(t=>!t.locked||both(t)));
            check.seal=sum(a,t=>!t.learnedMirror);
            check.locked=sum(a,t=>t.locked);
        } else if(l.stars<2){
            check.adaptive++;
            assert.equal(g.hold,undefined);
        } else {
            check.hold++;
            const known=sum(a,t=>t.learnedMirror),worn=sum(a,both);
            assert.equal(g.hold?.known??0,known);
            assert.equal(g.hold?.worn??0,worn);
            check.known+=known;
            check.worn+=worn;
        }
    }
    assert.equal(1+check.adaptive+check.hold,r.geniusLives);
    audit.push(check);
    for(const mode of modes.slice(0,-1)){
        const o=archive.get(mode+'-'+id);
        assert.equal(r.prepYears,o.prepYears);
        assert.equal(r.prepLives,o.prepLives);
        if(mode==='seal'){
            assert.equal(o.firstWin,r.firstWin);
            for(const k of ['years','falls','reached','within23','deaths','retires','swaps'])
                assert.equal(z.row[k],o[k]);
            if(r.firstWin) assert.deepEqual(x.row,z.row);
        }
        table.push(select(o));
        pairs.push({against:mode,seed,auto,oldWithin:o.within23,newWithin:r.within23,
            oldReached:o.reached,newReached:r.reached,oldYears:o.years,newYears:r.years,
            deltaYears:r.reached&&o.reached?r.years-o.years:null,
            delta23:Math.min(limit,r.years)-Math.min(limit,o.years),
            oldFalls:o.falls,newFalls:r.falls,oldFirst:o.firstWin,newFirst:r.firstWin});
    }
    table.push(select(r));
}
function metrics(a){
    const count=k=>sum(a,r=>r[k]),med=k=>median(a.map(r=>r[k]));
    const hit=a.filter(r=>r.reached);
    return {within:count('within23'),reached:hit.length,first:count('firstWin'),
        first23:sum(a,r=>r.firstWin&&r.within23),later23:sum(a,r=>!r.firstWin&&r.within23),
        time:clock(median(hit.map(r=>r.years))),deaths:med('deaths'),retires:med('retires'),
        falls:med('falls'),swaps:med('swaps'),lives:med('lives'),
        modes:[0,1].map(t=>sum(a,r=>r.auto===t&&r.within23)),
        stars:[2,3].map(t=>sum(a,r=>r.peakStars>=t)),stars23:[2,3].map(t=>sum(a,r=>r.peakStars>=t&&r['star'+t+'Year']<=limit)),
        winStars:[0,1,2,3].map(t=>sum(a,r=>r.within23&&r.winStars===t)),
        rolls:count('rolls71'),both:count('two71'),failures:a.filter(r=>!r.reached).map(r=>r.stop)};
}
function compare(a){
    const deltas=a.map(r=>r.deltaYears).filter(Number.isFinite);
    return {gain:sum(a,r=>!r.oldWithin&&r.newWithin),loss:sum(a,r=>r.oldWithin&&!r.newWithin),
        shared:sum(a,r=>r.oldWithin&&r.newWithin),both:deltas.length,
        faster:deltas.filter(x=>x<0).length,equal:deltas.filter(x=>x===0).length,
        slower:deltas.filter(x=>x>0).length,median:clock(median(deltas)),
        minutes23:Math.round(sum(a,r=>r.delta23)/a.length/12)};
}
const result={totals:{},pairs:{},audit:{}};
for(const mode of modes){
    result.totals[mode]=metrics(table.filter(r=>r.mode===mode));
    if(mode!=='hybrid')result.pairs[mode]=compare(pairs.filter(p=>p.against===mode));
}
for(const k of ['adaptive','hold','known','worn','seal','locked'])result.audit[k]=sum(audit,r=>r[k]);
assert.equal(table.length,200);
assert.equal(pairs.length,160);
csv('genius-hybrid-runs',table);
csv('genius-hybrid-pairs',pairs);
console.log(JSON.stringify(result));
