// The catalogue's backdrops come in sizes. The full one is a 1920x1080 file of about 1 MB; the small one
// (480x270, about 25 KB) arrives at once and stands in for it while it loads (docs/loading.md).

const SIZED = /^(https:\/\/images\.metahub\.space\/background\/)(?:medium|large)\//;

/** The small version of a backdrop, where its host has one. */
export function smallBackdrop(url: string | undefined): string | undefined {
  return url !== undefined && SIZED.test(url) ? url.replace(SIZED, '$1small/') : undefined;
}
