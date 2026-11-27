import { For, createSignal, onCleanup, onMount } from 'solid-js';
import { actionFor } from '../remote/keys';
import type { TestTitle } from './test-titles';

/** Temporary start screen: a list of test titles, until the catalogue lands. */
export function Home(props: { titles: TestTitle[]; onPick(title: TestTitle): void }) {
  const [focus, setFocus] = createSignal(0);
  function onKey(event: KeyboardEvent): void {
    const action = actionFor(event);
    if (action === 'up') setFocus((i) => Math.max(0, i - 1));
    else if (action === 'down') setFocus((i) => Math.min(props.titles.length - 1, i + 1));
    else if (action === 'select') props.onPick(props.titles[focus()] as TestTitle);
  }
  onMount(() => document.addEventListener('keydown', onKey));
  onCleanup(() => document.removeEventListener('keydown', onKey));
  return (
    <main class="home">
      <h1>BingeIt</h1>
      <p class="hint">Free films to try the player</p>
      <ul class="titles">
        <For each={props.titles}>
          {(t, i) => (
            <li role="button" class={i() === focus() ? 'title focused' : 'title'}>
              {t.title}
            </li>
          )}
        </For>
      </ul>
    </main>
  );
}
