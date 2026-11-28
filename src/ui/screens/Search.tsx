import { For, Match, Show, Switch } from 'solid-js';
import { Tile } from '../browse/Tile';
import { LAYOUT, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';
import { KEYS, KEY_LABEL, PLACEHOLDER, SEARCH_FAILED, createSearchState, nothingFound, type SearchStateProps } from './search-state';

export type SearchProps = SearchStateProps;

/** The Search tab: a keyboard with recent searches on the left, results (or what is popular) on the right. */
export function Search(props: SearchProps) {
  const state = createSearchState(props);
  const { query, typed, zone } = state;
  useKeys(state.key);

  return (
    <div class="search">
      <div class="search-left">
        <div class="field" data-testid="field">
          <span data-testid="query">{query()}</span>
          <Show when={zone() === 'keys'}>
            <i class="cursor" />
          </Show>
          <Show when={!query()}>
            <span class="ph">{PLACEHOLDER}</span>
          </Show>
        </div>
        <div class="keys">
          <For each={KEYS}>
            {(k, i) => (
              <span class="key" classList={{ w2: k.length > 1, focused: zone() === 'keys' && state.keyAt() === i() }}>
                {KEY_LABEL[k] ?? k}
              </span>
            )}
          </For>
        </div>
        <Show when={state.recentShown()}>
          <div class="recent">
            <h3>Recent searches</h3>
            <div class="chips">
              <For each={props.recent()}>{(r, i) => <span class="chip" classList={{ focused: zone() === 'recent' && state.recentAt() === i() }}>{r}</span>}</For>
            </div>
          </div>
        </Show>
      </div>
      <div class="search-right">
        <Switch>
          <Match when={state.pane() === 'failed'}>
            <p class="empty" role="alert">{SEARCH_FAILED}</p>
          </Match>
          <Match when={state.pane() === 'nothing'}>
            <h2>{state.heading().title}</h2>
            <p class="empty" role="status">{nothingFound(typed())}</p>
          </Match>
          <Match when={true}>
            <h2 role="status">
              {state.heading().title}
              <Show when={state.heading().note}>{(note) => <small>{note()}</small>}</Show>
            </h2>
            <div class="grid g5" style={{ transform: `translateY(${u(-Math.max(0, state.line() - 1) * LAYOUT.searchRowStep)})` }}>
              <For each={state.titles()}>
                {(card, i) => {
                  const on = () => zone() === 'results' && state.resultAt() === i();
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
