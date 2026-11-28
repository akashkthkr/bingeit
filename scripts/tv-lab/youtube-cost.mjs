// What one YouTube video start costs the TV's page thread, for a given embed page / size / commands.
//   node ytcost.mjs <debug base> '<json: {src, w, h, hidden, steps:[[delayMs, message]...], watchMs}>'
const [base, json] = process.argv.slice(2);
const o = Object.assign({ w: 828, h: 474, watchMs: 6000, id: 'QdBZY2fkU-0' }, JSON.parse(json));
const steps = o.steps || [[0, { cmd: 'load', id: o.id }]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok) => (ws.onopen = ok));
let seq = 0; const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const send = (method, params = {}) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
await ev(`(() => { const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media'; f.style.cssText = 'position:fixed;left:216px;top:500px;width:${o.w}px;height:${o.h}px;z-index:5;border:0;${o.hidden ? 'visibility:hidden;' : ''}${o.css || ''}'; f.src = ${JSON.stringify(o.src)}; document.body.appendChild(f); window.__yt = f; window.__said = []; window.__held = []; window.__t0 = 0; if (window.__ytlab) return 1; window.__ytlab = 1;
  addEventListener('message', (e) => e.data && e.data.source === 'bingeit-trailer' && e.data.state !== 'time' && __said.push([Date.now(), e.data.state + (e.data.code ? ' ' + e.data.code : '')]));
  let tick = 0; setInterval(() => { const n = Date.now(); if (tick && n - tick > 30) __held.push([n - (n - tick), n - tick]); tick = n; }, 10); return 1; })()`);
for (let i = 0; i < 60 && !JSON.stringify(await ev('__said')).includes('ready'); i++) await sleep(250);
const readyIn = await ev('__said.length ? __said[0][0] : 0');
await sleep(4000);
const t0 = await ev('(__held = [], __said = [], __t0 = Date.now())');
for (const [delay, msg] of steps) { await sleep(delay); await ev(`__yt.contentWindow.postMessage(Object.assign({ target: 'bingeit-trailer' }, ${JSON.stringify(msg)}), '*')`); }
await sleep(o.watchMs);
const held = await ev('__held'); const said = await ev('__said');
await ev('__yt.remove()');
const sum = held.reduce((a, h) => a + h[1], 0); const max = Math.max(0, ...held.map((h) => h[1]));
const over = (ms) => held.filter((h) => h[1] > ms).length;
const clean = said.find((s) => s[1] === 'clean');
console.log(`${o.label || ''}: held total ${sum} ms, worst ${max} ms, blocks >100: ${over(100)}, >200: ${over(200)}, >400: ${over(400)}; clean after ${clean ? clean[0] - t0 : '-'} ms; said ${said.map((s) => `${s[0] - t0}:${s[1]}`).join(' ')}`);
if (o.detail) console.log('   blocks:', held.filter((h) => h[1] > 60).map((h) => `${h[0] - t0}+${h[1]}`).join(' '));
ws.close();
