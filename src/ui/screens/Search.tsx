import { For, Match, Show, Switch, createSignal, onCleanup, onMount } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { useKeys } from '../remote/use-keys';
import { KIND_LABEL } from './labels';

const SPACE = 'space';
const DELETE = 'delete';
const CLEAR = 'clear';
/** Six columns, as on Netflix's TV keyboard: any letter is a few presses away. */
const COLUMNS = 6;
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz1234567890'];
const KEY_ROWS: string[][] = [];
for (let i = 0; i < LETTERS.length; i += COLUMNS) KEY_ROWS.push(LETTERS.slice(i, i + COLUMNS));
KEY_ROWS.push([SPACE, DELETE, CLEAR]);
const KEY_LABEL: Record<string, string> = { [SPACE]: 'Space', [DELETE]: '⌫', [CLEAR]: 'Clear' };
const RESULT_COLUMNS = 5;
/** A results row's height in px (styles.css), to keep the focused row in view. */
const RESULT_ROW_STEP = 372;
const DEBOUNCE_MS = 350;

export interface SearchProps {
  catalog: Pick<Catalog, 'search' | 'rows'>;
  onOpen(card: TitleCard): void;
  onBack(): void;
  /** Up from the keyboard's top row: to the tabs. */
  onUp?(): void;
}

type Pane = 'keys' | 'results';

/** A six-column keyboard on the left, results (or what is popular) as posters on the right. */
export function Search(props: SearchProps) {
  const [query, setQuery] = createSignal('');
  const [results, setResults] = createSignal<TitleCard[]>([]);
  const [popular, setPopular] = createSignal<TitleCard[]>([]);
  const [state, setState] = createSignal<'idle' | 'searching' | 'done' | 'failed'>('idle');
  const [pane, setPane] = createSignal<Pane>('keys');
  const [key, setKey] = createSignal({ row: 0, col: 0 });
  const [result, setResult] = createSignal(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = 0;

  /** What the right side shows: results once typed, else what is popular. */
  const shown = () => (query().trim() === '' ? popular() : results());

  function run(text: string): void {
    const mine = ++latest;
    setState('searching');
    props.catalog.search(text).then(
      (found) => {
        if (mine !== latest) return;
        setResults(found);
        setResult(0);
        setState('done');
      },
      () => {
        if (mine === latest) setState('failed');
      },
    );
  }

  function type(k: string): void {
    const next = k === CLEAR ? '' : k === DELETE ? query().slice(0, -1) : query() + (k === SPACE ? ' ' : k);
    setQuery(next);
    clearTimeout(timer);
    if (next.trim() === '') {
      latest++;
      setResults([]);
      setResult(0);
      setState('idle');
      return;
    }
    timer = setTimeout(() => run(next), DEBOUNCE_MS);
  }

  function moveKeys(action: string): void {
    const { row, col } = key();
    const width = (KEY_ROWS[row] as string[]).length;
    if (action === 'left') return void setKey({ row, col: Math.max(0, col - 1) });
    if (action === 'right') {
      // Off the keyboard's right edge into the results.
      if (col === width - 1 && shown().length > 0) return void setPane('results');
      return void setKey({ row, col: Math.min(width - 1, col + 1) });
    }
    if (action === 'up' && row === 0) return void props.onUp?.();
    const next = Math.min(KEY_ROWS.length - 1, Math.max(0, row + (action === 'up' ? -1 : 1)));
    // The action row has three wide keys: map columns across proportionally.
    const nextWidth = (KEY_ROWS[next] as string[]).length;
    setKey({ row: next, col: Math.min(nextWidth - 1, Math.floor((col * nextWidth) / width)) });
  }

  function moveResults(action: string): void {
    const i = result();
    const count = shown().length;
    if (action === 'left') {
      if (i % RESULT_COLUMNS === 0) return void setPane('keys'); // back to the keyboard
      return void setResult(i - 1);
    }
    if (action === 'right') return void setResult(Math.min(count - 1, i + (i % RESULT_COLUMNS < RESULT_COLUMNS - 1 ? 1 : 0)));
    if (action === 'up') return void setResult(i >= RESULT_COLUMNS ? i - RESULT_COLUMNS : i);
    return void setResult(i + RESULT_COLUMNS < count ? i + RESULT_COLUMNS : i);
  }

  useKeys((action) => {
    if (action === 'back') return props.onBack();
    if (action === 'select') {
      if (pane() === 'keys') return type((KEY_ROWS[key().row] as string[])[key().col] as string);
      return props.onOpen(shown()[result()] as TitleCard);
    }
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      return pane() === 'keys' ? moveKeys(action) : moveResults(action);
    }
    return undefined;
  });

  onMount(() => {
    // Before anything is typed: what is popular, from the first catalogue rows.
    props.catalog.rows().then(
      (rows) => setPopular(rows.slice(0, 2).flatMap((r) => r.items.slice(0, 10))),
      () => setPopular([]),
    );
  });
  onCleanup(() => clearTimeout(timer));

  const header = () => {
    const q = query().trim();
    if (q === '') return popular().length > 0 ? 'Popular right now' : '';
    if (state() === 'searching') return 'Searching…';
    return `Results for “${q}” · ${results().length} ${results().length === 1 ? 'title' : 'titles'}`;
  };
  const resultRow = () => Math.floor(result() / RESULT_COLUMNS);

  return (
    <main class="search">
      <section class="search-left">
        <div class="search-box">
          <span data-testid="query">{query()}</span>
          <span class={pane() === 'keys' ? 'caret' : 'caret idle'} aria-hidden="true" />
          <Show when={query() === ''}>
            <span class="search-placeholder">Films, series, anime</span>
          </Show>
        </div>
        <div class="keyboard">
          <For each={KEY_ROWS}>
            {(keys, r) => (
              <div class="key-row">
                <For each={keys}>
                  {(k, c) => (
                    <span
                      class={`key${k.length > 1 ? ' wide' : ''}${pane() === 'keys' && key().row === r() && key().col === c() ? ' focused' : ''}`}
                    >
                      {KEY_LABEL[k] ?? k}
                    </span>
                  )}
                </For>
              </div>
            )}
          </For>
        </div>
      </section>
      <section class="search-right">
        <Switch>
          <Match when={state() === 'failed' && query().trim() !== ''}>
            <p role="alert">Search is not available right now.</p>
          </Match>
          <Match when={state() === 'done' && results().length === 0 && query().trim() !== ''}>
            <p role="status">Nothing found for “{query().trim()}”. Try fewer letters or another title.</p>
          </Match>
          <Match when={true}>
            <h2 class="search-header" role="status">
              {header()}
            </h2>
            <div class="results" style={{ transform: `translateY(-${Math.max(0, resultRow() - 1) * RESULT_ROW_STEP}px)` }}>
              <For each={shown()}>
                {(item, i) => (
                  <div data-testid="result" class={pane() === 'results' && result() === i() ? 'card focused' : 'card'}>
                    <Show when={item.poster} fallback={<span class="card-name">{item.name}</span>}>
                      {(poster) => <img src={poster()} alt={item.name} loading="lazy" />}
                    </Show>
                    <span class="badge">{KIND_LABEL[item.kind]}</span>
                  </div>
                )}
              </For>
            </div>
          </Match>
        </Switch>
      </section>
    </main>
  );
}
