import { For, Show } from 'solid-js';
import { Clock } from './Clock';
import { Logo } from './Logo';

export type TabId = 'search' | 'home' | 'movies' | 'tv' | 'anime' | 'mylist';

export const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'search', label: 'Search' },
  { id: 'home', label: 'Home' },
  { id: 'movies', label: 'Movies' },
  { id: 'tv', label: 'TV' },
  { id: 'anime', label: 'Anime' },
  { id: 'mylist', label: 'My List' },
];

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.8 4.8-1.4 1.4-4.8-4.8A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" />
    </svg>
  );
}

/** The top bar: logo, tabs (the active one underlined, the focused one a white pill), clock. */
export function Nav(props: { active: TabId; focused?: TabId | undefined; now?: (() => Date) | undefined }) {
  return (
    <nav class="nav">
      <span class="brand-logo">
        <Logo size="navsize" />
      </span>
      <div class="tabs" role="tablist">
        <For each={TABS}>
          {(tab) => (
            <span
              role="tab"
              aria-label={tab.label}
              aria-selected={props.active === tab.id}
              class="tab"
              classList={{ active: props.active === tab.id, focused: props.focused === tab.id }}
            >
              <Show when={tab.id === 'search'} fallback={tab.label}>
                <SearchIcon />
              </Show>
            </span>
          )}
        </For>
      </div>
      <Clock now={props.now} />
    </nav>
  );
}
