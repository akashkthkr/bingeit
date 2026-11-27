import type { Subtitle } from '../catalog/catalog';
import { languageName } from '../languages';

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

export interface SubtitleChoice {
  subtitle: Subtitle;
  /** "English · BluRay", "French" */
  label: string;
}

/**
 * What the subtitle menu offers: the best English match first, a few more
 * English ones (a different timing may fit better), then one per other
 * language. At most `limit`.
 */
export function subtitleChoices(subtitles: readonly Subtitle[], torrentRelease: string, limit = 12): SubtitleChoice[] {
  const best = chooseSubtitle(subtitles, torrentRelease);
  const english = subtitles.filter((s) => s.lang === 'eng' && s !== best).slice(0, 4);
  const others: Subtitle[] = [];
  for (const s of subtitles) if (s.lang !== 'eng' && !others.some((o) => o.lang === s.lang)) others.push(s);
  const seen = new Map<string, number>();
  return [...(best ? [best] : []), ...english, ...others].slice(0, limit).map((subtitle) => {
    const label = [languageName(subtitle.lang), subtitle.lang === 'eng' ? subtitle.format : undefined].filter(Boolean).join(' · ');
    // Two lines reading the same could not be told apart: number the later ones.
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    return { subtitle, label: n > 1 ? `${label} ${n}` : label };
  });
}
