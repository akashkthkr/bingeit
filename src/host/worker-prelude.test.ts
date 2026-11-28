import { describe, expect, it, vi } from 'vitest';
import { atlasReader, workerPrelude, workerScript, type ReaderScope } from './worker-prelude';

function reader(read: 'ok' | 'empty' | 'error') {
  const opened: string[] = [];
  let finish = () => {};
  const scope: ReaderScope = {
    XMLHttpRequest: class {
      responseType: XMLHttpRequestResponseType = '';
      response: unknown = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open(_method: string, url: string) {
        opened.push(url);
      }
      send() {
        finish = () => {
          if (read === 'error') return this.onerror?.();
          this.response = read === 'ok' ? new ArrayBuffer(8) : null;
          this.onload?.();
        };
      }
    },
    onmessage: null,
    close: vi.fn(),
  };
  const port = { postMessage: vi.fn() } as unknown as MessagePort & { postMessage: ReturnType<typeof vi.fn> };
  return { scope, opened, port, finish: () => finish() };
}

describe('the workers\' first lines', () => {
  it('run the drawing worker\'s script', () => {
    const scope = { importScripts: vi.fn() };
    workerPrelude(scope, 'file:///assets/main.js');
    expect(scope.importScripts).toHaveBeenCalledWith('file:///assets/main.js');
  });

  it('read the atlases at once, and post them whole on the page\'s port, whichever comes first', () => {
    const early = reader('ok');
    atlasReader(early.scope, 'file:///a.pack');
    expect(early.opened).toEqual(['file:///a.pack']);
    early.finish(); // read before the port came
    early.scope.onmessage?.({ ports: [early.port] });
    const [bytes, transfer] = early.port.postMessage.mock.calls[0] as [ArrayBuffer, ArrayBuffer[]];
    expect([bytes.byteLength, transfer]).toEqual([8, [bytes]]);
    expect(early.scope.close).toHaveBeenCalled();
    const late = reader('ok');
    atlasReader(late.scope, 'file:///a.pack');
    late.scope.onmessage?.({ ports: [late.port] }); // the port first: nothing to post yet
    expect(late.port.postMessage).not.toHaveBeenCalled();
    late.finish();
    expect(late.port.postMessage).toHaveBeenCalledTimes(1);
  });

  it('post null should the atlases not read', () => {
    for (const read of ['empty', 'error'] as const) {
      const { scope, port, finish } = reader(read);
      atlasReader(scope, 'a');
      finish();
      scope.onmessage?.({ ports: [port] });
      expect(port.postMessage).toHaveBeenCalledWith(null, []);
    }
  });

  it('are scripts of their own, run on the worker\'s scope', () => {
    const scope = { importScripts: vi.fn() };
    new Function('self', workerScript(workerPrelude, 'file:///w.js'))(scope);
    expect(scope.importScripts).toHaveBeenCalledWith('file:///w.js');
  });
});
