'use strict';
// node docs/beta_walls/genius-study.cjs OUT hidden,circle,cult,jade,flame,lake 1 20 12 [normal|second|hold|hold2|seal|hybrid|save|fast|legacy]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const {study}=require('./routes-study.cjs');
const schools={hidden:'hidden_hermit',circle:'abyss_cult',cult:'abyss_cult',jade:'jade_purity',
    flame:'crimson_flame',lake:'moon_lake',altar:'abyss_cult'};
function run({name,seed,auto,mode}) {
    const sect=schools[name];
    assert.ok(sect);
    if(mode==='seal'||mode==='hybrid') assert.equal(name,'hidden');
    const formations=sect==='abyss_cult' ? ['qiPillar',...(name==='circle'?['wardCircle']:name==='altar'?['absorptionAltar']:[]),'breakthroughAltar'] : null;
    const geniusStudy={name,mode,sect,formations,saveStars:mode==='save'||mode==='fast',legacy:mode==='legacy',
        ...(['second','hold','hold2','seal','hybrid'].includes(mode)?{prioritySecond:true}:{}),
        ...(mode==='hold'||mode==='hold2'||mode==='hybrid'?{holdFrom:mode==='hold'?0:2}:{}),
        ...(mode==='fast'?{fastReturn:true,auto}:{})};
    const data=study({route:'mirror',seed,auto,experiment:'mirrorGenius',geniusStudy});
    const {meta:m,row:r,lives:l}=data;
    assert.equal(r.stop==='route',false);
    assert.ok(m.prepLives>=5);
    assert.equal(m.prepYears,l.slice(0,m.prepLives).reduce((a,x)=>a+x.years,0));
    if(r.reached) {
        assert.equal(r.school,sect);
        assert.equal(r.body,'sect_genius');
    }
    const gs=l.filter(x=>x.body==='sect_genius');
    assert.equal(gs.length,m.geniusAttempts);
    assert.equal(gs.length,m.hiddenStarts.length);
    for(const life of gs) {
        const t=m.trace[life.life-1];
        assert.deepEqual(t.joins.map(j=>j.sect),[sect]);
        assert.equal(life.sect,sect);
        const log=m.geniusLog[life.life];
        if(name!=='circle') assert.equal(log.circleMax,0);
        if(t.stars<2 || geniusStudy.legacy) assert.equal(log.one+log.two,0);
        if(t.stars===3) assert.ok(log.advanced);
    }
    return data;
}
module.exports={schools,run};
if(!isMainThread) parentPort.on('message',job=>{
    try{parentPort.postMessage(run(job));}
    catch(e){parentPort.postMessage({job,error:e.stack});}
});
else if(require.main===module) {
    const [out,list='hidden,circle,cult,jade,flame,lake',low=1,high=20,threads=12,mode='normal']=process.argv.slice(2);
    assert.ok(['normal','second','hold','hold2','seal','hybrid','save','fast','legacy'].includes(mode));
    fs.mkdirSync(out,{recursive:true});
    const todo=[];
    const file=({name,seed,auto})=>path.join(out,[mode,name,seed,+auto].join('-')+'.json');
    for(let seed=+low;seed<=+high;seed++) for(const auto of [false,true]) for(const name of list.split(',')){
        assert.ok(Object.hasOwn(schools,name));
        const job={name,seed,auto,mode};
        if(!fs.existsSync(file(job)))todo.push(job);
    }
    const n=todo.length,start=Date.now();
    let done=0;
    for(let i=0;i<Math.min(n,Number(threads));i++){
        const w=new Worker(__filename);
        w.on('message',d=>{
            if(d.error){console.error(d);process.exitCode=1;w.terminate();return;}
            const {row:r,meta:m}=d;
            fs.writeFileSync(file({...r,name:m.geniusStudy.name}),JSON.stringify(d),{flag:'wx'});
            done++;
            if(done%10===0||done===n||n<10)console.log(mode,done+'/'+n,Math.round((Date.now()-start)/1000)+'s',m.geniusStudy.name,r.seed,r.auto,r.years,r.stop);
            if(todo.length) w.postMessage(todo.shift());else w.terminate();
        });
        w.postMessage(todo.shift());
    }
}
