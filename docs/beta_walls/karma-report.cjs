'use strict';
// node docs/beta_walls/karma-report.cjs <сырые результаты> [папка отчёта] [число seed]
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {costs}=require('./karma-model.cjs');
const {routes}=require('./routes-study.cjs');
const [raw,out=__dirname,limit='20',smithDir]=process.argv.slice(2);
const n=Number(limit);
if(n!==20) assert.notEqual(path.resolve(out),__dirname);
function csvRead(file) {
    const [head,...lines]=fs.readFileSync(path.join(__dirname,file),'utf8').trimEnd().split(/\r?\n/);
    const keys=head.split(',');
    return lines.map(line=>{
        assert.ok(!line.includes('"'),'В контрольной таблице появились кавычки');
        const values=line.split(',');
        assert.equal(values.length,keys.length);
        return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
    });
}
const key=r=>[r.route,r.seed,r.auto].join('-');
const rows=csvRead('routes-runs.csv'), oldLives=csvRead('routes-lives.csv');
const old=new Map(rows.map(r=>[key(r),r]));
assert.equal(old.size,320);
const controls=new Map();
for(const l of oldLives) {
    if(!controls.has(key(l))) controls.set(key(l),[]);
    controls.get(key(l)).push(l);
}
const sum=(xs,f)=>xs.reduce((s,x)=>s+Number(f(x)),0);
const med=xs=>{
    if(!xs.length)return null;
    xs.sort((a,b)=>a-b);
    return (xs[Math.floor(xs.length/2)]+xs[Math.floor((xs.length-1)/2)])/2;
};
const keys=['reached','within23','years','lives','deaths','retires','falls','lost','failures','clicks','slots','pact','tainted','cleansed','ascends','hireLife','scheduleLife','prepYears','readyLife','smithReady'];
function compact(r) {
    return Object.fromEntries(keys.map(k=>[k,Number(r[k]||0)]));
}
const lives=[], pairs=[], ui=[], lakeCheck=new Map();
const smithControl=[];
const variants=['cult','spring','lakeCult','lakeFlame','flame','mirror','fortune','smith'];
const sumYears=(ls,which)=>sum(ls,l=>l[which]);
for(const route of variants) for(const auto of [0,1]) for(let seed=1;seed<=n;seed++) {
    const index={route,seed,auto};
    const k=key(index), reference=old.get(k);
    const x=JSON.parse(fs.readFileSync(path.join(raw,k+'.json'),'utf8'));
    const {row:r,meta:m,purchases,actions:a}=x, clocks=controls.get(k);
    assert.equal(key(r),k);
    assert.equal(m.experiment,'trial');
    assert.ok(['target','years','lives'].includes(r.stop),k+' '+r.stop);
    assert.equal(r.reached,Number(r.stop==='target'));
    assert.equal(r.within23,Number(r.reached && r.years<=16560));
    assert.equal(x.lives.length,m.karmaLives.length);
    assert.equal(r.lives,x.lives.length);
    assert.equal(r.years,sumYears(x.lives,'years'));
    assert.equal(r.clicks,sum(Object.values(a),Number));
    assert.equal(r.deaths+r.retires+Number(['target','years'].includes(x.lives.at(-1).reason)),r.lives);
    assert.equal(r.falls,sumYears(x.lives,'falls'));
    assert.equal(r.failures,sumYears(x.lives,'failures'));
    if(!auto) assert.equal(r.autoHires+r.plans+r.autoCost+r.scheduleLife+r.hireLife,0);
    if(r.scheduleLife) assert.equal(r.plans,r.lives-r.scheduleLife+1);
    if(r.reached) {
        assert.equal(r.school,routes[route]);
        assert.equal(r.body,route==='spring'?'peasant':route==='fortune'?'fortune_child':'wandering_warrior');
        if(route==='cult'||route==='fortune') assert.ok(r.bodies.includes('merchant_son'));
        if(route==='fortune') assert.ok(r.bodies.includes('dao_hermit'));
        if(route==='mirror') assert.ok(r.mirror && a.chooseMirror);
        if(route==='spring') {
            assert.equal(m.springLevel,4);
            assert.ok(x.lives.every(l=>l.body==='peasant'&&l.sect==='jade_purity'));
            assert.equal(r.traitors,0);
        }
        if(route==='smith') {
            assert.equal(x.lives[r.readyLife-2].body,'ancient_smith');
            assert.ok(r.gear && purchases.some(t=>t.id==='artifactMemory'));
        }
        if(route.startsWith('lake')) assert.ok(r.readyLife);
    }
    if(route.startsWith('lake') && r.readyLife) {
        assert.equal(x.lives[r.readyLife-2].body,'alchemist_heir');
        assert.equal(x.lives[r.readyLife-2].sect,'moon_lake');
        assert.equal(x.lives[r.readyLife-1].body,'wandering_warrior');
        assert.deepEqual([m.supplies.breath,m.supplies.dao,m.supplies.ascend],[1,3,1]);
        assert.equal(r.prepYears,sumYears(x.lives.slice(0,r.readyLife-1),'years'));
        const check=[r.readyLife,r.prepYears,m.ascendTarget];
        if(route==='lakeCult') lakeCheck.set(auto+'-'+seed,check);
        else assert.deepEqual(check,lakeCheck.get(auto+'-'+seed),k+' подготовка Озера');
    }
    const levels={}, newLives=[];
    for(let i=0;i<r.lives;i++) {
        const l=x.lives[i], t=m.karmaLives[i], stages=Object.values(l.stage);
        const orders=purchases.filter(p=>p.from===l.life);
        for(const p of orders) {
            assert.ok(p.cost>0 && p.id!=='ancestorLegacy');
            levels[p.id]=(levels[p.id]||0)+1;
            assert.equal(levels[p.id],p.level);
            if(costs[p.id]) {
                const price=costs[p.id][p.level-1];
                assert.ok(p.cost===price || p.cost===Math.ceil(.8*price),p.id+' '+p.cost);
            }
        }
        assert.equal(t.life,l.life);
        assert.deepEqual(levels,t.levels);
        if(t.focus!=='even') assert.ok(levels.memory>=2);
        if(t.extraDao) assert.ok(levels.daoCall && t.school);
        if(t.bookQuality) assert.ok(levels.pastLifeBook>=2&&t.bookOpened);
        if(t.bookOpened) assert.ok(levels.pastLifeBook&&t.bookId);
        if(t.formationCredit) assert.ok(levels.formationRespec>=2 && t.formationCredit===Math.floor(t.formationSpent/2));
        if(t.formationTo) assert.ok(levels.formationRespec && t.formationFrom!==t.formationTo);
        assert.ok((t.formationUsed||0)<=(t.formationCredit||0));
        assert.equal(l.years,sumYears(stages,'years'));
        const {stage,gear,...life}=l;
        const metrics={lost:sumYears(stages,'realmsLost'),qiOnly:sumYears(stages,'waitingQiOnly'),
            daoOnly:sumYears(stages,'waitingDaoOnly'),both:sumYears(stages,'waitingBoth')};
        const {levels:owned,...rest}=t;
        const curr={...index,...life,...metrics,...rest,upgrades:orders.map(p=>p.id+'='+p.cost).join('|'),
            price:sum(orders,p=>p.cost),...Object.fromEntries(Object.keys(costs).map(id=>[id,owned[id]||0]))};
        if(!i) for(const col of ['years','body','sect','peak','end','reason','karma','slots','failures','falls','lost','qiOnly','daoOnly','both'])
            assert.equal(String(curr[col]),clocks[0][col],k+' первая жизнь '+col);
        newLives.push(curr);
        lives.push(curr);
    }
    assert.equal(newLives.filter(t=>t.formationTo).length,a.replaceFormation||0);
    const before=compact(reference);
    const after=compact({...r,lost:sumYears(newLives,'lost'),
        smithReady:m.smithTransfer?sumYears(newLives.slice(0,m.smithTransfer-1),'years'):0});
    for (const col of ['qiOnly','daoOnly','both']) {
        before[col]=sumYears(clocks,col);
        after[col]=sumYears(newLives,col);
    }
    ui.push({...index,before,after});
    const item={...index,oldStop:reference.stop,newStop:r.stop,
        deltaYears:before.reached&&after.reached?after.years-before.years:'',delta23:after.within23-before.within23};
    for(const id of Object.keys(before)) {
        item['old_'+id]=before[id];item['new_'+id]=after[id];
    }
    for(const id of Object.keys(costs)) item[id]=levels[id]||0;
    const any=f=>+newLives.some(f);
    Object.assign(item,{
        spentUpgrades:sumYears(newLives,'price'),spentBodies:sumYears(newLives,'spentBody'),
        usedDao:any(l=>l.extraDao), usedEven:any(l=>l.qiActive&&l.flow==='even'), usedFlow:any(l=>l.qiActive&&l.flow==='dao'),
        specialized:any(l=>l.focus!=='even'), opened:any(l=>l.bookOpened),sealed:any(l=>l.bookSealed),
        equipped:any(l=>l.bookEquipped),higherTier:any(l=>l.bookQuality),higherEquipped:any(l=>l.bookQuality&&l.bookEquipped),
        changed:any(l=>l.formationTo),discount:sumYears(newLives,'formationUsed'),breath:r.breath,mirror:r.mirror,
        path:r.bodies,schools:r.schools
    });
    pairs.push(item);
    if(route==='smith' && smithDir) {
        const free=JSON.parse(fs.readFileSync(path.join(smithDir,k+'.json'),'utf8'));
        const a=free.row;
        assert.equal(key(a),k);
        assert.equal(free.meta.experiment,'smithFree');
        assert.ok(!free.purchases.some(t=>t.id==='formationRespec'));
        assert.ok(['target','lives','years'].includes(a.stop));
        if(a.reached) {
            assert.equal(a.school,routes.smith);
            assert.equal(a.body,'wandering_warrior');
            assert.ok(free.meta.smithTransfer && a.gear);
            assert.equal(free.lives[free.meta.smithTransfer-2].body,'ancient_smith');
        }
        assert.equal(free.lives[0].years,x.lives[0].years);
        assert.equal(a.years,sumYears(free.lives,'years'));
        assert.equal(a.within23,Number(a.reached && a.years<=16560));
        const control={...index,price:sum(purchases.filter(k=>k.id==='formationRespec'),k=>k.cost),
            changes:newLives.filter(t=>t.formationTo).length,discount:item.discount,
            savedYearsIfSkipped:a.reached&&r.reached?r.years-a.years:'',
            prepWith:after.smithReady,prepWithout:free.meta.smithTransfer?sumYears(free.lives.slice(0,free.meta.smithTransfer-1),'years'):0};
        for(const field of ['reached','within23','years','lives','slots','deaths','retires','falls','gear']) {
            control['with_'+field]=r[field];
            control['without_'+field]=a[field];
        }
        smithControl.push(control);
    }
}
assert.equal(pairs.length,n*16);
function write(file,rows) {
    const head=Object.keys(rows[0]);
    const quote=s=>/["\r\n,]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
    const records=rows.map(r=>head.map(k=>quote(String(r[k]??''))).join(','));
    fs.writeFileSync(path.join(out,file+'.csv'),[head.join(','),...records,''].join('\n'));
}
fs.mkdirSync(out,{recursive:true});
write('karma-pairs',pairs);
write('karma-lives',lives);
if(smithDir) {
    assert.equal(smithControl.length,n*2);
    write('karma-smith',smithControl);
}
const page=fs.readFileSync(path.join(__dirname,'karma-template.html'),'utf8');
assert.ok(page.includes('/*SERIES*/[]'));
fs.writeFileSync(path.join(out,'karma.html'),page.replace('/*SERIES*/[]',JSON.stringify(ui)));
console.log({validated:pairs.length,lives:lives.length});
for(const auto of [0,1]) {
    const xs=pairs.filter(r=>r.auto===auto);
    for(const route of [...variants,'ALL']) {
        const rs=xs.filter(p=>route==='ALL'||p.route===route);
        const ds=rs.filter(p=>p.deltaYears!=='').map(p=>p.deltaYears);
        const main=['old_','new_'].map(pre=>{
            const finish=rs.filter(r=>r[pre+'reached']);
            const mid=key=>med(finish.map(r=>r[pre+key]));
            return [sum(rs,r=>r[pre+'within23']),finish.length,mid('years'),mid('deaths'),mid('retires'),mid('falls')].join('/');
        });
        console.log(auto,route,...main,'wins/ties/pairs',ds.filter(d=>d<0).length,ds.filter(d=>!d).length,ds.length,'delta',med(ds));
    }
}
