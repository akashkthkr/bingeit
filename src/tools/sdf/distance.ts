// Signed distance fields for text atlases (scripts/sdf): exact Euclidean distances (Felzenszwalb and
// Huttenlocher's linear-time transform) from a glyph drawn large, then averaged down to the atlas size.

const INF = 1e20;

/** Squared distance to the nearest `true` cell along one line (in place; `f` holds 0 or INF). */
function transform1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] as number) + q * q - ((f[v[k] as number] as number) + (v[k] as number) * (v[k] as number));
    s /= 2 * q - 2 * (v[k] as number);
    while (s <= (z[k] as number)) {
      k--;
      s = ((f[q] as number) + q * q - ((f[v[k] as number] as number) + (v[k] as number) * (v[k] as number))) / (2 * q - 2 * (v[k] as number));
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] as number) < q) k++;
    const at = v[k] as number;
    d[q] = (q - at) * (q - at) + (f[at] as number);
  }
}

/** For every cell, the squared distance to the nearest cell where `on` is true. */
export function squaredDistances(on: (i: number) => boolean, w: number, h: number): Float64Array {
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = on(i) ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x] as number;
    transform1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y] as number;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x] as number;
    transform1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x] as number;
  }
  return grid;
}

/**
 * The signed distance of each cell to the glyph's edge, in cells: positive inside. `alpha` is one byte
 * per cell (coverage); the edge lies half a cell beyond the last covered cell.
 */
export function signedDistances(alpha: ArrayLike<number>, w: number, h: number): Float32Array {
  const inside = (i: number) => (alpha[i] as number) >= 128;
  const toInside = squaredDistances(inside, w, h);
  const toOutside = squaredDistances((i) => !inside(i), w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = inside(i) ? Math.sqrt(toOutside[i] as number) - 0.5 : 0.5 - Math.sqrt(toInside[i] as number);
  return out;
}

/**
 * Down to the atlas: each atlas cell is the mean of a `scale` x `scale` block, in atlas cells, encoded
 * as a byte: 128 at the edge, `range` cells from fully outside (0) to fully inside (255).
 */
export function encodeField(distances: Float32Array, w: number, h: number, scale: number, range: number): Uint8ClampedArray {
  const ow = Math.floor(w / scale);
  const oh = Math.floor(h / scale);
  const out = new Uint8ClampedArray(ow * oh);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      let sum = 0;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) sum += distances[(y * scale + dy) * w + x * scale + dx] as number;
      const d = sum / (scale * scale) / scale;
      out[y * ow + x] = Math.round((0.5 + d / range) * 255);
    }
  }
  return out;
}
