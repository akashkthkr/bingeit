// Two kept YouTube players in the WebGL app's page on the TV: A plays while B (hidden) loads the next trailer
// and pauses; then they swap. Reports the page's held time, the worker's frame gaps, and each player's state.
//   node two-players.mjs <debug base> [engine] [id1] [id2]
const [base, engine = 'http://127.0.0.1:8643', T1 = 'QdBZY2fkU-0', T2 = 'ByXuk9QqQkk'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok) => (ws.onopen = ok));
let seq = 0; const waiting = new Map(); const sessions = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Target.attachedToTarget') sessions.push(m.params); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
const ev = async (expression, sid) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sid); return r.result?.result?.value; };
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await sleep(400);
const worker = sessions.find((s) => s.targetInfo.type === 'worker');
await ev(`(() => { self.__gaps = []; let last = 0; const f = () => { const n = Date.now(); if (last && n - last > 28) self.__gaps.push([n, n - last]); last = n; self.requestAnimationFrame(f); }; self.requestAnimationFrame(f); return 1; })()`, worker.sessionId);
await ev(`(() => {
  const L = (window.__two = { ev: [], held: [], frames: {} });
  let tick = 0; setInterval(() => { const n = Date.now(); if (tick && n - tick > 40) L.held.push([n, n - tick]); tick = n; }, 10);
  const make = (name, hidden) => { const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media'; f.style.cssText = 'position:fixed;left:216px;top:500px;width:800px;height:450px;z-index:' + (name === 'A' ? 6 : 5) + ';border:0;' + (hidden ? 'visibility:hidden;' : ''); f.src = '${engine}/trailer.html?mode=kept'; document.body.appendChild(f); L.frames[name] = f; };
  addEventListener('message', (e) => { const d = e.data; if (!d || d.source !== 'bingeit-trailer') return; const who = Object.keys(L.frames).find((k) => L.frames[k].contentWindow === e.source) || '?'; if (d.state === 'time') { L.time = L.time || {}; L.time[who] = [Date.now(), d.time, d.playing]; } else L.ev.push([Date.now(), who + ' ' + d.state + ' ' + (d.id || '')]); });
  make('A', true); make('B', true);
  L.cmd = (who, m) => { L.ev.push([Date.now(), 'tell ' + who + ' ' + m.cmd + ' ' + (m.id || '')]); L.frames[who].contentWindow.postMessage(Object.assign({ target: 'bingeit-trailer' }, m), '*'); };
  L.vis = (who, on) => { L.frames[who].style.visibility = on ? 'visible' : 'hidden'; L.ev.push([Date.now(), who + (on ? ' shown' : ' hidden')]); };
  L.mark = (m) => L.ev.push([Date.now(), '--- ' + m]);
  return 1; })()`);
const page = (expr) => ev(expr);
const waitState = async (who, state, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const hit = await page(`window.__two.ev.some((e) => e[1].startsWith('${who} ${state}') && e[0] > ${t0} - 50)`); if (hit) return Date.now() - t0; await sleep(60); } return -1; };
const timeOf = (who) => page(`JSON.stringify((window.__two.time || {})['${who}'] || null)`);
await sleep(15000); // both players made
await page(`window.__two.mark('A loads ${T1}'), window.__two.cmd('A', { cmd: 'load', id: '${T1}' })`);
console.log('A clean after', await waitState('A', 'clean'), 'ms'); await page(`window.__two.vis('A', true)`);
await sleep(3000);
const a1 = await timeOf('A');
await page(`window.__two.mark('B loads ${T2}, hidden, while A plays'), window.__two.cmd('B', { cmd: 'load', id: '${T2}' })`);
console.log('B clean after', await waitState('B', 'clean'), 'ms'); await page(`window.__two.cmd('B', { cmd: 'pause' })`);
await sleep(2500);
const a2 = await timeOf('A');
console.log('A while B loaded: before', a1, 'after', a2);
await page(`window.__two.mark('swap: A pause+hide, B show+play'), window.__two.cmd('A', { cmd: 'pause' }), window.__two.vis('A', false), window.__two.vis('B', true), window.__two.cmd('B', { cmd: 'play' })`);
console.log('B clean after swap', await waitState('B', 'clean', 5000), 'ms');
await sleep(3000);
console.log('B playing?', await timeOf('B'));
await page(`window.__two.mark('end')`);
const L = JSON.parse(await page(`JSON.stringify({ ev: window.__two.ev, held: window.__two.held })`));
const gaps = await ev('self.__gaps', worker.sessionId);
const marks = L.ev.filter((e) => e[1].startsWith('---'));
for (let i = 0; i < marks.length - 1; i++) {
  const [a, b] = [marks[i][0], marks[i + 1][0]];
  const held = L.held.filter(([n, d]) => n - d >= a && n - d < b).map(([, d]) => d);
  const wg = gaps.filter(([n, d]) => n - d >= a && n - d < b).map(([, d]) => d);
  console.log(`${marks[i][1]}: page held ${held.reduce((x, y) => x + y, 0)} ms (worst ${Math.max(0, ...held)}), worker gaps over 28 ms: ${wg.length} (worst ${Math.max(0, ...wg)})`);
  console.log('     ', L.ev.filter((e) => e[0] >= a && e[0] < b && !e[1].startsWith('---')).map((e) => `+${e[0] - a} ${e[1]}`).join(' | ').slice(0, 400));
}
ws.close(); process.exit(0);
