import { For, Match, Show, Switch, createSignal, onCleanup } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { moveFocus, type Focus } from '../remote/focus';
import { useKeys } from '../remote/use-keys';
import { KIND_LABEL } from './labels';

const SPACE = 'space';
const DELETE = 'delete';
const CLEAR = 'clear';
// Two compact rows, so the results get most of the screen.
const KEYS = [[...'abcdefghijklmnopqrstuvwxyz'], [...'0123456789', SPACE, DELETE, CLEAR]];
const PER_ROW = 7;
/** A results row's height in px (styles.css), to keep the focused row in view. */
const RESULT_ROW_STEP = 352;
const KEY_LABEL: Record<string, string> = { [SPACE]: 'Space', [DELETE]: '⌫', [CLEAR]: 'Clear' };
const DEBOUNCE_MS = 350;

export interface SearchProps {
  catalog: Pick<Catalog, 'search'>;
  onOpen(card: TitleCard): void;
  onBack(): void;
}

/** An on-screen keyboard (the remote has no letters) above results for films, series and anime together. */
export function Search(props: SearchProps) {
  const [query, setQuery] = createSignal('');
  const [results, setResults] = createSignal<TitleCard[]>([]);
  const [state, setState] = createSignal<'idle' | 'searching' | 'done' | 'failed'>('idle');
  const [focus, setFocus] = createSignal<Focus>({ row: 0, cols: [0, 0, 0] });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = 0;

  const resultRows = () => {
    const out: TitleCard[][] = [];
    for (let i = 0; i < results().length; i += PER_ROW) out.push(results().slice(i, i + PER_ROW));
    return out;
  };
  const grid = () => [...KEYS.map((k) => k.length), ...resultRows().map((r) => r.length)];
  // Only read for the focused row or a keyboard row, both always in `cols`.
  const at = (row: number) => focus().cols[row] as number;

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

  function type(key: string): void {
    const next = key === CLEAR ? '' : key === DELETE ? query().slice(0, -1) : query() + (key === SPACE ? ' ' : key);
    setQuery(next);
    clearTimeout(timer);
    if (next.trim() === '') {
      latest++;
      setResults([]);
      setState('idle');
      return;
    }
    timer = setTimeout(() => run(next), DEBOUNCE_MS);
  }

  useKeys((action) => {
    if (action === 'back') return props.onBack();
    const { row } = focus();
    if (action === 'select') {
      if (row < KEYS.length) type(KEYS[row]![at(row)] as string);
      else props.onOpen(resultRows()[row - KEYS.length]![at(row)] as TitleCard);
      return;
    }
    setFocus((f) => moveFocus(f, grid(), action));
  });
  onCleanup(() => clearTimeout(timer));

  return (
    <main class="search">
      <div class="search-box">
        <span data-testid="query">{query()}</span>
        <span class={focus().row < KEYS.length ? 'caret' : 'caret idle'} aria-hidden="true" />
      </div>
      <div class="keyboard">
        <For each={KEYS}>
          {(keys, r) => (
            <div class="key-row">
              <For each={keys}>
                {(key, c) => (
                  <span class={`key${key.length > 1 ? ' wide' : ''}${focus().row === r() && at(r()) === c() ? ' focused' : ''}`}>
                    {KEY_LABEL[key] ?? key}
                  </span>
                )}
              </For>
            </div>
          )}
        </For>
      </div>
      <Switch>
        <Match when={state() === 'idle'}>
          <p role="status">Search films, series and anime</p>
        </Match>
        <Match when={state() === 'searching'}>
          <p role="status">Searching…</p>
        </Match>
        <Match when={state() === 'failed'}>
          <p role="alert">Search is not available right now.</p>
        </Match>
        <Match when={results().length === 0}>
          <p role="status">Nothing found for “{query().trim()}”</p>
        </Match>
        <Match when={true}>
          <div class="results" style={{ transform: `translateY(-${Math.max(0, focus().row - KEYS.length - 1) * RESULT_ROW_STEP}px)` }}>
            <For each={resultRows()}>
              {(row, r) => (
                <div class="result-row">
                  <For each={row}>
                    {(item, c) => {
                      const grid = () => r() + KEYS.length;
                      return (
                        <div data-testid="result" class={focus().row === grid() && at(grid()) === c() ? 'card focused' : 'card'}>
                          <Show when={item.poster} fallback={<span class="card-name">{item.name}</span>}>
                            {(poster) => <img src={poster()} alt={item.name} loading="lazy" />}
                          </Show>
                          <span class="badge">{KIND_LABEL[item.kind]}</span>
                        </div>
                      );
                    }}
                  </For>
                </div>
              )}
            </For>
          </div>
        </Match>
      </Switch>
    </main>
  );
}
