import type { Catalog, Playable } from '../catalog/catalog';
import { chooseSubtitle } from './choose';
import { parseSubtitles, type Cue } from './cues';

/** English cues for what is playing, timed for its release if possible; undefined when there are none. */
export async function loadSubtitles(
  catalog: Pick<Catalog, 'subtitles'>,
  target: Playable,
  release: string,
  fetchText: (url: string) => Promise<string>,
): Promise<Cue[] | undefined> {
  const pick = chooseSubtitle(await catalog.subtitles(target), release);
  if (pick === undefined) return undefined;
  const cues = parseSubtitles(await fetchText(pick.url));
  return cues.length > 0 ? cues : undefined;
}
