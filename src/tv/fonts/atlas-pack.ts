// The text atlases as one file (scripts/build.mjs packs them): the page reads it in one request and hands
// the worker the file itself, which the worker cuts into a URL per atlas, without copying. Read one by one,
// the 24 atlas files took the page 0.2-0.9 s at launch on the TV, and the worker waited for them
// (measured 2026-11-28). The pack: a 4-byte length (big-endian), an index of the files as JSON ({ name:
// [offset, length] }, offsets from the end of the index), then the files.

export type PackIndex = Record<string, [number, number]>;

/** The pack's bytes: its index, then each file in the index's order. */
export function packFiles(files: Array<[string, Uint8Array]>): Uint8Array<ArrayBuffer> {
  const index: PackIndex = {};
  let at = 0;
  for (const [name, bytes] of files) {
    index[name] = [at, bytes.length];
    at += bytes.length;
  }
  const head = new TextEncoder().encode(JSON.stringify(index));
  const pack = new Uint8Array(new ArrayBuffer(4 + head.length + at));
  new DataView(pack.buffer).setUint32(0, head.length);
  pack.set(head, 4);
  let offset = 4 + head.length;
  for (const [, bytes] of files) {
    pack.set(bytes, offset);
    offset += bytes.length;
  }
  return pack;
}

/** A small part of the pack, read (FileReader: in a worker, and on Chromium 85, as everywhere). */
function read(blob: Blob, as: 'bytes'): Promise<ArrayBuffer>;
function read(blob: Blob, as: 'text'): Promise<string>;
function read(blob: Blob, as: 'bytes' | 'text'): Promise<ArrayBuffer | string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer | string);
    reader.onerror = () => reject(reader.error);
    if (as === 'text') reader.readAsText(blob);
    else reader.readAsArrayBuffer(blob);
  });
}

/** Each file in the pack, by name, as a URL the worker can load. */
export async function unpackAtlases(pack: Blob, blobUrl: (blob: Blob) => string): Promise<Record<string, string>> {
  const length = new DataView(await read(pack.slice(0, 4), 'bytes')).getUint32(0);
  const index = JSON.parse(await read(pack.slice(4, 4 + length), 'text')) as PackIndex;
  const base = 4 + length;
  return Object.fromEntries(
    Object.entries(index).map(([name, [at, size]]) => [name, blobUrl(pack.slice(base + at, base + at + size, name.endsWith('.png') ? 'image/png' : 'application/json'))]),
  );
}
