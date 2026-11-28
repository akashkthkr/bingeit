// Records a Chromium trace on the TV (all threads it gives us) around presses sent through the engine.
//   node trace.mjs <debug base> <tv engine> <keys> <gap ms> <out.json>
import { writeFileSync } from 'node:fs';
const [base, engine, keysArg, gapArg = '1300', out = 'trace.json'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok) => (ws.onopen = ok));
let seq = 0; const waiting = new Map(); const events = []; let done;
const finished = new Promise((r) => (done = r));
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Tracing.dataCollected') events.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') done(); };
const send = (method, params = {}) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const r = await send('Tracing.start', { categories: 'toplevel,viz,gpu,cc,benchmark,blink,v8,disabled-by-default-devtools.timeline,devtools.timeline,disabled-by-default-devtools.timeline.frame,media', options: '', transferMode: 'ReportEvents' });
if (r.error) { console.log('tracing refused', JSON.stringify(r.error)); process.exit(1); }
await sleep(500);
const CODES = { left: 37, right: 39, up: 38, down: 40 };
const pressedAt = [];
for (const k of keysArg.split(',')) { pressedAt.push(Date.now()); await fetch(engine + '/api/remote', { method: 'POST', body: String(CODES[k]) }); await sleep(Number(gapArg)); }
await send('Tracing.end');
await finished;
writeFileSync(out, JSON.stringify({ traceEvents: events }));
const threads = {}; for (const e of events) if (e.name === 'thread_name') threads[e.pid + ':' + e.tid] = e.args.name;
const procs = {}; for (const e of events) if (e.name === 'process_name') procs[e.pid] = e.args.name;
console.log('events', events.length, 'threads:', [...new Set(Object.entries(threads).map(([k, v]) => `${procs[k.split(':')[0]] || k.split(':')[0]}/${v}`))].join(', '));
ws.close();
