import type { Kind, TitleCard } from '../../shared/catalog/catalog';

export const KIND_LABEL: Record<Kind, string> = { movie: 'Movie', series: 'Series', anime: 'Anime' };

/** "2010 · ★ 8.1 · Movie", leaving out what is unknown. */
export function metaLine(card: TitleCard): string {
  return [card.year, card.rating ? `★ ${card.rating}` : undefined, KIND_LABEL[card.kind]].filter(Boolean).join(' · ');
}
