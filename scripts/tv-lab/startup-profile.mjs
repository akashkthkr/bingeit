// Cold-launches the WebGL app with its inspector, holds its worker at its first line (waitForDebuggerOnStart)
// to profile it from the start, profiles the page too, and prints where each thread's time goes, by phase.
//   node startup-profile.mjs [seconds]
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { TV } from './tv.mjs';
const [secondsArg = '7', outFile] = process.argv.slice(2);
const SDB = process.env.SDB || process.env.HOME + '/tizen-studio/tools/sdb';  const localPort = '9304';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sdb = (...a) => { try { return execFileSync(SDB, a, { encoding: 'utf8', timeout: 20000 }); } catch (e) { return String(e.stdout || ''); } };
const connect = () => { for (let i = 0; i < 6; i++) { sdb('connect', TV); if (sdb('devices').includes(TV)) return; } };
connect(); sdb('shell', '0 kill BingeItWGL'); await sleep(2500);
const child = spawn(SDB, ['shell', '0 debug BingeItWGL.BingeIt']); let out = ''; child.stdout.on('data', (d) => (out += d));
let port; for (let i = 0; i < 200 && !port; i++) { await sleep(30); port = out.match(/port: (\d+)/)?.[1]; }
connect(); sdb('forward', `tcp:${localPort}`, `tcp:${port}`);
let ws;
for (let i = 0; i < 200 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${localPort}/json`)).json()).find((x) => x.type === 'page'); if (t) { ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${localPort}`)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); } } catch { ws = undefined; await sleep(30); } }
let seq = 0; const waiting = new Map(); const targets = [{ sid: undefined, name: 'page' }];
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
ws.onmessage = async (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Target.attachedToTarget') { const sid = m.params.sessionId; const name = m.params.targetInfo.type + ' ' + m.params.targetInfo.url.slice(-20); targets.push({ sid, name });
    await send('Profiler.enable', {}, sid); await send('Profiler.setSamplingInterval', { interval: 500 }, sid); await send('Profiler.start', {}, sid);
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sid);
    await send('Runtime.runIfWaitingForDebugger', {}, sid); } };
await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start');
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
const origin = (await send('Runtime.evaluate', { expression: 'performance.timeOrigin', returnByValue: true })).result.result.value;
await sleep(Number(secondsArg) * 1000);
const log = await (await fetch(`http://${TV}:8643/api/log`)).json().catch(() => []);
console.log((log.filter?.((l) => l.message.startsWith('start')) ?? []).map((l) => l.message).join('\n'));
const dump = {};
for (const t of targets) {
  const r = await send('Profiler.stop', {}, t.sid); const p = r.result?.profile; if (!p) continue;
  const nodes = new Map(p.nodes.map((n) => [n.id, n])); const parent = new Map(); for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
  // Time origin of this profile on the page's clock: worker profiles share the process clock (µs since boot).
  const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\//, '').slice(0, 16)}:${n.callFrame.lineNumber + 1}`;
  let tUs = p.startTime; const self = new Map(); const incl = new Map(); const buckets = new Map(); let busy = 0;
  p.samples.forEach((s, i) => { tUs += p.timeDeltas[i] || 0; const n = nodes.get(s); const fn = n.callFrame.functionName; const ms = (p.timeDeltas[i + 1] || 0) / 1000; if (fn === '(idle)' || fn === '(program)') return; busy += ms;
    self.set(name(n), (self.get(name(n)) || 0) + ms); const b = Math.floor(tUs / 1e5); buckets.set(b, (buckets.get(b) || 0) + ms);
    const seen = new Set(); for (let c = s; c !== undefined; c = parent.get(c)) { const k = name(nodes.get(c)); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + ms); } } });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, v]) => `    ${v.toFixed(0).padStart(5)} ms ${n}`).join('\n');
  const b0 = Math.min(...buckets.keys());
  console.log(`\n== ${t.name}: busy ${busy.toFixed(0)} ms; per 100 ms from its profile's start: ${[...buckets].sort((a, b) => a[0] - b[0]).map(([b, v]) => `${((b - b0) / 10).toFixed(1)}s:${v.toFixed(0)}`).join(' ')}`);
  console.log('  self:\n' + top(self, 18)); console.log('  inclusive:\n' + top(incl, 35));
  dump[t.name] = p;
}
if (outFile) writeFileSync(outFile, JSON.stringify(dump));
ws.close(); child.kill(); process.exit(0);
