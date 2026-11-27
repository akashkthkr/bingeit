// What the screens say about a title, without drawing it: shared by the DOM and the WebGL screens.
import type { Kind, Playable, TitleCard } from '../../shared/catalog/catalog';
import type { StreamOption } from '../../shared/catalog/streams';

export const KIND_NAME: Record<Kind, string> = { movie: 'Film', series: 'Series', anime: 'Anime' };

/** "148 min" as "2 h 28 min". */
export function runtimeText(runtime: string | undefined): string {
  const minutes = Number.parseInt(runtime ?? '', 10);
  if (!(minutes > 0)) return '';
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

/** Quality badges from the best version this TV would play: 4K or HD, HDR, 5.1. */
export function badgesFrom(streams: StreamOption[]): string[] {
  const best = streams[0];
  if (!best) return [];
  const out = [best.height >= 2160 ? '4K' : best.height >= 720 ? 'HD' : 'SD'];
  if (best.hdr) out.push('HDR');
  if (best.audio === 'eac3' || best.audio === 'ac3' || best.audio === 'dts' || best.audio === 'truehd') out.push('5.1');
  return out;
}

/** Where to look up a title's versions for its badges: the film, or a series' first episode. */
export function badgeTarget(card: TitleCard): Playable {
  if (card.kind === 'movie') return { kind: 'movie', id: card.id };
  return { kind: 'series', id: card.kind === 'anime' ? `${card.id}:1` : `${card.id}:1:1` };
}
