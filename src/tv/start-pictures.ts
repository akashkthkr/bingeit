// What Home draws on canvases (the Top 10 ranks, the logo, the Search tab's icon), drawn as soon as their
// faces are in, while the atlases load and Home is made, and sent to the GPU then: drawn in Home's first
// frame, they took the worker ~0.3 s on a slowed laptop, and the TV's GPU stalled ~100 ms on its first
// canvas picture right after Home appeared (traced 2026-11-28). Each is a texture under the key Home's
// own nodes use, so they find it made; it is held for the start (`release` lets it go).
import { rankImage, rankKey } from './home/rank';
import { drawnSource } from './picture';
import { LOGO_KEY, SEARCH_MARK_KEY, logoImage, searchMark } from './shell/drawn';

export interface HeldTexture {
  setRenderableOwner(owner: unknown, renderable: boolean): void;
}

/** The ranks a Top 10 row shows. */
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const OWNER = 'start';

/** Makes and holds the drawings' textures (`make`: the renderer's image texture); returns their release. */
export function startPictures(make: (props: { src: () => ImageData; key: string }) => HeldTexture): () => void {
  const made = [
    ...RANKS.map((rank) => make({ src: drawnSource(rankImage(rank).src), key: rankKey(rank) })),
    make({ src: drawnSource(logoImage().src), key: LOGO_KEY }),
    make({ src: drawnSource(searchMark), key: SEARCH_MARK_KEY }),
  ];
  for (const texture of made) texture.setRenderableOwner(OWNER, true);
  return () => {
    for (const texture of made) texture.setRenderableOwner(OWNER, false);
  };
}
