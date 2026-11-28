// Generates the WebGL screens' text atlases with the browser's own font engine, so each glyph has the
// shape, weight, optical size and kerning the browser gives it. Run: node scripts/sdf-fonts.mjs
import { bmfont, type Glyph, type Kerning } from '../../src/tools/sdf/bmfont';
import { CHARSET } from '../../src/tools/sdf/charset';
import { encodeField, signedDistances } from '../../src/tools/sdf/distance';
import { pack } from '../../src/tools/sdf/pack';
import { FONT_METRICS, SDF_FACES, type SdfFace } from '../../src/ui/design/tokens';

/** The atlas's design size, the supersampling, the distance range (atlas pixels) and the room around each glyph. */
const DESIGN = 48;
const K = 4;
const RANGE = 8;
const PAD = RANGE / 2 + 2;
const ATLAS_WIDTH = 1024;
/** Kerning smaller than this (design pixels) is left out. */
const KERN_MIN = 0.25;

const STACK: Record<string, string> = {
  Manrope: '"Manrope", system-ui, sans-serif',
  'Bricolage Grotesque': '"Bricolage Grotesque", "Manrope", system-ui, sans-serif',
};

const log = (line: string) => ((document.getElementById('log') as HTMLElement).textContent += `\n${line}`);

async function save(file: string, body: Blob | string): Promise<void> {
  const res = await fetch(`/__sdf/${file}`, { method: 'PUT', body });
  if (!res.ok) throw new Error(`saving ${file}: ${res.status}`);
}

async function atlas(face: SdfFace): Promise<void> {
  const drawSize = face.opsz ?? DESIGN;
  const s = DESIGN / drawSize;
  // With the page's own fallbacks (styles.css: --body, --display): a character the family lacks (a star,
  // a small arrow) is then drawn from the font the page would fall back to.
  const font = `${face.weight} ${drawSize}px ${STACK[face.family] ?? `"${face.family}"`}`;
  await document.fonts.load(font, CHARSET.join(''));
  const measure = (document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D);
  measure.font = font;
  const cells: Array<{ char: string; x0: number; y0: number; w: number; h: number; advance: number; field: Uint8ClampedArray }> = [];
  for (const char of CHARSET) {
    const m = measure.measureText(char);
    const advance = m.width * s;
    const empty = m.actualBoundingBoxLeft + m.actualBoundingBoxRight <= 0 || m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= 0;
    if (empty) {
      cells.push({ char, x0: 0, y0: 0, w: 0, h: 0, advance, field: new Uint8ClampedArray(0) });
      continue;
    }
    const x0 = Math.floor(-m.actualBoundingBoxLeft * s) - PAD;
    const x1 = Math.ceil(m.actualBoundingBoxRight * s) + PAD;
    const y0 = Math.floor(-m.actualBoundingBoxAscent * s) - PAD;
    const y1 = Math.ceil(m.actualBoundingBoxDescent * s) + PAD;
    const w = x1 - x0;
    const h = y1 - y0;
    const big = document.createElement('canvas');
    big.width = w * K;
    big.height = h * K;
    const ctx = big.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    ctx.font = font;
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    // The font size stays the face's own (its optical size); the transform draws it large.
    ctx.setTransform(K * s, 0, 0, K * s, -x0 * K, -y0 * K);
    ctx.fillText(char, 0, 0);
    const rgba = ctx.getImageData(0, 0, w * K, h * K).data;
    const alpha = new Uint8ClampedArray(w * K * h * K);
    for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3] as number;
    cells.push({ char, x0, y0, w, h, advance, field: encodeField(signedDistances(alpha, w * K, h * K), w * K, h * K, K, RANGE) });
  }
  const { at, height } = pack(cells.map((c) => ({ w: c.w, h: c.h })), ATLAS_WIDTH);
  const page = document.createElement('canvas');
  page.width = ATLAS_WIDTH;
  page.height = height;
  const pctx = page.getContext('2d') as CanvasRenderingContext2D;
  pctx.fillStyle = '#000';
  pctx.fillRect(0, 0, ATLAS_WIDTH, height);
  const glyphs: Glyph[] = cells.map((c, i) => {
    const { x, y } = at[i] as { x: number; y: number };
    if (c.w > 0) {
      const image = pctx.createImageData(c.w, c.h);
      for (let p = 0; p < c.w * c.h; p++) {
        const v = c.field[p] as number;
        image.data.set([v, v, v, 255], p * 4);
      }
      pctx.putImageData(image, x, y);
    }
    return { char: c.char, x, y, width: c.w, height: c.h, left: c.x0, top: c.y0, advance: c.advance };
  });
  const width = new Map(CHARSET.map((c) => [c, measure.measureText(c).width]));
  const kernings: Kerning[] = [];
  for (const first of CHARSET) {
    for (const second of CHARSET) {
      const amount = (measure.measureText(first + second).width - (width.get(first) as number) - (width.get(second) as number)) * s;
      if (Math.abs(amount) >= KERN_MIN) kernings.push({ first, second, amount: Math.round(amount * 100) / 100 });
    }
  }
  const metrics = FONT_METRICS[face.family] as (typeof FONT_METRICS)[string];
  const base = Math.round((metrics.ascender / metrics.unitsPerEm) * DESIGN);
  const lineHeight = Math.round(((metrics.ascender - metrics.descender + metrics.lineGap) / metrics.unitsPerEm) * DESIGN);
  const json = bmfont(face.file, DESIGN, base, lineHeight, { w: ATLAS_WIDTH, h: height }, RANGE, glyphs, kernings);
  const png = await new Promise<Blob>((resolve) => page.toBlob((b) => resolve(b as Blob), 'image/png'));
  await save(`${face.file}.png`, png);
  await save(`${face.file}.json`, JSON.stringify(json));
  log(`${face.name}: ${glyphs.length} glyphs, ${kernings.length} kerning pairs, ${ATLAS_WIDTH}x${height}`);
}

(async () => {
  for (const face of SDF_FACES) await atlas(face);
  log('done');
  await fetch('/__sdf/done', { method: 'POST' });
})().catch((error: Error) => log(`failed: ${error.message}`));
