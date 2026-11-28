// The workers' first lines. The page makes the drawing worker from a few lines that read and run its script (a
// page from file:// may not start a worker from a file itself): the worker reads its own files. On the TV the
// page read the worker's script and the atlases itself, and it took them 0.2-0.4 s: its thread was busy with
// its own start (measured 2026-11-28); a worker reads the 443 KB script in ~10 ms.
// Home's atlases (5 MB) are read by a worker of their own, which hands them over whole, without copying: read by
// the drawing worker, every piece of them came through its thread as it ran its script and made the renderer,
// and it had them ~0.45 s after it was free (as a blob, the engine's storing them slowed its script ~0.3 s).

export interface PreludeScope {
  importScripts(url: string): void;
}

/** Runs the drawing worker's script, by its absolute URL (a worker made from a blob resolves nothing against the page). */
export function workerPrelude(scope: PreludeScope, worker: string): void {
  scope.importScripts(worker);
}

export interface ReaderScope {
  XMLHttpRequest: new () => {
    open(method: string, url: string): void;
    responseType: XMLHttpRequestResponseType;
    response: unknown;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    send(): void;
  };
  onmessage: ((event: { ports: readonly MessagePort[] }) => void) | null;
  close(): void;
}

/** The atlases' reader: reads the file at once, and posts its bytes (or null) on the port the page sends it. */
export function atlasReader(scope: ReaderScope, url: string): void {
  let bytes: ArrayBuffer | null | undefined;
  let port: MessagePort | undefined;
  const post = () => {
    if (bytes === undefined || !port) return;
    port.postMessage(bytes, bytes ? [bytes] : []);
    scope.close();
  };
  scope.onmessage = (event) => {
    port = event.ports[0];
    post();
  };
  const request = new scope.XMLHttpRequest();
  request.open('GET', url);
  request.responseType = 'arraybuffer';
  request.onload = () => {
    bytes = (request.response as ArrayBuffer | null) ?? null;
    post();
  };
  request.onerror = () => {
    bytes = null;
    post();
  };
  request.send();
}

/** A function above as a worker's own script, run on the worker's scope with `arg`. */
export function workerScript<A>(run: (scope: never, arg: A) => void, arg: A): string {
  return `(${run.toString()})(self, ${JSON.stringify(arg)});`;
}
