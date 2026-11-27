// Development builds: what the renderer's own work costs on the TV, per burst. The frame probe says a
// frame was slow; this says what ran in it: each texture uploaded to the GPU (with its size) and each
// text drawn on a canvas for a text node. Reported as "gpu:" lines in the engine's log, a second after
// the last such work, so a burst of keys reads as one line.

interface TextureLike {
  dimensions?: { w: number; h: number } | null;
  props?: { src?: unknown };
}

export interface StageLike {
  txManager: { uploadTexture(texture: TextureLike): boolean };
  textRenderers: Record<string, { renderText(props: { text: string }): unknown } | undefined>;
}

/** Work under this many milliseconds is counted but not named. */
const NAMED_MS = 4;
const QUIET_MS = 1000;

export function probeGpu(stage: StageLike | Partial<StageLike>, log: (line: string) => void, now: () => number, later: (f: () => void, ms: number) => unknown = setTimeout): void {
  let uploads: number[] = [];
  let texts: number[] = [];
  let named: string[] = [];
  let pending = false;
  const report = () => {
    pending = false;
    const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0));
    log(`gpu: ${uploads.length} uploads ${sum(uploads)} ms, ${texts.length} texts ${sum(texts)} ms${named.length ? `; ${named.join(', ')}` : ''}`);
    uploads = [];
    texts = [];
    named = [];
  };
  const note = (list: number[], ms: number, name: () => string) => {
    list.push(ms);
    if (ms >= NAMED_MS) named.push(`${name()} ${Math.round(ms)} ms`);
    if (!pending) {
      pending = true;
      later(report, QUIET_MS);
    }
  };

  const tx = stage.txManager;
  // The DOM renderer (under test) has no texture manager: nothing to watch.
  if (!tx) return;
  const upload = tx.uploadTexture.bind(tx);
  tx.uploadTexture = (texture) => {
    const start = now();
    const done = upload(texture);
    if (done) note(uploads, now() - start, () => `upload ${texture.dimensions ? `${texture.dimensions.w}x${texture.dimensions.h}` : '?'}`);
    return done;
  };
  const canvas = stage.textRenderers?.['canvas'];
  if (canvas) {
    const render = canvas.renderText.bind(canvas);
    canvas.renderText = (props) => {
      const start = now();
      const result = render(props);
      note(texts, now() - start, () => `text "${props.text.slice(0, 16)}"`);
      return result;
    };
  }
}
