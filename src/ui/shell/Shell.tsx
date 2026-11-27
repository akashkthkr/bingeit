import { For, createSignal, useContext, type JSX } from 'solid-js';
import { KeysActive, useKeys } from '../remote/use-keys';
import { OnScreen } from '../trailer/on-screen';
import { Nav, TABS, type TabId } from './Nav';

export interface ShellProps {
  /** A tab's content. `onUp` moves focus to the tabs: Up from its top, or Back. */
  content(tab: TabId, onUp: () => void): JSX.Element;
  initial?: TabId;
  now?: (() => Date) | undefined;
}

/**
 * The tabs and their content. Moving along the tabs switches tab; Down or OK
 * goes into it; Back from another tab returns Home. A tab stays mounted once
 * visited, so coming back finds it where it was left.
 */
export function Shell(props: ShellProps) {
  const parent = useContext(KeysActive);
  const shown = useContext(OnScreen);
  const [tab, setTab] = createSignal<TabId>(props.initial ?? 'home');
  const [zone, setZone] = createSignal<'nav' | 'content'>('content');
  const [visited, setVisited] = createSignal<TabId[]>([tab()]);

  function go(id: TabId): void {
    setTab(id);
    if (!visited().includes(id)) setVisited([...visited(), id]);
  }

  function NavKeys() {
    useKeys((action) => {
      const i = TABS.findIndex((t) => t.id === tab());
      if (action === 'left' && i > 0) go((TABS[i - 1] as { id: TabId }).id);
      else if (action === 'right' && i < TABS.length - 1) go((TABS[i + 1] as { id: TabId }).id);
      else if (action === 'down' || action === 'select') setZone('content');
      else if (action === 'back' && tab() !== 'home') go('home');
    });
    return null;
  }

  return (
    <>
      <KeysActive.Provider value={() => parent() && zone() === 'nav'}>
        <NavKeys />
      </KeysActive.Provider>
      <For each={visited()}>
        {(id) => (
          <KeysActive.Provider value={() => parent() && zone() === 'content' && tab() === id}>
            <OnScreen.Provider value={() => shown() && tab() === id}>
              <div class="tab-content" classList={{ hidden: tab() !== id }} data-tab={id}>
                {props.content(id, () => setZone('nav'))}
              </div>
            </OnScreen.Provider>
          </KeysActive.Provider>
        )}
      </For>
      <Nav active={tab()} focused={zone() === 'nav' ? tab() : undefined} now={props.now} />
    </>
  );
}
