// Fonts for the worker. The app's font files are package files, which the page can read (XHR works for
// them on Tizen) but a worker may not: the page reads each and hands the worker a blob URL instead.

export interface Xhr {
  open(method: string, url: string): void;
  responseType: XMLHttpRequestResponseType;
  response: unknown;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  send(): void;
}

export function fontUrls(files: Record<string, string>, xhr: () => Xhr, blobUrl: (blob: Blob) => string): Promise<Record<string, string>> {
  const read = (url: string) =>
    new Promise<string>((resolve) => {
      const request = xhr();
      request.open('GET', url);
      request.responseType = 'blob';
      request.onload = () => resolve(blobUrl(request.response as Blob));
      // Unreadable here: the worker may still manage with the URL itself.
      request.onerror = () => resolve(url);
      request.send();
    });
  return Promise.all(Object.entries(files).map(async ([family, url]) => [family, await read(url)] as const)).then(Object.fromEntries);
}

/** A package file as itself (a Blob, handed to the worker without copying); undefined if unreadable. */
export function readBlob(url: string, xhr: () => Xhr): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    const request = xhr();
    request.open('GET', url);
    request.responseType = 'blob';
    request.onload = () => resolve(request.response as Blob);
    request.onerror = () => resolve(undefined);
    request.send();
  });
}
