// Video start-up tests on the TV (or the laptop) over the web engine's debug port: what a video's start,
// stop and change cost the page's thread (long tasks, late timers) and the worker's frames (gaps).
//   node lab.mjs <http://host:port> <experiment> [json options]
const [base, name = 'idle', optionsJson = '{}'] = process.argv.slice(2);
const options = JSON.parse(optionsJson);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch(base + '/json')).json();
const pageTarget = targets.find((t) => t.type === 'page' && !/devtools/.test(t.url)) ?? targets[0];
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no debug socket')); });
let seq = 0;
const waiting = new Map();
const sessions = [];
ws.onmessage = (event) => {
  const m = JSON.parse(event.data);
  if (m.id && waiting.has(m.id)) { const [ok, no] = waiting.get(m.id); waiting.delete(m.id); m.error ? no(new Error(JSON.stringify(m.error))) : ok(m.result); }
  if (m.method === 'Target.attachedToTarget') sessions.push({ id: m.params.sessionId, type: m.params.targetInfo.type, url: m.params.targetInfo.url });
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, [ok, no]); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
const evaluate = async (expression, sessionId) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await sleep(400);
const worker = sessions.find((s) => s.type === 'worker');
const page = (f, ...args) => evaluate(`(${f})(${args.map((a) => JSON.stringify(a)).join(',')})`);
const inWorker = (f, ...args) => (worker ? evaluate(`(${f})(${args.map((a) => JSON.stringify(a)).join(',')})`, worker.id) : Promise.resolve('no worker'));

const watchPage = () => {
  if (window.__lab) { const L = window.__lab; L.gaps = []; L.tasks = []; L.events = []; L.late = []; return 'reset'; }
  const L = (window.__lab = { gaps: [], tasks: [], events: [], late: [], last: 0, tick: 0 });
  const frame = () => { const t = Date.now(); if (L.last && t - L.last > 28) L.gaps.push([t, t - L.last]); L.last = t; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  // A 10 ms timer that comes late shows the thread was held, in finer steps than the 50 ms long tasks.
  setInterval(() => { const t = Date.now(); if (L.tick && t - L.tick > 30) L.late.push([t, t - L.tick]); L.tick = t; }, 10);
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => L.tasks.push([Math.round(performance.timeOrigin + e.startTime + e.duration), Math.round(e.duration), e.name + ' ' + ((e.attribution && e.attribution[0] && (e.attribution[0].containerSrc || e.attribution[0].containerType)) || '')]))).observe({ entryTypes: ['longtask'] });
  } catch (e) { L.events.push([Date.now(), 'long tasks are not reported here']); }
  L.mark = (m) => L.events.push([Date.now(), m]);
  L.step = (label, f) => { const t = performance.now(); let said = ''; try { f(); } catch (e) { said = ' threw ' + (e && (e.name + ' ' + e.message)); } L.mark(label + ' took ' + Math.round(performance.now() - t) + ' ms' + said); };
  window.addEventListener('message', (e) => { const d = e.data; if (d && d.source === 'bingeit-trailer' && d.state !== 'time') L.mark('youtube says ' + d.state + (d.code ? ' ' + d.code : '')); });
  return 'watching';
};
const watchWorker = () => {
  if (self.__lab) { self.__lab.gaps = []; self.__lab.n = 0; return 'reset'; }
  const L = (self.__lab = { gaps: [], n: 0, last: 0 });
  const frame = () => { const t = Date.now(); L.n++; if (L.last && t - L.last > 28) L.gaps.push([t, t - L.last]); L.last = t; self.requestAnimationFrame(frame); };
  self.requestAnimationFrame(frame);
  return 'watching';
};
const mark = (m) => page((m) => window.__lab.mark(m), m);

// The steps, each run in the page.
const video = {
  make: (o) => { const L = window.__lab; const v = document.createElement('video'); v.muted = !!o.muted; v.style.cssText = `position:fixed;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px;z-index:${o.z};background:#000;` + (o.hidden ? 'display:none;' : ''); ['loadstart', 'loadedmetadata', 'canplay', 'playing', 'waiting', 'error', 'pause', 'emptied', 'seeked'].forEach((n) => v.addEventListener(n, () => L.mark('video ' + n))); L.step('video added', () => document.body.appendChild(v)); window.__v = v; },
  src: (url) => { const L = window.__lab, v = window.__v; L.step('video src', () => (v.src = url)); L.step('video play()', () => { const p = v.play(); p && p.catch((e) => L.mark('play refused: ' + e.message)); }); },
  preload: (url) => { const L = window.__lab, v = window.__v; v.preload = 'auto'; L.step('video src (no play)', () => (v.src = url)); },
  play: () => { const L = window.__lab, v = window.__v; L.step('video play()', () => { const p = v.play(); p && p.catch((e) => L.mark('play refused: ' + e.message)); }); },
  pause: () => window.__lab.step('video pause()', () => window.__v.pause()),
  show: (on) => window.__lab.step('video ' + (on ? 'shown' : 'hidden'), () => (window.__v.style.display = on ? 'block' : 'none')),
  unload: () => { const L = window.__lab, v = window.__v; L.step('video unload', () => { v.removeAttribute('src'); v.load(); }); },
  remove: () => window.__lab.step('video removed', () => window.__v.remove()),
};
const av = {
  open: (url, o) => { const L = window.__lab, a = window.webapis.avplay; L.step('avplay open', () => a.open(url)); L.step('avplay rect', () => a.setDisplayRect(o.x, o.y, o.w, o.h)); a.setListener({ onbufferingstart() { L.mark('avplay buffering'); }, onbufferingcomplete() { L.mark('avplay buffered'); }, onstreamcompleted() { L.mark('avplay ended'); }, onerror(e) { L.mark('avplay error ' + e); }, oncurrentplaytime(t) { if (!L.avFirst && t > 0) { L.avFirst = 1; L.mark('avplay first time ' + t); } } }); L.avFirst = 0; L.mark('avplay prepareAsync'); a.prepareAsync(() => { L.mark('avplay prepared'); if (!o.hold) L.step('avplay play', () => a.play()); }, (e) => L.mark('avplay prepare failed ' + e)); },
  play: () => window.__lab.step('avplay play', () => window.webapis.avplay.play()),
  pause: () => window.__lab.step('avplay pause', () => window.webapis.avplay.pause()),
  stop: () => { const L = window.__lab, a = window.webapis.avplay; L.step('avplay stop', () => a.stop()); L.step('avplay close', () => a.close()); },
  state: () => window.webapis.avplay.getState(),
};
const yt = {
  make: (engine, o) => { const L = window.__lab; const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media'; f.style.cssText = `position:fixed;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px;z-index:${o.z};border:0;` + (o.hidden ? 'visibility:hidden;' : ''); f.src = engine + '/trailer.html?mode=kept'; L.step('youtube frame added', () => document.body.appendChild(f)); window.__yt = f; },
  cmd: (message) => { window.__lab.mark('youtube ' + message.cmd + ' ' + (message.id || '')); window.__yt.contentWindow.postMessage(Object.assign({ target: 'bingeit-trailer' }, message), '*'); },
  remove: () => window.__lab.step('youtube frame removed', () => window.__yt.remove()),
  vis: (on) => window.__lab.step('youtube ' + (on ? 'revealed' : 'hidden by us'), () => (window.__yt.style.visibility = on ? 'visible' : 'hidden')),
  css: (label, css) => window.__lab.step('youtube ' + label, () => Object.assign(window.__yt.style, css)),
  clean: () => new Promise((done) => { const L = window.__lab; const n0 = L.events.length; const t = Date.now(); const check = () => { if (L.events.slice(n0).some((e) => /says clean/.test(e[1])) || Date.now() - t > 8000) done(Date.now() - t); else setTimeout(check, 20); }; check(); }),
};
const block = (ms) => { const L = window.__lab; L.step('page held ' + ms + ' ms on purpose', () => { const t = performance.now(); while (performance.now() - t < ms); }); };

const box = { x: 216, y: 500, w: 828, h: 474, z: 5, muted: false, ...options.box };
const A = options.a ?? 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_5MB.mp4';
const B = options.b ?? 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/720/Jellyfish_720_10s_5MB.mp4';
const ENGINE = options.engine ?? 'http://127.0.0.1:8643';
const T1 = options.t1 ?? 'dQw4w9WgXcQ', T2 = options.t2 ?? 'aqz-KE-bpKQ';
const plans = {
  idle: async () => { await sleep(5000); },
  block: async () => { await sleep(1000); await page(block, 700); await sleep(1500); },
  video: async () => { await page(video.make, box); await sleep(1500); await page(video.src, A); await sleep(7000); await page(video.pause); await sleep(1500); await page(video.src, B); await sleep(7000); await page(video.unload); await sleep(2000); await page(video.src, A); await sleep(6000); await page(video.unload); await sleep(1500); await page(video.remove); await sleep(1000); },
  // Loaded while hidden, shown once it plays: is the cost the pipeline's start, or putting video on screen?
  videoHidden: async () => { await page(video.make, { ...box, hidden: true }); await sleep(1000); await page(video.src, A); await sleep(6000); await page(video.show, true); await sleep(4000); await page(video.show, false); await sleep(3000); await page(video.show, true); await sleep(3000); await page(video.unload); await sleep(1500); await page(video.remove); await sleep(1000); },
  // Made ready ahead (not played), then played: does play() alone cost anything?
  videoAhead: async () => { await page(video.make, box); await sleep(1000); await page(video.preload, A); await sleep(6000); await page(video.play); await sleep(5000); await page(video.pause); await sleep(2000); await page(video.play); await sleep(3000); await page(video.unload); await sleep(1500); await page(video.remove); await sleep(1000); },
  avplay: async () => { await page(av.open, A, box); await sleep(8000); await page(av.pause); await sleep(1500); await page(av.play); await sleep(2500); await page(av.stop); await sleep(2500); await page(av.open, B, box); await sleep(8000); await page(av.stop); await sleep(2500); },
  avplayAhead: async () => { await page(av.open, A, { ...box, hold: true }); await sleep(6000); await page(av.play); await sleep(5000); await page(av.stop); await sleep(2500); },
  youtube: async () => { await page(yt.make, ENGINE, box); await sleep(9000); await page(yt.cmd, { cmd: 'load', id: T1 }); await sleep(9000); await page(yt.cmd, { cmd: 'pause' }); await sleep(2500); await page(yt.cmd, { cmd: 'load', id: T2 }); await sleep(9000); await page(yt.cmd, { cmd: 'pause' }); await sleep(2000); await page(yt.remove); await sleep(1500); },
  ytflow: async () => {
    await page(yt.make, ENGINE, { ...box, hidden: true }); await sleep(12000);
    await mark('--- preview 1: load hidden'); await page(yt.cmd, { cmd: 'load', id: T1 }); await page(yt.clean); await page(yt.vis, true); await sleep(3000);
    await mark('--- leave: hide, pause 400 ms later'); await page(yt.vis, false); await sleep(400); await page(yt.cmd, { cmd: 'pause' }); await sleep(2500);
    await mark('--- preview 2: load hidden'); await page(yt.cmd, { cmd: 'load', id: T2 }); await page(yt.clean); await page(yt.vis, true); await sleep(3000);
    await mark('--- leave: pause while visible, then hide'); await page(yt.cmd, { cmd: 'pause' }); await sleep(400); await page(yt.vis, false); await sleep(2500);
    await mark('--- preview 3: resume the same (play)'); await page(yt.cmd, { cmd: 'play' }); await page(yt.clean); await page(yt.vis, true); await sleep(3000);
    await mark('--- leave: mute only'); await page(yt.cmd, { cmd: 'mute' }); await sleep(1500); await page(yt.vis, false); await sleep(1500); await page(yt.cmd, { cmd: 'pause' }); await sleep(2000);
  },
  ytstyle: async () => {
    await page(yt.make, ENGINE, { ...box, hidden: true }); await sleep(12000);
    await page(yt.cmd, { cmd: 'load', id: T1 }); await page(yt.clean); await page(yt.vis, true); await sleep(4000);
    await mark('--- display none while playing'); await page(yt.css, 'display none', { display: 'none' }); await sleep(2000);
    await mark('--- display block again'); await page(yt.css, 'display block', { display: 'block' }); await sleep(3000);
    await mark('--- move 400px'); await page(yt.css, 'moved', { left: '616px' }); await sleep(2000);
    await mark('--- opacity 0 while playing'); await page(yt.css, 'opacity 0', { opacity: '0' }); await sleep(2000);
    await mark('--- opacity 1'); await page(yt.css, 'opacity 1', { opacity: '1' }); await sleep(2000);
    await mark('--- pause, then display none'); await page(yt.cmd, { cmd: 'pause' }); await sleep(300); await page(yt.css, 'display none', { display: 'none' }); await sleep(2000);
    await mark('--- display block, play'); await page(yt.css, 'display block', { display: 'block' }); await page(yt.cmd, { cmd: 'play' }); await sleep(3000);
  },
  youtubeHidden: async () => { await page(yt.make, ENGINE, { ...box, hidden: true }); await sleep(9000); await page(yt.cmd, { cmd: 'load', id: T1 }); await sleep(9000); await page(yt.cmd, { cmd: 'load', id: T2 }); await sleep(9000); await page(yt.remove); await sleep(1500); },
};
if (!plans[name]) { console.log('experiments:', Object.keys(plans).join(', ')); process.exit(1); }
console.log(`${name} on ${pageTarget.url}; worker ${worker ? 'found' : 'NOT found'}; page ${await page(() => innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio)}`);
console.log('page:', await page(watchPage), '| worker:', await inWorker(watchWorker));
await sleep(600);
const start = Date.now() + (await page(() => Date.now()) - Date.now()); // the TV's clock
await mark('start');
await plans[name]();
await mark('end');
const L = await page(() => { const L = window.__lab; return { gaps: L.gaps, tasks: L.tasks, events: L.events, late: L.late }; });
const W = worker ? await inWorker(() => ({ gaps: self.__lab.gaps, n: self.__lab.n })) : { gaps: [], n: 0 };
const t0 = L.events.find((e) => e[1] === 'start')[0];
const lines = [
  ...L.events.map(([t, m]) => [t, `      ${m}`]),
  ...L.tasks.map(([t, d, w]) => [t - d, `PAGE  long task ${d} ms (${w.trim()})`]),
  ...L.late.filter(([, d]) => d >= 40).map(([t, d]) => [t - d, `page  held ${d} ms`]),
  ...L.gaps.filter(([, d]) => d >= 40).map(([t, d]) => [t - d, `page  frame gap ${d} ms`]),
  ...W.gaps.map(([t, d]) => [t - d, `WORKER frame gap ${d} ms`]),
].sort((a, b) => a[0] - b[0]);
for (const [t, m] of lines) if (t >= t0) console.log(String(((t - t0) / 1000).toFixed(2)).padStart(6), m);
const sum = (rows) => rows.reduce((a, r) => a + r[1], 0);
console.log(`totals: worker frames ${W.n}, worker gaps over 28 ms: ${W.gaps.length} (worst ${Math.max(0, ...W.gaps.map((g) => g[1]))} ms); page long tasks ${L.tasks.length} (${sum(L.tasks)} ms, worst ${Math.max(0, ...L.tasks.map((g) => g[1]))} ms); page held over 30 ms: ${L.late.length} (worst ${Math.max(0, ...L.late.map((g) => g[1]))} ms)`);
ws.close();
