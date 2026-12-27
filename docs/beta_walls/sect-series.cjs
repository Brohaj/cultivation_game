// Сопоставимые маршруты с защитой сект, отдельными вариантами Круга и дохода.
const {Worker, isMainThread, parentPort} = require('node:worker_threads');
const {schools, simulate} = require('./economy-series.cjs');
const curves = {
    previous:[18,9,5], reduced:[10,8,4], low:[8,6,3]
};
function run({variant,sect,seed}) {
    const mode = sect==='abyss_cult' ? 'formations' : sect==='moon_lake' ? 'combined' : 'defense';
    const parts=variant.split('-');
    const r=simulate({mode,sect,seed,standard:parts.includes('standard')},(ctx,options,row)=>{
        const g=ctx.run('game');
        const circle=ctx.run('CULT_FORMATIONS.find(f=>f.id==="wardCircle")');
        if (parts.includes('oldIncome')) g.getStoneIncomeMult=()=>1;
        const curve=parts.find(k=>Object.hasOwn(curves,k));
        if (curve) {
            const [a,b,c]=curves[curve];
            circle.effectAtLevel=n=>(a*Math.min(n,8)+b*Math.max(0,Math.min(n,12)-8)+c*Math.max(0,n-12))/400;
        }
        const cap=parts.find(k=>/^cap\d+$/.test(k));
        if (cap==='cap0') options.policy.formations=['qiPillar','absorptionAltar','breakthroughAltar'];
        if (parts.includes('pagoda') || parts.includes('oldPagoda')) {
            options.policy.formations=['bodyPagoda','bladeArena','breakthroughAltar'];
            // Отклонённый опыт. Доступен только в сравнении, вне игры.
            if (parts.includes('pagoda')) {
                const effect=g.getFormationEffect;
                g.getFormationEffect=function(formation,level) {
                    if (formation.id==='bodyPagoda') return level*(this.flags.attemptedBreakthrough ? .16 : .06);
                    return effect.call(this,formation,level);
                };
            }
        }
        const buy=g.buyFormation;
        row.wardMax=0;
        g.buyFormation=function(id) {
            if (id==='wardCircle' && cap && (this.formations[id] || 0)>=Number(cap.slice(3))) return false;
            const ok=buy.call(this,id);
            if(ok && id==='wardCircle') row.wardMax=Math.max(row.wardMax,this.formations[id]);
            return ok;
        };
    });
    if (r.stop==='target' && r.lastSect!==sect) throw Error('Финиш в другой школе '+sect+' '+seed);
    return {...r,variant};
}
module.exports={run};
if (require.main===module && !isMainThread) parentPort.on('message',task=>parentPort.postMessage(run(task)));
else if(require.main===module){
    const [names='current',group='all',count=20,parallel=10,first=1]=process.argv.slice(2);
    const todo=[];
    for(let seed=+first; seed<+first+(+count); seed++) for(const sect of group==='all'?schools:group.split(',')) {
        for(const variant of names.split(',')) {
            if (!schools.includes(sect) || !variant.split('-').every(k=>Object.hasOwn(curves,k) ||
                ['current','late','standard','oldIncome','cap0','cap8','cap12','cap16','pagoda','oldPagoda'].includes(k))) throw Error('Неверная серия');
            todo.push({seed,sect,variant});
        }
    }
    const total=todo.length;
    let completed=0;
    for(let i=0;i<Math.min(+parallel,total);i++) {
        const worker=new Worker(__filename);
        worker.on('message',r=>{
            console.log(JSON.stringify(r));
            if (++completed%10===0) console.error(completed+'/'+total);
            if(todo.length) worker.postMessage(todo.shift());
            else worker.terminate();
        });
        worker.postMessage(todo.shift());
    }
}
