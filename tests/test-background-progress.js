// Компенсация фоновой вкладки должна соблюдать тот же порядок тиков и лет, что обычная игра.
const assert = require('node:assert/strict');
const test = require('node:test');
const {createContext} = require('./test-support');

function expeditionContext() {
    const ctx=createContext();
    ctx.run(`game.reset();game.selectSpiritualRoot('common');game.realmIndex=3;game.stones=1000;
        Math.random=()=>0;game.getCombatPower=()=>10000;game.qiPerSec=()=>10;
        game.checkWorldEvent=game.tickAdventureRumors=game.checkMilestones=game.triggerEvent=()=>{};
        game.startExpedition('spirit_forest');game.qi=0;
        Date.now=()=>100000;game.tickTimer=1;
        game._lastTickTime=40000;game._lastYearTime=40000;game._lastEventTime=40000;
        game._startVisibilityHandler();`);
    return ctx;
}

test('Возврат через минуту восстанавливает медитацию после похода как обычные тики', () => {
    const background=expeditionContext(),foreground=expeditionContext();
    background.run('game._visHandler();');
    foreground.run('for(let i=1;i<=300;i++){game.tick();if(i%25===0)game.passYear();}');
    for (const field of ['qi','years','totalMeditations','meditationYears','stones']) {
        assert.equal(background.run(`game.${field}`),foreground.run(`game.${field}`),field);
    }
    assert.equal(background.run('game.totalMeditations'),50);
    assert.equal(background.run('game.expedition'),null);
});

test('Один предел компенсации в 200 лет для практики, возраста и событий', () => {
    const ctx=createContext();
    ctx.run(`Date.now=()=>2000000;game.tickTimer=1;
        game._lastTickTime=1000;game._lastYearTime=1000;game._lastEventTime=1000;
        var counts={ticks:0,years:0,events:0};var eventYears=[];
        game.tick=()=>counts.ticks++;game.passYear=()=>counts.years++;
        game.triggerEvent=()=>{counts.events++;eventYears.push(counts.years);};
        game._startVisibilityHandler();game._visHandler();`);
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(counts)')),{ticks:5000,years:200,events:66});
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(eventYears)')),Array.from({length:66},(_,i)=>(i+1)*3));
    ctx.run('game._visHandler();');
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(counts)')),{ticks:5000,years:200,events:66});
});

test('Компенсация прекращает жизнь в момент смерти, не исполняя последующие события', () => {
    const ctx=createContext();
    ctx.run(`Date.now=()=>100000;game.tickTimer=1;
        game._lastTickTime=40000;game._lastYearTime=40000;game._lastEventTime=40000;
        var counts={ticks:0,years:0,events:0};game.tick=()=>counts.ticks++;
        game.passYear=()=>{counts.years++;game.gameOver=true;};game.triggerEvent=()=>counts.events++;
        game._startVisibilityHandler();game._visHandler();`);
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(counts)')),{ticks:25,years:1,events:0});
});

test('Большое ускорение использует положительные интервалы и в игре, и при компенсации', () => {
    const ctx=createContext();
    ctx.run(`var intervals=[];setInterval=(fn,ms)=>{intervals.push(ms);return intervals.length;};
        game.getSpeedMultiplier=()=>225;game.start();
        Date.now=()=>2000000;game._lastTickTime=1000;game._lastYearTime=1000;game._lastEventTime=1000;
        var ticksBeforeFirstYear=null;var tickCount=0;game.tick=()=>tickCount++;
        game.passYear=()=>{if(ticksBeforeFirstYear===null)ticksBeforeFirstYear=tickCount;};
        game.triggerEvent=()=>{};game._visHandler();`);
    assert.deepEqual(JSON.parse(ctx.run('JSON.stringify(intervals.slice(0,3))')),[1,22,66]);
    // Интервал ОС округляется до 1 мс, игровые тики занимают 22/25 мс.
    assert.equal(ctx.run('ticksBeforeFirstYear'),25);
    assert.equal(ctx.run('tickCount'),5000);
});

test('Задержанные таймеры практики и года не теряют тики и не удваивают события', () => {
    const ctx = createContext();
    ctx.run(`
        let clock=1700000000000;
        Date.now=()=>clock;
        const queue=[];
        setInterval=cb=>queue.push(cb);
        const atYear=[],atEvent=[];
        let ticks=0;
        game.tick=()=>ticks++;
        game.passYear=()=>atYear.push(ticks);
        game.triggerEvent=()=>atEvent.push(atYear.length);
        game.debugSpeed=100;game.start();
        const [tick,year,event]=queue;
        for(let i=0;i<60;i++){clock+=4;tick()}
        clock+=10;year();event();tick();
    `);
    assert.deepEqual(Array.from(ctx.run('atYear')), [25,50,75,100,125]);
    assert.deepEqual(Array.from(ctx.run('atEvent')), [3]);
    assert.equal(ctx.run('ticks'),125);
    ctx.run('game.pause();clock+=5000;tick();year();event()');
    assert.equal(ctx.run('ticks'),125);
});

for (const minutes of [1,5,10]) {
    test(`Фон ${minutes} мин и активная игра одинаково рассчитывают годы, учеников, поход и практику`, () => {
        const bg = expeditionContext(), fg = expeditionContext();
        for (const ctx of [bg,fg]) ctx.run(`
            Math.random=()=>.5; game.realmIndex=7; game.years=100; game.birthYear=0;
            game.sect={id:'jade_purity',rank:1,contribution:100}; game.stones=10000;
            game.hireDisciple(game.getDiscipleCandidates()[0].id); game.learnTechnique('basic_breathing');
            Date.now=()=>40000+${minutes}*60000;`);
        bg.run('game._visHandler();');
        fg.run(`for(let i=1;i<=${minutes}*300;i++){game.tick();if(i%25===0)game.passYear();}`);
        for (const field of ['qi','years','stones','meditationYears','techXP','disciplesState','expedition','activityXP']) {
            const read = `JSON.stringify(game.${field})`;
            assert.equal(bg.run(read), fg.run(read), field);
        }
        assert.equal(bg.run('game.years'), 100+12*minutes);
    });
}

test('Неполный год, ускорение и пауза сохраняют фазу после возврата', () => {
    const ctx = createContext();
    ctx.run(`let clock=10000;Date.now=()=>clock;game.debugSpeed=2;game.start();
        game.triggerEvent=()=>{};clock+=6300;game._visHandler();`);
    assert.equal(ctx.run('game.years'),18);
    assert.equal(ctx.run('game.totalMeditations'),63);
    assert.equal(ctx.run('game.getYearTimerProgress()'),.52);
    ctx.run('game.pause();clock+=600000;game._visHandler();game.start();');
    assert.equal(ctx.run('game.years'),18);
    assert.equal(ctx.run('game.getYearTimerProgress()'),.52);
});

test('Рост «Памяти Забвения» в фоне сохраняет скорость и фазы всех трёх таймеров', () => {
    const fg = createContext(), bg = createContext();
    for (const ctx of [fg, bg]) ctx.run(`
        // Запускаем настоящие callback-и start(), включая повторное планирование
        // при росте техники. В скрытой вкладке браузер тоже может их вызвать.
        let now = 10000, nextId = 0, events = 0;
        const queue = new Map();
        Date.now = () => now;
        function schedule(callback, ms, repeat) {
            const id = ++nextId;
            queue.set(id, {callback, at:now+ms, period:repeat ? ms : 0});
            return id;
        }
        setInterval = (callback,ms) => schedule(callback,ms,true);
        setTimeout = (callback,ms) => schedule(callback,ms,false);
        clearInterval = clearTimeout = id => queue.delete(id);
        function advance(ms) {
            const end = now + ms;
            while (queue.size) {
                const [id, timer] = [...queue].sort((a,b) => a[1].at-b[1].at)[0];
                if (timer.at > end) break;
                now = timer.at;
                if (timer.period) timer.at += timer.period;
                else queue.delete(id);
                timer.callback();
            }
            now = end;
        }
        Math.random = () => 0.2;
        game.selectSpiritualRoot('common');
        game.realmIndex=9; game.years=100; game.birthYear=0;
        game.checkWorldEvent=game.tickAdventureRumors=game.checkMilestones=()=>{};
        game.triggerEvent=()=>{ game._lastEventTime=Date.now(); events++; };
        game.learnTechnique('oblivion_memory');
        game.techXP.oblivion_memory=game.techXpNeeded('oblivion_memory')-0.00001;
        game.start();
    `);
    fg.run('advance(600000)');
    bg.run('document.hidden=true; game._visHandler(); advance(600000)');
    assert.equal(bg.run('game.totalMeditations'), 0);
    // Уже запланированный callback может выполниться до события visibilitychange.
    bg.run('document.hidden=false; queue.get(game.tickTimer).callback(); game._visHandler()');
    assert.equal(fg.run('game.techLevels.oblivion_memory'), 2);
    assert.ok(fg.run('game.years') > 220);
    for (const field of ['game.years','game.totalMeditations','events','game.techLevels.oblivion_memory',
        'game.getSpeedMultiplier()','JSON.stringify(game._timerIntervals)']) {
        assert.equal(bg.run(field), fg.run(field), field);
    }
    for (const timer of ['tick','year','event']) {
        const phase = 'game._getTimerProgress().'+timer;
        assert.ok(Math.abs(bg.run(phase)-fg.run(phase)) < 1e-9, timer);
    }
});
