// Quality badges for the top section: one version lookup per title for the session. Focus has settled on
// the title by then: its page's details are fetched too, so opened it has them (shared/catalog/remember.ts).
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { badgeTarget, badgesFrom } from '../../ui/browse/describe';

export function badgeLookup(catalog: Pick<Catalog, 'streams'> & Partial<Pick<Catalog, 'detail'>>): (card: TitleCard) => Promise<string[]> {
  const badges = new Map<string, Promise<string[]>>();
  return (card) => {
    let found = badges.get(card.id);
    if (!found) {
      catalog.detail?.(card).catch(() => {}); // the page asks again when it opens
      found = catalog.streams(badgeTarget(card)).then(badgesFrom);
      badges.set(card.id, found);
    }
    return found;
  };
}
