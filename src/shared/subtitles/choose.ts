import type { Subtitle } from '../catalog/catalog';

const CAMERA = /^(cam|ts|telesync|hdcam|telecine|tc)$/i;
const tokens = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 2));

/**
 * The English subtitle most likely in sync: timed against the release that
 * shares the most words with the torrent (format, group, resolution), and
 * not against a camera recording unless nothing else exists.
 */
export function chooseSubtitle(subtitles: readonly Subtitle[], torrentRelease: string): Subtitle | undefined {
  const wanted = tokens(torrentRelease);
  const score = (s: Subtitle) => {
    const camera = CAMERA.test(s.format ?? '') ? -100 : 0;
    let shared = 0;
    for (const t of tokens(s.release ?? '')) if (wanted.has(t)) shared++;
    return camera + shared;
  };
  return subtitles
    .filter((s) => s.lang === 'eng')
    .map((s, i) => ({ s, i, score: score(s) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)[0]?.s;
}
