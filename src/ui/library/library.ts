// What this TV keeps besides the watch history: My List, liked titles and
// recent searches, in the TV browser's storage. No account: nothing leaves the TV.
import type { TitleCard } from '../../shared/catalog/catalog';
import type { Storage } from '../history/history';

const KEY = 'bingeit.library';
const RECENT = 5;

interface Saved {
  list: TitleCard[];
  likes: TitleCard[];
  searches: string[];
}

export function createLibrary(storage: Storage) {
  let saved: Saved = { list: [], likes: [], searches: [] };
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (raw && typeof raw === 'object') {
      saved = {
        list: Array.isArray(raw.list) ? raw.list : [],
        likes: Array.isArray(raw.likes) ? raw.likes : [],
        searches: Array.isArray(raw.searches) ? raw.searches : [],
      };
    }
  } catch {
    // broken or blocked storage: start empty
  }
  const listeners = new Set<() => void>();
  function store(next: Saved): void {
    saved = next;
    try {
      storage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // storage full or blocked: kept for this session only
    }
    for (const listener of listeners) listener();
  }
  /** Adds the title at the front, or removes it; true when it is now there. */
  const toggle = (list: TitleCard[], card: TitleCard): [TitleCard[], boolean] =>
    list.some((c) => c.id === card.id) ? [list.filter((c) => c.id !== card.id), false] : [[card, ...list], true];

  return {
    myList: (): TitleCard[] => saved.list,
    inList: (id: string): boolean => saved.list.some((c) => c.id === id),
    toggleList(card: TitleCard): boolean {
      const [list, added] = toggle(saved.list, card);
      store({ ...saved, list });
      return added;
    },
    likes: (): TitleCard[] => saved.likes,
    liked: (id: string): boolean => saved.likes.some((c) => c.id === id),
    toggleLike(card: TitleCard): boolean {
      const [likes, added] = toggle(saved.likes, card);
      store({ ...saved, likes });
      return added;
    },
    recentSearches: (): string[] => saved.searches,
    addSearch(query: string): void {
      const q = query.trim();
      if (!q) return;
      store({ ...saved, searches: [q, ...saved.searches.filter((s) => s !== q)].slice(0, RECENT) });
    },
    /** Called after every change, e.g. to redraw Home's personal rows. */
    onChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Library = ReturnType<typeof createLibrary>;
