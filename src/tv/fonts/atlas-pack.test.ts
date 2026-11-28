import { describe, expect, it } from 'vitest';
import { packFiles, unpackAtlases } from './atlas-pack';

describe('the atlas pack', () => {
  it('holds each file whole, and is cut back into one URL per file', async () => {
    const png = Uint8Array.from([137, 80, 78, 71]);
    const json = new TextEncoder().encode('{"chars":[]}');
    const pack = packFiles([['manrope-400.png', png], ['manrope-400.json', json]]);
    const cut: Blob[] = [];
    const urls = await unpackAtlases(new Blob([pack]), (blob) => `blob:${cut.push(blob)}`);
    expect(urls).toEqual({ 'manrope-400.png': 'blob:1', 'manrope-400.json': 'blob:2' });
    const bytes = (blob: Blob) => new Promise<number[]>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve([...new Uint8Array(reader.result as ArrayBuffer)]);
      reader.readAsArrayBuffer(blob);
    });
    expect(await bytes(cut[0] as Blob)).toEqual([...png]);
    expect(String.fromCharCode(...(await bytes(cut[1] as Blob)))).toBe('{"chars":[]}');
    expect([cut[0]?.type, cut[1]?.type]).toEqual(['image/png', 'application/json']);
  });

  it('fails as the file it reads fails', async () => {
    const broken = { slice: () => broken, size: 0, type: '' } as unknown as Blob;
    const reader = globalThis.FileReader;
    globalThis.FileReader = class {
      onerror: (() => void) | null = null;
      error = new Error('unreadable');
      readAsArrayBuffer() {
        this.onerror?.();
      }
    } as never;
    await expect(unpackAtlases(broken, () => '')).rejects.toThrow('unreadable');
    globalThis.FileReader = reader;
  });
});
