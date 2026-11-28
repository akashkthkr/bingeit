// CPU-profiles the TV app's worker around presses sent through the engine; prints where the time goes,
// and the samples in each window where the worker's own frames were late.
const [base, engine, keysArg, gapArg = '1300'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok) => (ws.onopen = ok));
let seq = 0; const waiting = new Map(); const sessions = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Target.attachedToTarget') sessions.push(m.params); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
const ev = async (expr, sid) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sid)).result?.result?.value;
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await sleep(400);
const w = sessions.find((s) => s.targetInfo.type === 'worker').sessionId;
await ev(`(() => { self.__pf = []; if (!self.__pfOn) { self.__pfOn = 1; const f = () => { self.__pf.push(performance.now()); self.requestAnimationFrame(f); }; self.requestAnimationFrame(f); } return 1; })()`, w);
const now0 = await ev('performance.now()', w);
await send('Profiler.enable', {}, w);
await send('Profiler.setSamplingInterval', { interval: 250 }, w);
await send('Profiler.start', {}, w);
const atStart = await ev('performance.now()', w);
const CODES = { left: 37, right: 39, up: 38, down: 40 };
for (const k of keysArg.split(',')) { await fetch(engine + '/api/remote', { method: 'POST', body: String(CODES[k]) }); await sleep(Number(gapArg)); }
const { result } = await send('Profiler.stop', {}, w);
const frames = await ev('self.__pf', w);
const p = result.profile;
const nodes = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\//, '').slice(0, 14)}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`;
// sample times (profile clock is in microseconds, same origin as performance.now()*1000 in this thread)
const offset = p.startTime / 1000 - atStart; let tUs = p.startTime; const samples = p.samples.map((s, i) => { tUs += p.timeDeltas[i] || 0; return [tUs / 1000 - offset, s, (p.timeDeltas[i + 1] || 0) / 1000]; });
const late = []; for (let i = 1; i < frames.length; i++) if (frames[i] - frames[i - 1] > 26 && frames[i - 1] > atStart) late.push([frames[i - 1], frames[i]]);
const self = new Map(); let busy = 0;
for (const [, s, ms] of samples) { const n = nodes.get(s); const fn = n.callFrame.functionName; if (fn === '(idle)' || fn === '(program)') continue; busy += ms; self.set(name(n), (self.get(name(n)) || 0) + ms); }
console.log(`profile ${((p.endTime - p.startTime) / 1e6).toFixed(1)} s, worker busy ${busy.toFixed(0)} ms; late frames: ${late.length}`);
const incl = new Map();
for (const [, s0, ms] of samples) { const n0 = nodes.get(s0); const fn0 = n0.callFrame.functionName; if (fn0 === '(idle)' || fn0 === '(program)') continue; const seen = new Set(); for (let c = s0; c !== undefined; c = parent.get(c)) { const k = name(nodes.get(c)); if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + ms); } } }
console.log('top inclusive:\n' + [...incl].sort((a, b) => b[1] - a[1]).slice(0, 45).map(([n, v]) => `  ${v.toFixed(1).padStart(7)} ms ${n}`).join('\n'));
if (process.env.ONLY_SUMMARY) { ws.close(); process.exit(0); }
console.log('top self:\n' + [...self].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([n, v]) => `  ${v.toFixed(1).padStart(7)} ms ${n}`).join('\n'));
for (const [a, b] of late) {
  const inside = samples.filter(([ts]) => ts > a && ts < b);
  const byTop = new Map(); let sum = 0;
  for (const [, s, ms] of inside) {
    const n = nodes.get(s); const fn = n.callFrame.functionName; if (fn === '(idle)' || fn === '(program)') continue; sum += ms;
    // the outermost app frame under (root): what task this is
    let c = s, chain = []; while (c !== undefined) { chain.push(nodes.get(c)); c = parent.get(c); }
    const top = chain.reverse().slice(1, 4).map((x) => (x.callFrame.functionName || '(anon)')).join(' > ');
    const key = `${top} … ${name(n)}`; byTop.set(key, (byTop.get(key) || 0) + ms);
  }
  console.log(`\nlate frame ${(b - a).toFixed(0)} ms at +${(a - now0).toFixed(0)}: busy ${sum.toFixed(1)} ms`);
  for (const [k, v] of [...byTop].sort((x, y) => y[1] - x[1]).slice(0, 5)) console.log(`   ${v.toFixed(1)} ms  ${k}`);
}
ws.close();
