// The worker's first lines, run before its script: the page makes the worker from these (a page from file://
// may not start a worker from a file itself), and the worker reads its own files. On the TV the page read the
// worker's script and the atlases itself, and it took them 0.2-0.4 s: its thread was busy with its own start
// (measured 2026-11-28); a worker reads the 443 KB script in ~10 ms, the 6 MB of atlases in ~45 ms.
// Home's atlases are asked for first, so they come in while the worker's script is read and run.

export interface PreludeScope {
  XMLHttpRequest: new () => {
    open(method: string, url: string): void;
    responseType: XMLHttpRequestResponseType;
    response: unknown;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    send(): void;
  };
  importScripts(url: string): void;
  /** Home's atlases (the pack's bytes), as read here; undefined should they not read. */
  bootAtlases?: Promise<ArrayBuffer | undefined>;
}

/** Absolute URLs: a worker made from a blob resolves nothing against the page. */
export interface PreludeFiles {
  worker: string;
  atlases: string;
}

export function workerPrelude(scope: PreludeScope, files: PreludeFiles): void {
  scope.bootAtlases = new Promise((resolve) => {
    const request = new scope.XMLHttpRequest();
    request.open('GET', files.atlases);
    request.responseType = 'arraybuffer';
    request.onload = () => resolve((request.response as ArrayBuffer | null) ?? undefined);
    request.onerror = () => resolve(undefined);
    request.send();
  });
  scope.importScripts(files.worker);
}

/** The prelude as the worker's own script: the function above, run on the worker's scope with the files. */
export function preludeScript(files: PreludeFiles): string {
  return `(${workerPrelude.toString()})(self, ${JSON.stringify(files)});`;
}
