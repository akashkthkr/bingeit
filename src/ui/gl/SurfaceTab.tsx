// A browse tab in the WebGL build: the page draws nothing for it but the sheet of choices a filter chip
// opens. It tells the worker when the tab is on screen and whether focus is in it, and acts on what
// happens there.
import { Show, createEffect, createSignal, on, onCleanup, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { BrowseTabId, SheetAsk } from '../../shared/host-protocol';
import { KeysActive } from '../remote/use-keys';
import { Sheet } from '../shell/Sheet';
import { OnScreen } from '../trailer/on-screen';

export interface SurfaceTabProps {
  id: BrowseTabId;
  surface: Surface;
  onUp(): void;
  onOpen(card: TitleCard): void;
  onResume(card: TitleCard): void;
  /** Its first row can be drawn (the launch screen waits for Home's). */
  onReady?: (() => void) | undefined;
}

export function SurfaceTab(props: SurfaceTabProps) {
  const focused = useContext(KeysActive);
  const onScreen = useContext(OnScreen);
  const [sheet, setSheet] = createSignal<SheetAsk | undefined>(undefined);
  // While its sheet is open, the sheet has the remote.
  createEffect(() => onScreen() && props.surface.show(props.id, focused() && !sheet()));
  createEffect(on(onScreen, (shown, was) => was && !shown && props.surface.hide(props.id)));
  onCleanup(() => props.surface.hide(props.id));
  onCleanup(
    props.surface.on((event) => {
      if (!onScreen()) return;
      if (event.type === 'up') props.onUp();
      else if (event.type === 'open') props.onOpen(event.card);
      else if (event.type === 'resume') props.onResume(event.card);
      else if (event.type === 'sheet') setSheet(event.sheet);
      else props.onReady?.();
    }),
  );
  const answer = (picked?: { picked: string | number | null }) => {
    // The answer first, then the remote back to the tab.
    props.surface.answer(picked);
    setSheet(undefined);
  };
  return (
    <Show when={sheet()} keyed>
      {(asked) => <Sheet title={asked.title} sub={asked.sub} options={asked.options} current={asked.current} onPick={(value) => answer({ picked: value })} onClose={() => answer()} />}
    </Show>
  );
}
