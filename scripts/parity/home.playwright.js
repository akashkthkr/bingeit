// Pixel parity of the WebGL app with the DOM app, on a laptop (docs/tv-rendering.md, "Pixel parity").
// A Playwright function: it opens the DOM build (served at 5181, without its TV-only <object>) and the
// WebGL build (scripts/local.mjs, 5180) in the same state, with trailers left out, and returns how many
// pixels differ by more than 40 of 255 in a channel, per region, with the shift that would fit best and
// where each one's bright pixels (text) lie. STEPS are keys pressed in both first.
async (page) => {
  const dir = './';
  const STEPS = [];
  const REGIONS = { kind: [110, 110, 220, 146], logo: [110, 146, 520, 262], meta: [110, 262, 960, 306], desc: [110, 312, 980, 396], rowTitle: [110, 432, 700, 482], ring: [216, 500, 1044, 974], rank1: [100, 640, 232, 960], tile2: [1040, 500, 1470, 974], row2Title: [110, 980, 700, 1034], nextRow: [0, 1040, 1920, 1080] };
  const ctx = page.context();
  await ctx.unrouteAll({ behavior: 'ignoreErrors' });
  await ctx.route(/trailer\.html/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html style="background:transparent"><body></body></html>' }).catch(() => {}));
  const shoot = async (url, name) => { await page.setViewportSize({ width: 1920, height: 1080 }); await page.goto(url); await page.waitForTimeout(8000); for (const key of STEPS) { await page.keyboard.press(key); await page.waitForTimeout(700); } if (STEPS.length) await page.waitForTimeout(2500); return (await page.screenshot({ path: dir + name })).toString('base64'); };
  const b = await shoot('http://127.0.0.1:5181/', 'parity-dom.png');
  const a = await shoot('http://127.0.0.1:5180/', 'parity-gl.png');
  await page.setContent('<body style="margin:0;background:#000"><canvas id="c" width="1920" height="1080"></canvas></body>');
  const report = await page.evaluate(async ([a, b, regions]) => {
    const load = (s) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const g = document.getElementById('c').getContext('2d');
    g.drawImage(ia, 0, 0); const gl = g.getImageData(0, 0, 1920, 1080).data;
    g.drawImage(ib, 0, 0); const dom = g.getImageData(0, 0, 1920, 1080).data;
    const far = (p, q, k, m) => Math.max(Math.abs(p[k] - q[m]), Math.abs(p[k + 1] - q[m + 1]), Math.abs(p[k + 2] - q[m + 2]));
    const out = g.createImageData(1920, 1080); let total = 0;
    for (let k = 0; k < 1920 * 1080 * 4; k += 4) { const hit = far(gl, dom, k, k) > 40; if (hit) total++; out.data[k] = hit ? 255 : gl[k] / 3; out.data[k + 1] = hit ? 0 : gl[k + 1] / 3; out.data[k + 2] = hit ? 80 : gl[k + 2] / 3; out.data[k + 3] = 255; }
    g.putImageData(out, 0, 0);
    const lines = [`differing pixels: ${total} (${((100 * total) / (1920 * 1080)).toFixed(2)}%)`];
    for (const [name, [x1, y1, x2, y2]] of Object.entries(regions)) {
      const count = (dx, dy) => { let n = 0; for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) { const xs = x + dx, ys = y + dy; if (xs < 0 || ys < 0 || xs >= 1920 || ys >= 1080) continue; if (far(gl, dom, (ys * 1920 + xs) * 4, (y * 1920 + x) * 4) > 40) n++; } return n; };
      const asIs = count(0, 0); let best = [asIs, 0, 0];
      if (asIs > 0) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const n = count(dx, dy); if (n < best[0]) best = [n, dx, dy]; }
      const box = (p) => { let a = 1e9, b2 = 1e9, c2 = -1, d = -1; for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) { const k = (y * 1920 + x) * 4; if (p[k] + p[k + 1] + p[k + 2] > 420) { if (x < a) a = x; if (x > c2) c2 = x; if (y < b2) b2 = y; if (y > d) d = y; } } return c2 < 0 ? 'none' : `x${a}-${c2} y${b2}-${d}`; };
      lines.push(`${name}: ${asIs}${asIs ? ` (best shift ${-best[1]},${-best[2]} -> ${best[0]}; dom ${box(dom)} | gl ${box(gl)})` : ''}`);
    }
    return lines;
  }, [a, b, REGIONS]);
  await page.screenshot({ path: dir + 'parity-diff.png' });
  await ctx.unrouteAll({ behavior: 'ignoreErrors' });
  return report;
}
