// The worker's fonts, registered with the weights each file covers. Lightning registers faces without
// them, and in Chromium a variable font then draws a heavier weight by thickening the regular one, not
// from its own weight axis (a Top 10 rank came out visibly thinner). Lightning's own faces for these
// families are not added (see workerPlatform).
import type { CanvasFace } from '../ui/design/tokens';
import type { FontSet } from './platform';

export type MakeFace = (family: string, source: string, descriptors: FontFaceDescriptors) => { load(): Promise<FontFace> };

/** `sized` are cuts of those families at one optical size each, for what the worker draws on a canvas;
 * the families themselves are registered too unless `families` is false. */
export async function registerFonts(set: FontSet | undefined, urls: Record<string, string>, weights: Record<string, string>, make: MakeFace = (f, s, d) => new FontFace(f, s, d), sized: CanvasFace[] = [], families = true): Promise<void> {
  const faces: Array<[string, string, FontFaceDescriptors]> = [
    ...(families ? Object.entries(urls) : []).map(([family, url]): [string, string, FontFaceDescriptors] => [family, url, { weight: weights[family] ?? 'normal' }]),
    ...sized.filter((face) => urls[face.family]).map((face): [string, string, FontFaceDescriptors] => [face.name, urls[face.family] as string, { weight: weights[face.family] ?? 'normal', variationSettings: `"opsz" ${face.opsz}` }]),
  ];
  await Promise.all(
    faces.map(async ([family, url, descriptors]) => {
      try {
        set?.add(await make(family, `url(${url})`, descriptors).load());
      } catch {
        // A font that does not load: its text falls back to another font rather than the app not starting.
      }
    }),
  );
}
