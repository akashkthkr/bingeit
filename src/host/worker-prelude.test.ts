import { describe, expect, it, vi } from 'vitest';
import { preludeScript, workerPrelude, type PreludeScope } from './worker-prelude';

function scope(read: 'ok' | 'empty' | 'error') {
  const opened: string[] = [];
  const s: PreludeScope = {
    XMLHttpRequest: class {
      responseType: XMLHttpRequestResponseType = '';
      response: unknown = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open(_method: string, url: string) {
        opened.push(url);
      }
      send() {
        if (read === 'error') return this.onerror?.();
        this.response = read === 'ok' ? new ArrayBuffer(8) : null;
        this.onload?.();
      }
    },
    importScripts: vi.fn(),
  };
  return { s, opened };
}

describe('the worker\'s prelude', () => {
  it('asks for Home\'s atlases, then reads and runs the worker\'s script', async () => {
    const { s, opened } = scope('ok');
    workerPrelude(s, { worker: 'file:///assets/main.js', atlases: 'file:///assets/atlases-first.pack' });
    expect(opened).toEqual(['file:///assets/atlases-first.pack']);
    expect(s.importScripts).toHaveBeenCalledWith('file:///assets/main.js');
    expect((await s.bootAtlases)?.byteLength).toBe(8);
  });

  it('gives no atlases should they not read', async () => {
    for (const read of ['empty', 'error'] as const) {
      const { s } = scope(read);
      workerPrelude(s, { worker: 'w', atlases: 'a' });
      expect(await s.bootAtlases).toBeUndefined();
    }
  });

  it('is a script of its own, run on the worker\'s scope', () => {
    const script = preludeScript({ worker: 'file:///w.js', atlases: 'file:///a.pack' });
    const { s, opened } = scope('ok');
    new Function('self', script)(s);
    expect(opened).toEqual(['file:///a.pack']);
    expect(s.importScripts).toHaveBeenCalledWith('file:///w.js');
  });
});
