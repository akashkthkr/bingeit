import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { grayPng } from './gray-png';

/** A PNG as an encoder writes one: each row with its own filter. */
function rgbaPng(width: number, rows: number[][][], filters: number[], colourType = 6): Buffer {
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(rows.length, 4);
  header.set([8, colourType, 0, 0, 0], 8);
  // Filter each row as the encoder would, from the row above.
  let above = Buffer.alloc(width * 4);
  const raw = rows.map((pixels, y) => {
    const row = Buffer.from(pixels.flat());
    const f = filters[y] as number;
    const out = Buffer.alloc(row.length);
    for (let i = 0; i < row.length; i++) {
      const a = i >= 4 ? (row[i - 4] as number) : 0, b = above[i] as number, c = i >= 4 ? (above[i - 4] as number) : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f] as number;
      out[i] = ((row[i] as number) - pred) & 0xff;
    }
    above = row;
    return Buffer.concat([Buffer.from([f]), out]);
  });
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(raw))), chunk('IEND', Buffer.alloc(0))]);
}

const grey = (v: number) => [v, v, v, 255];

describe('grayPng', () => {
  it('writes the same grey image in one channel, whatever filter each row had', () => {
    const rows = [0, 1, 2, 3, 4, 0].map((_, y) => [grey(10 * y), grey(200), grey(7 + y), grey(255 - y)]);
    const out = grayPng(rgbaPng(4, rows, [0, 1, 2, 3, 4, 2]));
    expect(out.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect([out.readUInt32BE(16), out.readUInt32BE(20), out[24], out[25]]).toEqual([4, 6, 8, 0]); // 4x6, 8-bit greyscale
    const idat = out.subarray(33 + 8, out.length - 12 - 4);
    const raw = inflateSync(idat);
    expect([...raw]).toEqual(rows.flatMap((row) => [0, ...row.map((p) => p[0] as number)]));
    expect(out.subarray(out.length - 12, out.length - 4).toString('latin1', 4)).toBe('IEND');
  });

  it('undoes Paeth\'s every choice: left, above, above-left', () => {
    // Second row, second pixel: left 10, above 30, above-left 20 predicts from above-left.
    const rows = [[grey(20), grey(30)], [grey(10), grey(99)]];
    const raw = inflateSync(grayPng(rgbaPng(2, rows, [0, 4])).subarray(41, -16));
    expect([...raw]).toEqual([0, 20, 30, 0, 10, 99]);
  });

  it('refuses what it cannot turn into the same image', () => {
    expect(() => grayPng(Buffer.from('nope'))).toThrow('not a PNG');
    expect(() => grayPng(rgbaPng(1, [[grey(1)]], [0], 2))).toThrow('only 8-bit RGBA');
    expect(() => grayPng(rgbaPng(1, [[[1, 2, 3, 255]]], [0]))).toThrow('pixel 0,0 is not grey');
    expect(() => grayPng(rgbaPng(1, [[[1, 1, 1, 9]]], [0]))).toThrow('not grey and opaque');
    expect(() => grayPng(rgbaPng(1, [[grey(1)]], [7]))).toThrow('unknown PNG filter 7');
  });
});
