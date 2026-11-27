// The worker's fonts, registered with the weights each file covers. Lightning registers faces without
// them, and in Chromium a variable font then draws a heavier weight by thickening the regular one, not
// from its own weight axis (a Top 10 rank came out visibly thinner). Lightning's own faces for these
// families are not added (see workerPlatform).
import type { FontSet } from './platform';

export type MakeFace = (family: string, source: string, descriptors: FontFaceDescriptors) => { load(): Promise<FontFace> };

export async function registerFonts(set: FontSet | undefined, urls: Record<string, string>, weights: Record<string, string>, make: MakeFace = (f, s, d) => new FontFace(f, s, d)): Promise<void> {
  await Promise.all(
    Object.entries(urls).map(async ([family, url]) => {
      try {
        set?.add(await make(family, `url(${url})`, { weight: weights[family] ?? 'normal' }).load());
      } catch {
        // A font that does not load: its text falls back to another font rather than the app not starting.
      }
    }),
  );
}
