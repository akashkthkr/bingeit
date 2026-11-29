// A script the page needs only later, read once the remote has been still a while (or after `maxMs` at the
// latest): reading it is a long task on the page's thread, where the remote's keys arrive. Samsung's
// webapis.js in the WebGL build, which only playing a film needs (scripts/boot-splash.mjs); `before` puts in
// the page what the script needs there first (AVPlay's element).

/** Still this long, the page reads it; and by this long after it is asked for, at the latest. */
export const SCRIPT_STILL_MS = 1500;
export const SCRIPT_MAX_MS = 6000;

export function loadWhenStill(doc: Pick<Document, 'createElement' | 'head' | 'addEventListener' | 'removeEventListener'>, src: string, before: () => void = () => {}, later: (f: () => void, ms: number) => unknown = setTimeout, clear: (handle: unknown) => void = (h) => clearTimeout(h as number)): void {
  let still: unknown;
  let done = false;
  const load = () => {
    if (done) return;
    done = true;
    clear(still);
    doc.removeEventListener('keydown', wait, true);
    before();
    const script = doc.createElement('script');
    script.src = src;
    doc.head.appendChild(script);
  };
  const wait = () => {
    clear(still);
    still = later(load, SCRIPT_STILL_MS);
  };
  doc.addEventListener('keydown', wait, true);
  wait();
  later(load, SCRIPT_MAX_MS);
}
