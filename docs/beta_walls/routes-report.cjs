// node docs/beta_walls/routes-report.cjs <данные> [папка пересчёта пар] [куда сохранить]
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {routes}=require('./routes-study.cjs');
const [dir,patch,output=__dirname]=process.argv.slice(2);
const load=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const sum=arr=>arr.reduce((s,n)=>s+n,0);
const names=Object.keys(routes);
const groups=[],pairs=[],lives=[],series=[];
const quote=v=>/[",\n\r]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v??'');
function csv(name,rs){
    const header=Object.keys(rs[0]);
    const content=[header.join(','),...rs.map(r=>header.map(k=>quote(r[k])).join(','))].join('\n');
    fs.writeFileSync(path.join(output,name+'.csv'),content+'\n');
}
function values(x) {
    const {row:r,meta:m,actions:a,purchases}=x;
    const stages=x.lives.flatMap(l=>Object.values(l.stage));
    const at=i=>x.lives.slice(0,i).reduce((s,l)=>s+l.years,0);
    const losses=sum(stages.map(t=>t.realmsLost));
    const routine=r.hires+r.changes+r.plans;
    assert.equal(r.years,sum(stages.map(t=>t.years)));
    assert.equal(r.falls,sum(stages.map(t=>t.setbacks)));
    assert.equal(r.clicks,sum(Object.values(a)));
    assert.equal(r.lives,r.deaths+r.retires+Number(x.lives.at(-1).reason==='target')
        +Number(x.lives.at(-1).reason==='years'));
    assert.equal(r.within23,Number(r.reached && r.years<=23*720));
    if(!r.auto) assert.equal(r.scheduleLife+r.hireLife+r.autoCost+r.plans+r.autoHires,0);
    if(r.scheduleLife) assert.equal(r.plans,r.lives-r.scheduleLife+1);
    if(r.route==='cult' && r.reached) assert.ok(r.bodies.includes('merchant_son'));
    if(r.route==='fortune' && r.reached) assert.ok(r.bodies.includes('merchant_son') && r.bodies.includes('dao_hermit'));
    if(r.route==='spring' && r.reached) {
        assert.ok(m.springLevel===4 && !r.traitors && m.springYear<=r.years);
        assert.ok(x.lives.every(l=>l.body==='peasant'&&l.sect==='jade_purity'));
    }
    if(r.route.startsWith('lake') && r.readyLife) {
        assert.ok(x.lives[r.readyLife-2].body==='alchemist_heir' && x.lives[r.readyLife-2].sect==='moon_lake');
        assert.ok(x.lives[r.readyLife-1].body==='wandering_warrior');
        assert.ok(m.supplies.breath===1 && m.supplies.dao===3 && m.supplies.ascend===1);
        assert.equal(at(r.readyLife-1),r.prepYears);
    }
    if(r.route==='smith' && r.reached) {
        assert.ok(x.lives[r.readyLife-2].body==='ancient_smith' && r.gear.length);
        assert.ok(purchases.some(k=>k.id==='artifactMemory'));
    }
    if(r.route==='mirror' && r.reached) assert.ok(r.mirror && a.chooseMirror);
    if(r.reached) assert.equal(r.school,routes[r.route]);
    for (const l of x.lives) {
        const {stage,gear,...body}=l;
        const ticks=Object.values(stage);
        lives.push({route:r.route,seed:r.seed,auto:r.auto,...body,
            lost:sum(ticks.map(t=>t.realmsLost)),qiOnly:sum(ticks.map(t=>t.waitingQiOnly)),
            daoOnly:sum(ticks.map(t=>t.waitingDaoOnly)),both:sum(ticks.map(t=>t.waitingBoth)),
            upgrades:purchases.filter(p=>p.from===l.life+1).map(p=>p.id+'='+p.cost).join('|'),
            forge:gear.attempts,fusions:gear.fusions});
    }
    return {...r,lost:losses,routine,commandsPer1000:Math.round(1e4*r.clicks/r.years)/10,
        routinePer1000:Math.round(1e4*routine/r.years)/10,
        lessons:(m.lessons||[]).join('+'),mirrorChoices:a.chooseMirror||0,
        smithReady:m.smithTransfer?at(m.smithTransfer-1):'',bestItem:m.smithGear?Math.max(...m.smithGear):'',
        scheduleYears:r.scheduleLife?r.years-at(r.scheduleLife-1):0,hireYears:r.hireLife?r.years-at(r.hireLife-1):0,
        artifactEquips:a.equipArtifact||0,sharpen:a.enhanceArtifact||0,disassemble:a.disassembleArtifact||0,
        autoKarma:purchases.filter(p=>['practiceSchedule','autoDiscipleHire'].includes(p.id)).map(p=>p.id+'='+p.cost).join('|')};
}
const preview=Number(process.env.ROUTE_PREVIEW||20);
for(const route of names) {
    const group=[];
    for(let seed=1;seed<=preview;seed++){
        const file=auto=>route+'-'+seed+'-'+auto+'.json';
        const rerun=patch && fs.existsSync(path.join(patch,file(0)));
        const [base,auto]=[0,1].map(flag=>{
            const x=load(path.join(rerun?patch:dir,file(flag)));
            assert.deepEqual([x.row.route,x.row.auto,x.row.seed],[route,flag,seed]);
            const row=values(x);
            assert.notEqual(row.stop,'route',file(flag));
            group.push(row);series.push(row);
            return row;
        });
        const both=Number(base.reached && auto.reached);
        pairs.push({route,seed,both,plain23:base.within23,auto23:auto.within23,
            savedYears:both?base.years-auto.years:'',savedClicks:both?base.clicks-auto.clicks:'',
            savedRoutine:both?base.routine-auto.routine:'',savedPer1000:both?+(base.commandsPer1000-auto.commandsPer1000).toFixed(1):'',
            savedRoutinePer1000:both?+(base.routinePer1000-auto.routinePer1000).toFixed(1):'',
            hireLife:auto.hireLife,scheduleLife:auto.scheduleLife,autoCost:auto.autoCost});
    }
    groups.push({route,group});
}
for(const x of series.filter(v=>v.route==='lakeFlame')){
    const y=series.find(v=>v.route==='lakeCult'&&v.seed===x.seed&&v.auto===x.auto);
    assert.deepEqual([x.readyLife,x.prepYears],[y.readyLife,y.prepYears],'Одинаковая подготовка Озера');
}
assert.equal(series.length,names.length*2*preview);
assert.ok(preview===20 || output!==__dirname);
fs.mkdirSync(output,{recursive:true});
csv('routes-runs',series);csv('routes-pairs',pairs);csv('routes-lives',lives);
const template=fs.readFileSync(path.join(__dirname,'routes-template.html'),'utf8');
const compact=series.map(({bodies,schools,autoKarma,lessons,...row})=>row);
fs.writeFileSync(path.join(output,'routes.html'),template.replace('/*SERIES*/[]',JSON.stringify(compact)));
console.log({starts:series.length,lives:lives.length,pairs:pairs.length,matched:pairs.filter(r=>r.both).length});
