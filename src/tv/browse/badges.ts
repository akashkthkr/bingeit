// Quality badges for the top section: one version lookup per title for the session.
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { badgeTarget, badgesFrom } from '../../ui/browse/describe';

export function badgeLookup(catalog: Pick<Catalog, 'streams'>): (card: TitleCard) => Promise<string[]> {
  const badges = new Map<string, Promise<string[]>>();
  return (card) => {
    let found = badges.get(card.id);
    if (!found) {
      found = catalog.streams(badgeTarget(card)).then(badgesFrom);
      badges.set(card.id, found);
    }
    return found;
  };
}
