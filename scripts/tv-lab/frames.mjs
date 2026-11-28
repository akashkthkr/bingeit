// Logs every worker frame (rAF times) around remote presses sent through the engine, with no video involved.
//   node frames.mjs <debug base> <tv engine> <keys comma-separated> <gap ms>
const [base, engine, keysArg = 'right,left,right,left,right,left', gapArg = '1200'] = process.argv.slice(2);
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
await ev(`(() => { self.__f = []; if (!self.__fOn) { self.__fOn = 1; const f = () => { self.__f.push(Date.now()); self.requestAnimationFrame(f); }; self.requestAnimationFrame(f); } return 1; })()`, w);
await ev(`(() => { window.__k = []; if (!window.__kOn) { window.__kOn = 1; addEventListener('keydown', (e) => __k.push([Date.now(), e.keyCode]), true); } return 1; })()`);
const CODES = { left: 37, right: 39, up: 38, down: 40 };
for (const k of keysArg.split(',')) { await fetch(engine + '/api/remote', { method: 'POST', body: String(CODES[k]) }); await sleep(Number(gapArg)); }
const frames = await ev('self.__f', w); const keys = await ev('__k');
for (const [at, code] of keys) {
  const after = frames.filter((f) => f >= at - 34 && f <= at + 700);
  const gaps = after.slice(1).map((f, i) => [f - at, f - after[i]]);
  const late = gaps.filter(([, g]) => g > 25);
  console.log(`key ${code} at +0: ${after.length} frames in 0.7 s; first frame after key +${(after.find((f) => f >= at) ?? NaN) - at} ms; gaps over 25 ms: ${late.map(([t, g]) => `${g} ms ending at +${t}`).join(', ') || 'none'}`);
}
ws.close();
