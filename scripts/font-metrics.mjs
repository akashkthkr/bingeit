// Prints the vertical metrics of the app's fonts, for FONT_METRICS in src/ui/design/tokens.ts. The WebGL
// screens give them to Lightning's text engine, which otherwise guesses them from glyph bounds on
// Chromium 85 and places text differently from the browser.
//   node scripts/font-metrics.mjs src/ui/fonts/*.woff2
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

/** The tables of a WOFF2 file, by tag (the untransformed ones are read as they are). */
function woff2Tables(buf) {
  let at = 48;
  const numTables = buf.readUInt16BE(12);
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buf[at++];
      value = value * 128 + (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error('bad UIntBase128');
  };
  const entries = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[at++];
    const tag = (flags & 0x3f) === 0x3f ? buf.toString('latin1', at, (at += 4)) : KNOWN_TAGS[flags & 0x3f];
    const transform = flags >> 6;
    const origLength = base128();
    const transformed = (tag === 'glyf' || tag === 'loca') ? transform === 0 : transform !== 0;
    entries.push({ tag, length: transformed ? base128() : origLength });
  }
  const data = brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)));
  const tables = {};
  let offset = 0;
  for (const e of entries) {
    tables[e.tag] = data.subarray(offset, offset + e.length);
    offset += e.length;
  }
  return tables;
}

for (const file of process.argv.slice(2)) {
  const t = woff2Tables(readFileSync(file));
  const unitsPerEm = t.head.readUInt16BE(18);
  const hhea = { ascender: t.hhea.readInt16BE(4), descender: t.hhea.readInt16BE(6), lineGap: t.hhea.readInt16BE(8) };
  const os2 = t['OS/2'];
  const typo = { ascender: os2.readInt16BE(68), descender: os2.readInt16BE(70), lineGap: os2.readInt16BE(72) };
  const useTypo = (os2.readUInt16BE(62) & 0x80) !== 0;
  const capHeight = os2.length >= 90 ? os2.readInt16BE(88) : undefined;
  const xHeight = os2.length >= 88 ? os2.readInt16BE(86) : undefined;
  console.log(JSON.stringify({ file, unitsPerEm, ...(useTypo ? typo : hhea), capHeight, xHeight, hhea, typo, useTypo }));
}
