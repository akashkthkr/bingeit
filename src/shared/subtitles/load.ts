import type { Catalog, Playable } from '../catalog/catalog';
import { subtitleChoices, type SubtitleChoice } from './choose';
import { parseSubtitles, type Cue } from './cues';

/** The player's subtitle menu: labels to show, and the cues of any one of them. */
export interface SubtitleMenu {
  choices(): Promise<string[]>;
  load(index: number): Promise<Cue[]>;
}

export function subtitleMenu(
  catalog: Pick<Catalog, 'subtitles'>,
  target: Playable,
  release: string,
  fetchText: (url: string) => Promise<string>,
): SubtitleMenu {
  let list: SubtitleChoice[] = [];
  return {
    async choices() {
      list = subtitleChoices(await catalog.subtitles(target), release);
      return list.map((c) => c.label);
    },
    async load(index) {
      return parseSubtitles(await fetchText((list[index] as SubtitleChoice).subtitle.url));
    },
  };
}
