/* GameMusic: independent, small Opus chunks, scheduled on a single audio clock. */
(() => {
  'use strict';
  // В симуляторе нет браузерного аудиовыхода и URL исполняемого скрипта.
  if (!document.currentScript?.src) return;
  const baseURL = new URL('./audio/', document.currentScript.src);
  const frames = 527055448, rate = 48000, duration = frames / rate;
  const count = 732, step = 15, ahead = 5, cache = new Map(), active = new Set();
  const events = new EventTarget();
  let context, output, controller, timer, pending, files;
  let generation = 0, cursor = 0, volume = 0.35, state = 'idle', wanted = false;
  let total = 0, received = 0, problem = '', loop = true;
  const length = i => i === count - 1 ? duration - i * step : step;
  const indexAt = pos => Math.min(count - 1, Math.floor(pos / step));
  const filename = i => String(i).padStart(4,'0') + '.ogg';
  const clamp = (x, max) => Math.min(max, Math.max(0, Number(x) || 0));
  const report = value => {
    state = value;
    events.dispatchEvent(new Event('change'));
  };
  // При запуске index.html с диска fetch недоступен. Браузер может
  // воспроизводить соседние файлы через один и тот же элемент audio.
  if (baseURL.protocol === 'file:') {
    let media, part = 0;
    function pauseLocal() {
      wanted = false;
      media?.pause();
      report('paused');
    }
    function failedLocal() {
      if (!wanted) return;
      wanted = false;
      problem = 'Не удалось воспроизвести music/audio/' + filename(part);
      report('error');
    }
    async function playLocal() {
      if (wanted) return;
      if (!media) {
        media = new Audio();
        media.onplaying = () => { if (wanted) report('playing'); };
        media.onwaiting = () => { if (wanted) report('buffering'); };
        media.onerror = failedLocal;
        media.onended = () => {
          if (!wanted || !media.ended) return;
          wanted = false;
          cursor = part === count-1 ? duration : (part+1)*step;
          if (cursor >= duration && !loop) return report('ended');
          playLocal();
        };
      }
      if (cursor >= duration) cursor = 0;
      wanted = true;
      problem = '';
      report('loading');
      part = indexAt(cursor);
      const src = new URL(filename(part), baseURL).href;
      if (media.src !== src || media.error) {
        media.src = src;
        received++;
      }
      media.volume = volume;
      media.currentTime = cursor - part*step;
      try { await media.play(); }
      catch (err) { if (err.name !== 'AbortError') failedLocal(); }
    }
    function localPosition() {
      return wanted ? part*step + Math.min(media.currentTime, length(part)) : cursor;
    }
    function pausePlayback() {
      cursor = localPosition();
      pauseLocal();
    }
    async function seekLocal(t) {
      const resume = wanted;
      pauseLocal();
      cursor = clamp(t,duration);
      if (resume) await playLocal();
    }
    window.GameMusic = {
      play:playLocal, pause:pausePlayback, seek:seekLocal,
      stop(){ pauseLocal(); cursor = 0; report('idle'); },
      duration, count, events,
      get state(){return state;}, get error(){return problem;},
      get playing(){return wanted;}, get currentTime(){return localPosition();},
      get part(){return indexAt(localPosition())+1;},
      get bytes(){return 0;}, get loadedParts(){return received;},
      get volume(){return volume;}, set volume(v){
        volume=clamp(v,1);
        if (media) media.volume=volume;
      },
      get loop(){return loop;},set loop(value){loop=!!value;}
    };
    return;
  }
  function position() {
    if (!wanted || !context) return cursor;
    const now = context.currentTime;
    let pos = cursor;
    for (const n of active) {
      if (now >= n.when) pos = n.i * step + n.from + Math.min(now - n.when, n.until - n.when);
    }
    return Math.min(duration, pos);
  }
  function stopNodes() {
    generation++;
    clearTimeout(timer);
    controller?.abort();
    pending = null;
    for (const n of active) {
      n.node.onended = null;
      n.node.stop();
      n.node.disconnect();
    }
    active.clear();
  }
  function pause() {
    if (!wanted) return;
    cursor = position();
    wanted = false;
    stopNodes();
    if (context?.state === 'running') context.suspend().catch(() => {});
    report('paused');
  }
  function stop() {
    pause();
    cursor = 0;
    cache.clear();
    report('idle');
  }
  const interrupted = () => new DOMException('Playback cancelled','AbortError');
  async function load(i, token, signal) {
    if (cache.has(i)) return cache.get(i);
    const name = filename(i);
    let bytes;
    if (files) {
      const file = files.get(name);
      if (!file) throw new Error('В папке нет файла ' + name);
      bytes = await file.arrayBuffer();
    } else {
      const path = new URL(name, baseURL);
      if (path.protocol === 'file:') throw new Error('Выберите папку audio или откройте страницу через HTTP.');
      const response = await fetch(path, {signal});
      if (!response.ok) throw new Error('Ошибка загрузки ' + name + ' (HTTP ' + response.status + ')');
      bytes = await response.arrayBuffer();
    }
    if (signal.aborted || token !== generation) throw interrupted();
    total += bytes.byteLength;
    received++;
    const audio = await context.decodeAudioData(bytes);
    if (signal.aborted || token !== generation) throw interrupted();
    // Some decoders leave initial Opus preroll or trailing padding in the result.
    const extra = audio.duration - length(i);
    const front = (i ? .2 : 0) + 312 / rate;
    // Chromium иногда отбрасывает первые 312 отсчётов дважды у 0000.ogg.
    // Выравниваем начало по часам записи, чтобы стык с 0001 остался точным.
    const missingHead = i === 0 && Math.round(extra * rate) === -312;
    const skip = missingHead ? -312 / rate
      : extra > .15 ? (extra > .211 ? .2 : Math.min(extra, front)) : 0;
    if ((!missingHead && extra < -.001) || extra > .24) throw new Error('Браузер некорректно декодировал Ogg Opus.');
    const data = {audio,skip};
    while (cache.size >= 2) cache.delete(cache.keys().next().value);
    cache.set(i, data);
    return data;
  }
  function fail(err, token) {
    if (token !== generation) return;
    pause();
    problem = err.name === 'EncodingError' ? 'Не удалось прочитать Ogg Opus в этом браузере.' : err.message;
    report('error');
  }
  async function schedule(i, from, when, token, signal) {
    if (token !== generation || !wanted) return;
    let data;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        data = await load(i, token, signal);
        break;
      } catch (e) {
        if (token !== generation || signal.aborted) return;
        if (attempt === 2 || files || e.name === 'EncodingError') throw e;
        await new Promise(resolve => setTimeout(resolve, (attempt+1)*500));
        if (token !== generation) return;
      }
    }
    if (!wanted || token !== generation) return;
    const node = context.createBufferSource();
    node.buffer = data.audio;
    node.connect(output);
    const start = Math.max(when, context.currentTime + 0.025);
    const span = length(i) - from;
    const n = {i, from, when:start, until:start+span, node};
    const last = i === count - 1;
    let requested = false;
    function next() {
      if (requested || token !== generation || !wanted || (last && !loop)) return;
      // Do not fetch ahead if the browser suspended the audio clock.
      const delay = n.until - context.currentTime - ahead;
      if (delay > .06) {
        timer = setTimeout(next, delay*1000);
        return;
      }
      requested = true;
      schedule((i+1)%count, 0, n.until, token, signal).catch(e => fail(e,token));
    }
    node.onended = () => {
      active.delete(n);
      node.disconnect();
      if (token !== generation || !wanted) return;
      cursor = last && loop ? 0 : i*step+length(i);
      if (last && !loop && !active.size) {
        wanted = false;
        report('ended');
        return;
      }
      if (!active.size) {
        report('buffering');
        next();
      }
    };
    const lead = Math.max(0, -data.skip - from);
    node.start(start + lead, Math.max(0, data.skip + from), span - lead);
    active.add(n);
    report('playing');
    timer = setTimeout(next, Math.max(0,(n.until - context.currentTime - ahead)*1000));
  }
  function play() {
    if (wanted && context) {
      if (context.state !== 'running') return context.resume();
      return pending || Promise.resolve();
    }
    stopNodes();
    const token = generation;
    wanted = true;
    if (cursor >= duration) cursor = 0;
    problem = '';
    controller = new AbortController();
    const signal = controller.signal;
    report('loading');
    pending = (async () => {
      try {
        if (!context) {
          const AC = window.AudioContext || window.webkitAudioContext;
          context = new AC({sampleRate:rate, latencyHint:'playback'});
          output = context.createGain();
          output.gain.value = volume;
          output.connect(context.destination);
        }
        await context.resume();
        if (token !== generation) return;
        const i = indexAt(cursor);
        await schedule(i, cursor - i*step, 0, token, signal);
      } catch (e) { fail(e,token); }
    })();
    return pending;
  }
  function seek(t) {
    const resume = wanted;
    stopNodes();
    wanted = false;
    cursor = clamp(t,duration);
    if (resume) return play();
    report('paused');
    return Promise.resolve();
  }
  window.GameMusic = {
    play, pause, stop, seek, duration, count, events,
    get state(){return state;}, get error(){return problem;},
    get playing(){return wanted;}, get currentTime(){return position();},
    get part(){return indexAt(position())+1;},
    get bytes(){return total;}, get loadedParts(){return received;},
    get volume(){return volume;}, set volume(v){
      volume=clamp(v,1);
      if (output) output.gain.setTargetAtTime(volume,context.currentTime,.015);
    },
    get loop(){return loop;},set loop(value){loop=!!value;},
    useFiles(list) {
      const selection = new Map(Array.from(list).filter(f => /^\d{4}\.ogg$/.test(f.name)).map(f => [f.name,f]));
      if (selection.size !== count || !selection.has(filename(0)) || !selection.has(filename(count-1))) {
        throw new Error('Выберите папку music/audio целиком. В ней должно быть 732 файла .ogg.');
      }
      stop();
      files=selection;
      total=received=0;
      problem='';
      report('idle');
    }
  };
})();
