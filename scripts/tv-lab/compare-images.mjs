// Cold-launches one BingeIt app on the TV with its inspector and records, from the page's start (TV clock):
// when its launch screen goes, and when each image it asks for during startup arrives (page and workers).
//   node compare-images.mjs <package> <local inspector port> [seconds]
import { execFileSync, spawn } from 'node:child_process';
import { TV } from './tv.mjs';
const [pkg, localPort = '9301', secondsArg = '10'] = process.argv.slice(2);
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
let seq = 0; const waiting = new Map();
const requests = new Map();
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Target.attachedToTarget') {
    const sid = m.params.sessionId;
    void send('Network.enable', {}, sid);
    void send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sid);
  }
  if (m.method === 'Network.requestWillBeSent') requests.set(m.params.requestId, { url: m.params.request.url, type: m.params.type, sent: Date.now() });
  if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') { const r = requests.get(m.params.requestId); if (r) { r.done = Date.now(); r.failed = m.method === 'Network.loadingFailed'; } }
};
await send('Network.enable');
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
// The TV's clock against this one: page start in this clock.
const a = Date.now(); const tv = JSON.parse(await ev('JSON.stringify([Date.now(), performance.timeOrigin])')); const b = Date.now();
const start = tv[1] + ((a + b) / 2 - tv[0]);
const at = (t) => Math.round(t - start);
let shown, gone, prev = false;
const until = start + Number(secondsArg) * 1000;
while (Date.now() < until) {
  const s = await ev(`!!document.querySelector('[data-testid=splash]') || !!document.getElementById('boot-splash')`);
  const now = Date.now();
  if (s && shown === undefined) shown = now;
  if (!s && prev && gone === undefined) gone = now;
  prev = s;
  await sleep(40);
}
const images = [...requests.values()].filter((r) => /\.(jpe?g|png|webp)|\/img\?|image|poster|background|logo/i.test(r.url) && !/fonts?\/|atlas|\.woff/i.test(r.url));
const done = images.filter((r) => r.done && !r.failed).map((r) => at(r.done)).sort((x, y) => x - y);
const g = gone ? at(gone) : undefined;
const q = (f) => done[Math.min(done.length - 1, Math.floor(done.length * f))];
console.log(`${pkg}: launch screen up by ${shown ? at(shown) : '?'} ms, gone at ${g ?? '?'} ms; images asked during startup: ${images.length} (${images.filter((r) => r.failed).length} failed); arrived: first ${done[0]} ms, half ${q(0.5)} ms, 90% ${q(0.9)} ms, last ${done[done.length - 1]} ms; ${g ? done.filter((t) => t <= g).length + ' before the launch screen went, ' + done.filter((t) => t > g && t <= g + 1000).length + ' in the second after' : ''}`);
if (process.env.DETAIL) for (const r of images) console.log(`  asked ${at(r.sent)} done ${r.done ? at(r.done) : '-'} (${r.done ? r.done - r.sent : '-'} ms) ${r.url.replace(/^https?:\/\/[^/]+/, '').slice(0, 80)}`);
console.log('  first images:', images.slice(0, 4).map((r) => r.url.replace(/^.*\/\/[^/]+/, '').slice(0, 70)).join(' | '));
ws.close();
child.kill();
process.exit(0);
