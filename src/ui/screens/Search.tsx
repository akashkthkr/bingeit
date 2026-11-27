import { For, Match, Show, Switch, createSignal, onCleanup, onMount } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { Tile } from '../browse/Tile';
import { LAYOUT, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';

/** Six columns of letters and digits, as on Netflix's TV keyboard; then Space, Delete and Clear, each two wide. */
const COLUMNS = 6;
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz1234567890'];
const ACTIONS = ['Space', 'Delete', 'Clear'] as const;
const KEYS: string[] = [...LETTERS, ...ACTIONS];
const KEY_LABEL: Record<string, string> = { Delete: '⌫ Delete' };
const RESULT_COLUMNS = 5;
const DEBOUNCE_MS = 350;

export interface SearchProps {
  catalog: Pick<Catalog, 'search' | 'list'>;
  /** Searches made before, newest first (kept on the TV). */
  recent(): string[];
  /** A search led somewhere: remember it. */
  onSearched(query: string): void;
  onOpen(card: TitleCard): void;
  /** Up from the top, or Back: to the tabs. */
  onUp(): void;
}

type Zone = 'keys' | 'recent' | 'results';

/** The Search tab: a keyboard with recent searches on the left, results (or what is popular) on the right. */
export function Search(props: SearchProps) {
  const [query, setQuery] = createSignal('');
  const [results, setResults] = createSignal<TitleCard[]>([]);
  const [popular, setPopular] = createSignal<TitleCard[]>([]);
  const [state, setState] = createSignal<'idle' | 'searching' | 'done' | 'failed'>('idle');
  const [zone, setZone] = createSignal<Zone>('keys');
  const [key, setKey] = createSignal(0);
  const [recentAt, setRecentAt] = createSignal(0);
  const [result, setResult] = createSignal(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = 0;

  const typed = () => query().trim();
  /** What the right side shows: results once something is typed, else what is popular. */
  const shown = () => (typed() ? results() : popular());

  function run(text: string): void {
    const mine = ++latest;
    setState('searching');
    props.catalog.search(text).then(
      (found) => {
        if (mine !== latest) return;
        setResults(found);
        setState('done');
      },
      () => {
        if (mine === latest) setState('failed');
      },
    );
  }

  function type(next: string): void {
    setQuery(next);
    setResult(0);
    clearTimeout(timer);
    if (!next.trim()) {
      latest++;
      setResults([]);
      setState('idle');
      return;
    }
    setState('searching');
    timer = setTimeout(() => run(next.trim()), DEBOUNCE_MS);
  }

  function press(k: string): void {
    if (k === 'Clear') type('');
    else if (k === 'Delete') type(query().slice(0, -1));
    else type(query() + (k === 'Space' ? ' ' : k));
  }

  function keysMove(action: string): void {
    const i = key();
    const onActions = i >= LETTERS.length;
    const row = onActions ? LETTERS.length / COLUMNS : Math.floor(i / COLUMNS);
    const col = onActions ? (i - LETTERS.length) * 2 : i % COLUMNS;
    if (action === 'up') {
      if (row === 0) return props.onUp();
      return void setKey(onActions ? LETTERS.length - COLUMNS + col : i - COLUMNS);
    }
    if (action === 'down') {
      if (!onActions) return void setKey(row === LETTERS.length / COLUMNS - 1 ? LETTERS.length + Math.floor(col / 2) : i + COLUMNS);
      if (!typed() && props.recent().length > 0) {
        setZone('recent');
        setRecentAt(0);
      }
      return;
    }
    if (action === 'left') return void ((onActions ? i > LETTERS.length : col > 0) && setKey(i - 1));
    if (action === 'right') {
      const last = onActions ? i === KEYS.length - 1 : col === COLUMNS - 1;
      if (!last) return void setKey(i + 1);
      // Off the keyboard's right edge into the results, at the start of the line in view.
      if (shown().length > 0) {
        setZone('results');
        setResult(Math.min(result(), shown().length - 1) - (Math.min(result(), shown().length - 1) % RESULT_COLUMNS));
      }
    }
  }

  function recentMove(action: string): void {
    const list = props.recent();
    if (action === 'up') setZone('keys');
    else if (action === 'left') setRecentAt(Math.max(0, recentAt() - 1));
    else if (action === 'right') setRecentAt(Math.min(list.length - 1, recentAt() + 1));
    else if (action === 'select') {
      type(list[recentAt()] as string);
      setZone('keys');
    }
  }

  function resultsMove(action: string): void {
    const i = result();
    const count = shown().length;
    if (action === 'left') return i % RESULT_COLUMNS === 0 ? void setZone('keys') : void setResult(i - 1);
    if (action === 'right') return void setResult(Math.min(count - 1, i % RESULT_COLUMNS === RESULT_COLUMNS - 1 ? i : i + 1));
    if (action === 'up') return i >= RESULT_COLUMNS ? void setResult(i - RESULT_COLUMNS) : props.onUp();
    if (action === 'down') return void setResult(i + RESULT_COLUMNS < count ? i + RESULT_COLUMNS : i);
    if (action === 'select') {
      if (typed()) props.onSearched(typed());
      props.onOpen(shown()[i] as TitleCard);
    }
  }

  useKeys((action) => {
    if (action === 'back') return props.onUp();
    if (zone() === 'keys') {
      if (action === 'select') return press(KEYS[key()] as string);
      return keysMove(action);
    }
    if (zone() === 'recent') return recentMove(action);
    return resultsMove(action);
  });

  onMount(() => {
    // Before anything is typed: popular films and series, mixed.
    Promise.all([props.catalog.list('movie', 'top').catch(() => []), props.catalog.list('series', 'top').catch(() => [])]).then(([films, shows]) =>
      setPopular([...films.slice(0, 5), ...shows.slice(0, 5), ...films.slice(5, 10)]),
    );
  });
  onCleanup(() => clearTimeout(timer));

  const line = () => Math.floor(result() / RESULT_COLUMNS);
  return (
    <div class="search">
      <div class="search-left">
        <div class="field" data-testid="field">
          <span data-testid="query">{query()}</span>
          <Show when={zone() === 'keys'}>
            <i class="cursor" />
          </Show>
          <Show when={!query()}>
            <span class="ph">Films, series, anime, people</span>
          </Show>
        </div>
        <div class="keys">
          <For each={KEYS}>
            {(k, i) => (
              <span class="key" classList={{ w2: k.length > 1, focused: zone() === 'keys' && key() === i() }}>
                {KEY_LABEL[k] ?? k}
              </span>
            )}
          </For>
        </div>
        <Show when={!typed() && props.recent().length > 0}>
          <div class="recent">
            <h3>Recent searches</h3>
            <div class="chips">
              <For each={props.recent()}>{(r, i) => <span class="chip" classList={{ focused: zone() === 'recent' && recentAt() === i() }}>{r}</span>}</For>
            </div>
          </div>
        </Show>
      </div>
      <div class="search-right">
        <Switch>
          <Match when={typed() && state() === 'failed'}>
            <p class="empty" role="alert">Search is not available right now. Check the TV's connection and try again.</p>
          </Match>
          <Match when={typed() && state() === 'done' && results().length === 0}>
            <h2>Results for “{typed()}”</h2>
            <p class="empty" role="status">Nothing found for “{typed()}”. Try fewer letters, or a person's name.</p>
          </Match>
          <Match when={true}>
            <h2 role="status">
              <Show when={typed()} fallback={popular().length > 0 ? 'Popular right now' : ''}>
                <Show when={state() !== 'searching'} fallback="Searching…">
                  Results for “{typed()}” <small>· {results().length} {results().length === 1 ? 'title' : 'titles'}</small>
                </Show>
              </Show>
            </h2>
            <div class="grid g5" style={{ transform: `translateY(${u(-Math.max(0, line() - 1) * LAYOUT.searchRowStep)})` }}>
              <For each={shown()}>
                {(card, i) => {
                  const on = () => zone() === 'results' && result() === i();
                  return (
                    <div class="cell" classList={{ focused: on() }} data-testid="result">
                      <Tile card={card} focused={on()} kindChip />
                      <div class="name">{card.name}</div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Match>
        </Switch>
      </div>
    </div>
  );
}
