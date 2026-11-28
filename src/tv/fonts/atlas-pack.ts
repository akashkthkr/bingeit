// The text atlases in two files (scripts/build.mjs packs them): Home's faces, read by the worker as it starts,
// and the others, read once Home is up. The worker reads each in one request and takes its files as views of
// it, without copying. The pack: a 4-byte length (big-endian), an index of the files as JSON ({ name:
// [offset, length] }, offsets from the end of the index), then the files, each from an 8-byte boundary (an
// atlas's numbers are read in place as float64: atlas-binary.ts).

export type PackIndex = Record<string, [number, number]>;

const pad8 = (n: number) => (n + 7) & ~7;

/** The pack's bytes: its index, then each file in the index's order. */
export function packFiles(files: Array<[string, Uint8Array]>): Uint8Array<ArrayBuffer> {
  const index: PackIndex = {};
  let at = 0;
  for (const [name, bytes] of files) {
    index[name] = [at, bytes.length];
    at = pad8(at + bytes.length);
  }
  // The index padded with spaces, so the files start on an 8-byte boundary.
  const json = JSON.stringify(index);
  const head = new TextEncoder().encode(json + ' '.repeat(pad8(4 + json.length) - 4 - json.length));
  const pack = new Uint8Array(new ArrayBuffer(4 + head.length + at));
  new DataView(pack.buffer).setUint32(0, head.length);
  pack.set(head, 4);
  for (const [name, bytes] of files) pack.set(bytes, 4 + head.length + (index[name] as [number, number])[0]);
  return pack;
}

/** Each file in the pack, by name: a view of the pack's bytes. */
export function unpack(pack: ArrayBuffer): Record<string, Uint8Array> {
  const length = new DataView(pack).getUint32(0);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 4, length))) as PackIndex;
  const base = 4 + length;
  return Object.fromEntries(Object.entries(index).map(([name, [at, size]]) => [name, new Uint8Array(pack, base + at, size)]));
}
