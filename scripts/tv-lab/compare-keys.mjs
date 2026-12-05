// The same presses in either BingeIt app, timed the same way through the TV's inspector: from the page's
// keydown to the end of the first frame drawn after it (two frames on the thread that draws: the page's
// for the page-based app, the worker's for the WebGL app), and that thread's late frames (>25 ms) in the
// 700 ms after. Launches the app fresh with its inspector first.
//   node compare-keys.mjs <package> <engine port> <local inspector port> <keys> <gap ms> [wait s]
import { execFileSync, spawn } from 'node:child_process';
import { TV } from './tv.mjs';
const [pkg, enginePort, localPort, keysArg, gapArg, waitArg = '14'] = process.argv.slice(2);
const SDB = process.env.SDB || process.env.HOME + '/tizen-studio/tools/sdb';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sdb = (...a) => { try { return execFileSync(SDB, a, { encoding: 'utf8', timeout: 20000 }); } catch (e) { return String(e.stdout || ''); } };
const connect = () => { for (let i = 0; i < 6; i++) { sdb('connect', TV); if (sdb('devices').includes(TV)) return; } };
connect();
sdb('shell', `0 kill ${pkg}`);
await sleep(2500);
const child = spawn(SDB, ['shell', `0 debug ${pkg}.BingeIt`]);
let out = '';
child.stdout.on('data', (d) => (out += d));
let port;
for (let i = 0; i < 200 && !port; i++) { await sleep(50); port = out.match(/port: (\d+)/)?.[1]; }
connect();
sdb('forward', `tcp:${localPort}`, `tcp:${port}`);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const t = (await (await fetch(`http://127.0.0.1:${localPort}/json`)).json()).find((x) => x.type === 'page');
    if (t) { ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${localPort}`)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); }
  } catch { ws = undefined; await sleep(50); }
}
let seq = 0; const waiting = new Map(); const sessions = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Target.attachedToTarget') sessions.push(m.params); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
const ev = async (expression, sid) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sid)).result?.result?.value;
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await sleep(Number(waitArg) * 1000); // Home up and settled
// Mute (the app's own development command), then the probes.
await fetch(`http://${TV}:${enginePort}/api/remote`, { method: 'POST', body: '900001' });
await sleep(800);
const worker = sessions.find((s) => s.targetInfo.type === 'worker' && !/decoder|image/i.test(s.targetInfo.url));
await ev(`(() => { window.__k = []; window.__pf = []; addEventListener('keydown', () => { const t = Date.now(); window.__k.push(t); requestAnimationFrame(() => requestAnimationFrame(() => window.__pf.push([t, Date.now()]))); }, true); const loop = () => { (window.__frames || (window.__frames = [])).push(Date.now()); requestAnimationFrame(loop); }; requestAnimationFrame(loop); return 1; })()`);
if (worker) await ev(`(() => { self.__wf = []; self.__wk = []; self.addEventListener('message', (e) => { const d = e.data; if (d && d.type === 'key' && !d.up) { const t = Date.now(); self.__wk.push(t); self.requestAnimationFrame(() => self.requestAnimationFrame(() => self.__wf.push([t, Date.now()]))); } }); const loop = () => { self.__wframes = self.__wframes || []; self.__wframes.push(Date.now()); self.requestAnimationFrame(loop); }; self.requestAnimationFrame(loop); return 1; })()`, worker.sessionId);
const CODES = { left: 37, right: 39, up: 38, down: 40 };
for (const k of keysArg.split(',')) { await fetch(`http://${TV}:${enginePort}/api/remote`, { method: 'POST', body: String(CODES[k]) }); await sleep(Number(gapArg)); }
await sleep(1000);
const keys = await ev('window.__k');
const done = worker ? await ev('self.__wf', worker.sessionId) : await ev('window.__pf');
const frames = worker ? await ev('self.__wframes', worker.sessionId) : await ev('window.__frames');
const lat = keys.map((t, i) => (done[i] ? done[i][1] - t : NaN));
let late = 0, worst = 0;
for (const t of keys) { const fs = frames.filter((f) => f >= t && f <= t + 700); for (let i = 1; i < fs.length; i++) { const g = fs[i] - fs[i - 1]; if (g > 25) late++; worst = Math.max(worst, g); } }
const sorted = lat.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
const q = (f) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * f))];
console.log(`${pkg} (${worker ? 'worker draws' : 'page draws'}): ${keys.length} presses; key to frame shown p50 ${q(0.5)} ms, p90 ${q(0.9)} ms, max ${sorted[sorted.length - 1]} ms; late frames while moving ${late} (${(late / keys.length).toFixed(1)} a press), longest frame ${worst} ms`);
console.log('  each:', lat.join(' '));
ws.close(); child.kill(); process.exit(0);
