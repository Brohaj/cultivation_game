// node docs/beta_walls/moon-series.cjs trial 1
// node docs/beta_walls/moon-series.cjs all > moon-runs.csv
const {simulate} = require('../../tools/simulate-moon');
const schools = ['jade_purity','crimson_flame','abyss_cult'];
const series = {cost:[],limits:[],charge:[],head:[],stock:[],smith:[],trial:[],end:[]};
for (let seed=1;seed<=12;seed++) {
    for (const set of ['survival','practice','forge']) for (const price of [1,2,4])
        series.cost.push({seed,set,stop:'prep',price});
    for (const set of ['survival','quick','master','forge','practice']) for (const capacity of [[1,3,6],[2,4,6],[3,5,7]]) {
        if (set==='master' && capacity[0]===1) continue;
        series.limits.push({seed,set,stop:'prep',price:'pilot',capacity});
    }
    for (const set of ['forge','practice']) for (let i=0;i<3;i++) {
        const doses = set==='forge' ? {guard:3+i*2,extract:1+i*2} : {dao:2+i};
        series.stock.push({seed,set,price:'pilot',alchemist:seed>8,doses});
    }
    series.smith.push({seed,set:'forge',alchemist:seed>8});
}
for (let seed=1;seed<=15;seed++) for (const alchemist of [false,true]) {
    for (const breathPrice of [[16,300,300],[30,650,650],[45,1000,1000]]) {
        series.charge.push({seed,alchemist,price:'pilot',breathPrice,stop:'prep'});
    }
    series.head.push({seed,set:'master',stop:'prep',alchemist});
}
for (let seed=1;seed<=32;seed++) {
    for (const sect of (seed<=20 ? schools : [schools[seed%3]])) {
        for (const v of ['short','long','adaptive','control']) {
            const variant = v==='control' ? 'adaptive' : v;
            series[seed<=20 ? 'trial':'end'].push({
                seed,sect,alchemist:seed<=20 && seed>15,variant,control:v==='control',stop:seed<=20?'recipient':'beta'
            });
        }
    }
}

function row(group, index, r) {
    const {ready,trigger,recipient} = r;
    const at = n => n==null ? '' : Math.floor(n/4)+'.'+(1+n%4);
    const ranks = {};
    for (const rank of [2,3,4]) {
        const s=['cost','limits'].includes(group) ? null : r.ranks?.[rank];
        for (const k of ['body','life','age','pills','refined','dust','essence','rate']) ranks['rank'+rank+'_'+k]=s?.[k];
        ranks['rank'+rank+'_unlocked']=s?.available.join('+');
    }
    return {
        group,index,seed:r.seed,school:r.sect,alchemist:+r.alchemist,set:r.set,
        price:r.price||'game',breath_price:r.breathPrice?.join('/')||'',places:r.capacity?.join('/')||'2/4/6',
        guard:r.doses?.guard||5,extract:r.doses?.extract||5,dao:r.doses?.dao||3,
        grace:['trial','end'].includes(group) ? r.control?'off':r.variant : '',
        prep_life:ready?.life,prep_years:ready?.time,prep_rank:ready?.rank,prep_realm:ready?.realm,
        pills_left:ready?.pills,dust_left:ready?.dust,essence_left:ready?.essence,
        recipient:r.received?.body,recipient_school:recipient?.sect,recipient_age:recipient?.age,
        recipient_peak:recipient?.peak,recipient_end:recipient?.end,recipient_result:recipient?.reason,
        guard_used:r.uses.guard||0,extract_used:r.uses.extract||0,dao_used:r.uses.dao||0,ascend_used:r.uses.ascend||0,
        trigger_age:trigger?.age,from:at(trigger?.origin),to:at(trigger?.after),safe_after:r.recovered,back_after:r.returned,
        lives:r.lives,elapsed:r.elapsed,clicks:r.clicks,stop:recipient && group!=='end' ? recipient.reason : r.stop,...ranks
    };
}
function csv(rows) {
    return [Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(r=>r.join(',')).join('\n')+'\n';
}
module.exports={series,row,csv};
if (require.main===module) {
    const [group='trial',single]=process.argv.slice(2);
    const groups = group==='all' ? Object.keys(series) : [group];
    if (groups.some(g=>!Object.hasOwn(series,g))) throw Error('Серия не найдена');
    const rows=[];
    for (const name of groups) {
        if (single && !series[name][+single-1]) throw Error('Проверьте номер строки');
        series[name].forEach((config,i)=>{
            if (!single || i+1===+single) rows.push(row(name,i+1,simulate(config)));
        });
    }
    process.stdout.write(csv(rows));
}
