// The atlases as one-channel (greyscale) PNGs. A distance field is one value per pixel, which the
// generator's canvas writes as RGBA (v, v, v, 255); the text shader reads the median of r, g and b, which
// for a grey pixel is that value. A greyscale PNG decodes to the very same pixels with a quarter of the
// data to inflate and unfilter: the TV decoded the seven atlases Home needs one after another in ~1 s.
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Uint8Array): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
};

/** Undoes a PNG row filter in place (`bpp` bytes a pixel). */
function unfilter(type: number, row: Uint8Array, above: Uint8Array, bpp: number): void {
  for (let i = 0; i < row.length; i++) {
    const a = i >= bpp ? (row[i - bpp] as number) : 0;
    const b = above[i] as number;
    const c = i >= bpp ? (above[i - bpp] as number) : 0;
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    const add = [0, a, b, (a + b) >> 1, paeth][type];
    if (add === undefined) throw new Error(`unknown PNG filter ${type}`);
    row[i] = ((row[i] as number) + add) & 0xff;
  }
}

/** An 8-bit RGBA PNG whose pixels are all grey and opaque, as the same image in one channel. */
export function grayPng(png: Uint8Array): Buffer {
  const bytes = Buffer.from(png);
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let width = 0, height = 0;
  const data: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) throw new Error('only 8-bit RGBA PNGs, not interlaced');
    } else if (type === 'IDAT') data.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * 4;
  const gray = Buffer.alloc(height * (width + 1)); // each row: filter 0 (none), then its values
  let above = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    unfilter(raw[y * (stride + 1)] as number, row, above, 4);
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = row.subarray(x * 4, x * 4 + 4);
      if (r !== g || g !== b || a !== 255) throw new Error(`pixel ${x},${y} is not grey and opaque`);
      gray[y * (width + 1) + 1 + x] = r as number;
    }
    above = row;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits, greyscale, deflate, adaptive filtering, not interlaced
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(gray, { level: 9 })), chunk('IEND', new Uint8Array(0))]);
}
