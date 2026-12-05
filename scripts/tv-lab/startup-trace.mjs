// Cold-launches the WebGL app with its inspector and records a Chromium trace from as early as it can attach,
// for `seconds`; writes it to <out.json>. Summarise with startup-trace-summary.py.
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { TV } from './tv.mjs';
const [out = 'startup-trace.json', secondsArg = '6'] = process.argv.slice(2);
const SDB = process.env.SDB || process.env.HOME + '/tizen-studio/tools/sdb';  const localPort = '9305';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sdb = (...a) => { try { return execFileSync(SDB, a, { encoding: 'utf8', timeout: 20000 }); } catch (e) { return String(e.stdout || ''); } };
const connect = () => { for (let i = 0; i < 6; i++) { sdb('connect', TV); if (sdb('devices').includes(TV)) return; } };
connect(); sdb('shell', '0 kill BingeItWGL'); await sleep(2500);
const child = spawn(SDB, ['shell', '0 debug BingeItWGL.BingeIt']); let o = ''; child.stdout.on('data', (d) => (o += d));
let port; for (let i = 0; i < 300 && !port; i++) { await sleep(20); port = o.match(/port: (\d+)/)?.[1]; }
connect(); sdb('forward', `tcp:${localPort}`, `tcp:${port}`);
let ws;
for (let i = 0; i < 300 && !ws; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${localPort}/json`)).json()).find((x) => x.type === 'page'); if (t) { ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${localPort}`)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); } } catch { ws = undefined; await sleep(20); } }
let seq = 0; const waiting = new Map(); const events = []; let done; const finished = new Promise((r) => (done = r));
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Tracing.dataCollected') events.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') done(); };
const send = (method, params = {}) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Tracing.start', { categories: 'toplevel,v8,blink,devtools.timeline,disabled-by-default-devtools.timeline,loading,gpu,cc,viz,disabled-by-default-v8.compile', options: '', transferMode: 'ReportEvents' });
const origin = (await send('Runtime.evaluate', { expression: 'performance.timeOrigin', returnByValue: true })).result?.result?.value;
await sleep(Number(secondsArg) * 1000);
await send('Tracing.end'); await finished;
writeFileSync(out, JSON.stringify({ origin, traceEvents: events }));
console.log('events', events.length);
ws.close(); child.kill(); process.exit(0);
