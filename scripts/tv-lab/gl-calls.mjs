// Records, inside the TV app's worker, every frame and every heavy WebGL call (uploads, shader compiles,
// deletions), around presses sent through the engine; then prints each late frame with what ran before it.
//   node glcalls.mjs <debug base> <tv engine> <keys comma-separated> <gap ms>
const [base, engine, keysArg, gapArg = '1300'] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page');
const ws = new WebSocket(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://' + new URL(base).host));
await new Promise((ok) => (ws.onopen = ok));
let seq = 0; const waiting = new Map(); const sessions = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Target.attachedToTarget') sessions.push(m.params); };
const send = (method, params = {}, sessionId) => new Promise((ok) => { const i = ++seq; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
const ev = async (expr, sid) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sid); if (r.result?.exceptionDetails) console.log('ERR', JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await sleep(400);
const w = sessions.find((s) => s.targetInfo.type === 'worker').sessionId;
console.log(await ev(`(() => {
  self.__g = []; self.__f = [];
  if (self.__gOn) return 'reset';
  self.__gOn = 1;
  const P = (self.WebGL2RenderingContext && false) ? WebGL2RenderingContext.prototype : WebGLRenderingContext.prototype;
  const wrap = (name, info) => { const f = P[name]; P[name] = function (...a) { const s = performance.now(); const r = f.apply(this, a); self.__g.push([Date.now(), name, Math.round((performance.now() - s) * 10) / 10, info ? info(a) : '']); return r; }; };
  wrap('texImage2D', (a) => { const src = a[a.length - 1]; return src && src.width ? src.width + 'x' + src.height : (a[3] + 'x' + a[4]); });
  wrap('texSubImage2D', (a) => { const src = a[a.length - 1]; return src && src.width ? src.width + 'x' + src.height : ''; });
  wrap('compileShader'); wrap('linkProgram'); wrap('deleteProgram'); wrap('deleteTexture'); wrap('getError'); wrap('readPixels'); wrap('finish'); wrap('bufferData', (a) => (a[1] && a[1].byteLength) || a[1]);
  const fr = () => { self.__f.push(Date.now()); self.requestAnimationFrame(fr); }; self.requestAnimationFrame(fr);
  return 'patched ' + (self.WebGL2RenderingContext ? 'webgl2 available' : 'webgl1');
})()`, w));
await ev(`(() => { window.__k = []; if (!window.__kOn) { window.__kOn = 1; addEventListener('keydown', (e) => __k.push([Date.now(), e.keyCode]), true); } return 1; })()`);
const CODES = { left: 37, right: 39, up: 38, down: 40 };
for (const k of keysArg.split(',')) { await fetch(engine + '/api/remote', { method: 'POST', body: String(CODES[k]) }); await sleep(Number(gapArg)); }
const frames = await ev('self.__f', w); const calls = await ev('self.__g', w); const keys = await ev('__k');
const counts = {}; for (const c of calls) counts[c[1]] = (counts[c[1]] || 0) + 1;
console.log('calls:', JSON.stringify(counts));
for (const [at, code] of keys) {
  const fs = frames.filter((f) => f >= at - 20 && f <= at + 900);
  const late = []; for (let i = 1; i < fs.length; i++) if (fs[i] - fs[i - 1] > 25) late.push([fs[i - 1], fs[i]]);
  const heavy = calls.filter((c) => c[0] >= at && c[0] <= at + 900 && (c[1] !== 'getError' && c[1] !== 'bufferData' || c[2] > 2));
  console.log(`\nkey ${code}: late frames ${late.map(([a, b]) => `${b - a} ms ending +${b - at}`).join(', ') || 'none'}`);
  for (const c of heavy) console.log(`   +${c[0] - at} ${c[1]} ${c[3]} ${c[2]} ms`);
}
ws.close();
