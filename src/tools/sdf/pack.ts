// Packs glyph cells into one atlas: tallest first, in shelves across a fixed width.

export interface Size {
  w: number;
  h: number;
}

export function pack(sizes: Size[], width: number, gap = 1): { at: Array<{ x: number; y: number }>; height: number } {
  const at: Array<{ x: number; y: number }> = sizes.map(() => ({ x: 0, y: 0 }));
  const order = sizes.map((_, i) => i).sort((a, b) => (sizes[b] as Size).h - (sizes[a] as Size).h || a - b);
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const i of order) {
    const { w, h } = sizes[i] as Size;
    if (w > width) throw new Error(`a cell ${w} wide does not fit an atlas ${width} wide`);
    if (x + w > width) {
      x = 0;
      y += shelf + gap;
      shelf = 0;
    }
    at[i] = { x, y };
    x += w + gap;
    shelf = Math.max(shelf, h);
  }
  return { at, height: y + shelf };
}
