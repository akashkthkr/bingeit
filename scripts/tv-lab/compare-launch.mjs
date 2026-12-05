// Cold-launches one BingeIt app on the TV with its inspector and times, on the TV's own clock from the
// page's start (performance.timeOrigin): its first paint, and when its launch screen is gone (Home shown).
//   node compare-launch.mjs <package> <engine port> <local inspector port>
import { execFileSync, spawn } from 'node:child_process';
import { TV } from './tv.mjs';
const [pkg, enginePort, localPort = '9301'] = process.argv.slice(2);
const SDB = process.env.SDB || process.env.HOME + '/tizen-studio/tools/sdb';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sdb = (...a) => { try { return execFileSync(SDB, a, { encoding: 'utf8', timeout: 20000 }); } catch (e) { return String(e.stdout || ''); } };
const connect = () => { for (let i = 0; i < 6; i++) { sdb('connect', TV); if (sdb('devices').includes(TV)) return; } };
connect();
sdb('shell', `0 kill ${pkg}`);
await sleep(2500);
const launchedAt = Date.now();
const child = spawn(SDB, ['shell', `0 debug ${pkg}.BingeIt`]);
let out = '';
child.stdout.on('data', (d) => (out += d));
let port;
for (let i = 0; i < 200 && !port; i++) { await sleep(50); port = out.match(/port: (\d+)/)?.[1]; }
const portAt = Date.now();
connect();
sdb('forward', `tcp:${localPort}`, `tcp:${port}`);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const t = (await (await fetch(`http://127.0.0.1:${localPort}/json`)).json()).find((x) => x.type === 'page');
    if (t) { ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${localPort}`)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); }
  } catch { ws = undefined; await sleep(50); }
}
let seq = 0; const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const ev = (expression) => new Promise((ok) => { const i = ++seq; waiting.set(i, (m) => ok(m.result?.result?.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })); });
const probe = `JSON.stringify({ now: Date.now(), origin: performance.timeOrigin, ready: document.readyState, splash: !!document.querySelector('[data-testid=splash]') || !!document.getElementById('boot-splash'), paint: performance.getEntriesByType('paint').map((p) => p.name + ' ' + Math.round(p.startTime)) })`;
const samples = [];
const firstAt = Date.now();
for (let i = 0; i < 400; i++) {
  const v = await ev(probe);
  if (v) samples.push(JSON.parse(v));
  const last = samples[samples.length - 1];
  if (last && !last.splash && last.ready !== 'loading' && samples.some((s) => s.splash)) break;
  if (last && !last.splash && samples.length > 5 && !samples.some((s) => s.splash)) break;
  await sleep(40);
}
const first = samples[0], last = samples[samples.length - 1];
const goneAt = samples.find((s, i) => i > 0 && !s.splash && samples[i - 1].splash);
const shownAt = samples.find((s) => s.splash);
const shownBefore = shownAt && samples[samples.indexOf(shownAt) - 1];
const fmt = (t) => `${Math.round(t - first.origin)} ms`;
console.log(`${pkg}: launch screen up by ${shownAt ? (shownBefore ? fmt(shownBefore.now) + '-' : '<=') + fmt(shownAt.now) : 'n/a'}; Home shown (launch screen gone) between ${goneAt ? fmt(samples[samples.indexOf(goneAt) - 1].now) + ' and ' + fmt(goneAt.now) : 'n/a'} (from page start; first sample ${fmt(first.now)})`);
ws.close();
child.kill();
