// Subtitle files (SRT and WebVTT) as timed cues, and the cue showing at a moment.

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})/;

const ms = (h: string | undefined, m: string, s: string, milli: string) => ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(milli);

/** Strips markup a player does not need: <i>, <font>, and ASS override tags like {\an8}. */
const clean = (line: string) => line.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '').trim();

export function parseSubtitles(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => TIME.test(line));
    if (at < 0) continue; // header, comment or a broken block
    const t = TIME.exec(lines[at] as string) as RegExpExecArray;
    const body = lines.slice(at + 1).map(clean).filter(Boolean).join('\n');
    if (body === '') continue;
    cues.push({ start: ms(t[1], t[2] as string, t[3] as string, t[4] as string), end: ms(t[5], t[6] as string, t[7] as string, t[8] as string), text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** The cue on screen at `time` (cues sorted by start). */
export function cueAt(cues: readonly Cue[], time: number): Cue | undefined {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((cues[mid] as Cue).start <= time) lo = mid + 1;
    else hi = mid - 1;
  }
  const cue = cues[hi];
  return cue !== undefined && time < cue.end ? cue : undefined;
}
