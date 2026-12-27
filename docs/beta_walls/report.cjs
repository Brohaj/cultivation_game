// Из корня проекта: node docs/beta_walls/report.cjs <каталог-прогонов> [каталог-отчёта]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [dir,out=dir]=process.argv.slice(2);
// Формат этой серии отличается от данных интерактивной карты Весны.
if (out && path.resolve(out) === __dirname) throw new Error('Для старых серий укажите отдельный каталог отчёта.');
const local=require('node:module').createRequire(path.resolve('package.json'));
const ctx=local('./tests/test-support').createContext();
const {sects,realms,tech,bodies}=JSON.parse(ctx.run(`JSON.stringify({
  sects:Object.fromEntries(SECTS.map(t=>[t.id,t.name])),realms:REALMS.slice(0,11).map(t=>t.name),
  tech:Object.fromEntries([...TECHNIQUES,...Object.values(SECT_TECHNIQUES)].map(t=>[t.id,t.name])),
  bodies:Object.fromEntries(REBIRTH_BODIES.map(t=>[t.id,t.name]))
})`));
const experiments={main:'Подготовка Фортуны',push:'Без ранних рассеиваний',genius:'Подготовка Гения Секты',detour:'Визит в Культ и возврат в Нефрит',skipWard:'Культ без покупки уровней Круга',ward8:'Культ · Круг до 8 уровня',ward12:'Культ · Круг до 12 уровня'};
experiments.wardHold='Круг 12 · оставить место';
experiments.wardTrust='Круг 12 · оставить место и купить «Доверие старейшин»';
const ordered=(o,k)=>Object.keys(o).indexOf(k);
const data=fs.readdirSync(dir).filter(f=>/^[a-zA-Z0-9]+-[a-z_]+-\d+\.json$/.test(f) && Object.hasOwn(experiments,f.split('-')[0]))
  .map(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')))
  .sort((a,b)=>ordered(experiments,a.experiment)-ordered(experiments,b.experiment)||ordered(sects,a.sect)-ordered(sects,b.sect)||a.seed-b.seed);
const series=[['experiment','sect','seed','stop','lives','years','peak','body','first_ready_9_4','first_roll_9_4','rolls_9_4','years_after_ready','deaths','retirements','setbacks','first_join_life','first_join_at','first_join_year','actual_final_sect']];
const lives=[['experiment','sect','seed','life','body','stars','start','peak','end','reason','years','age','actual_sects','join_stages','dao_lost','slots','attempts','failures','setbacks','qi_only','dao_only','both','full','ready_to_end_9_4','first_roll_9_4_equipped']];
const words=[],index=new Map();
function token(text) {
  assert.ok(text);
  if(!index.has(text)) { index.set(text,words.length); words.push(text); }
  return index.get(text);
}
const builds=[],buildIds=new Map();
function build(ids) {
  if(!ids) return -1;
  const key=ids.join(',');
  if(!buildIds.has(key)) {buildIds.set(key,builds.length); builds.push(ids.map(t=>token(tech[t])));}
  return buildIds.get(key);
}
const runs=data.map(r=>{
  let elapsed=0, firstReady=null, firstRoll=null,rolls=0,join=null;
  const peak=Math.max(...r.lives.map(l=>Number(l.peak))).toFixed(1);
  const last=r.lives.at(-1),prefix=[r.experiment,r.sect,r.seed];
  const rows=r.lives.map(l=>{
    const d=l.detail, attempts=d.attempts;
    const fin=attempts.filter(t=>t.at==='9.4');
    if(fin.length) firstRoll??=elapsed+fin[0].year-d.year;
    if(d.ready) firstReady??=elapsed+d.ready.year-d.year;
    rolls+=fin.length;
    const js=d.joins.map((j,i)=>{
      const age=j.year-d.year;
      if(j.id===r.sect) join??=[l.life,j.at,elapsed+age];
      return [token(sects[j.id]),j.at,age+l.age-l.years,d.exits[i-1]?.dao||0];
    });
    const map=new Map();
    function row(q) {
      const key=q.at+'/'+q.id;
      if(!map.has(key))map.set(key,{at:q.at,id:q.id,a:[]});
      return map.get(key);
    }
    for(const t of Object.values(d.years))Object.assign(row(t),t);
    for(const a of attempts)row(a).a.push(a);
    const stages=[...map.values()].sort((a,b)=>Number(a.at)-Number(b.at)).map(t=>{
      const first=t.a[0];
      return [t.at,token(sects[t.id]||'Без секты'),t.qi||0,t.dao||0,t.both||0,t.ready||0,t.a.length,
        t.a.filter(a=>['demon','fail','abyssChoice'].includes(a.result)).length,t.a.filter(a=>a.result==='demon').length,
        first?Math.round(first.chance*1000)/10:null,first?.slots??null,build(first?.known),build(first?.equipped),
        first?Math.round(first.risk*1000)/10:null,first?(first.formations.wardCircle||0):null];
    });
    const totals=[2,3,4,5].map(i=>stages.reduce((s,t)=>s+t[i],0));
    assert.equal(totals.reduce((s,n)=>s+n,0),l.years);
    const ready=d.ready?l.year-d.ready.year:null;
    lives.push([...prefix,l.life,l.body,d.stars,l.start,l.peak,l.end,l.reason,l.years,l.age,d.joins.map(j=>j.id).join('|'),
      d.joins.map(j=>j.at).join('|'),d.exits.map(e=>e.dao).join('|'),l.techSlots,attempts.length,l.recoveries.length,l.recoveries.filter(f=>f.outcome==='demon').length,
      ...totals,ready,fin[0]?.equipped.join('|')]);
    elapsed+=l.years;
    return [l.life,l.years,token(bodies[l.body]),l.reason,l.peak,l.end,js,ready,stages];
  });
  assert.equal(elapsed,r.elapsed);
  assert.equal(r.reached,peak==='10.1');
  series.push([...prefix,r.stop,rows.length,elapsed,peak,last.body,firstReady,firstRoll,rolls,
    firstReady!=null&&r.reached?elapsed-firstReady:null,r.lives.filter(l=>l.reason==='death').length,
    r.lives.filter(l=>l.reason==='retire').length,r.lives.flatMap(l=>l.recoveries).filter(t=>t.outcome==='demon').length,
    ...(join||[null,null,null]),last.sect]);
  return [r.sect,r.experiment,r.seed,r.reached,r.elapsed,r.stop,rows];
});
const formationRanks=!!data[0]?.formationRanks;
assert.ok(data.every(r=>!!r.formationRanks===formationRanks),'Серии до и после изменения рангов нужно собирать в разных каталогах');
const packed=JSON.stringify({sects,realms,experiments,words,builds,runs,formationRanks});
const decode=({sects,realms,experiments,words,builds,runs,formationRanks})=>{
  const names=i=>builds[i]?.map(k=>words[k])||[];
  return {sects,realms,experiments,formationRanks,runs:runs.map(([sect,experiment,seed,ok,elapsed,stop,L])=>({
    sect,experiment,seed,ok,elapsed,stop,lives:L.map(([n,years,b,reason,peak,end,J,ready,S])=>({
      n,years,body:words[b],reason,peak,end,ready,joins:J.map(([i,at,age,loss])=>({name:words[i],at,age,loss})),
      stages:S.map(([at,i,qi,dao,both,ready,attempts,fail,demons,chance,slots,k,e,risk,ward])=>({
        at,sect:words[i],qi,dao,both,ready,attempts,fail,demons,chance,slots,risk,ward,known:names(k),equipped:names(e)
      }))
    }))
  }))};
};
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'data.js'),'// Измерения из report.cjs. Сроки в игровых годах.\nwindow.WALLS = ('+decode.toString()+')('+packed+');\n');
for(const [file,rows] of [['runs',series],['lives',lives]]) {
  fs.writeFileSync(path.join(out,file+'.csv'),rows.map(row=>row.map(x=>x??'').join(';')).join('\n')+'\n');
}
console.log(runs.length,'серий,',lives.length-1,'жизней');
