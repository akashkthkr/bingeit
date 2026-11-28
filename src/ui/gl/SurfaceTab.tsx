// A browse tab in the WebGL build: the page draws nothing for it. It tells the worker when the tab is on
// screen and whether focus is in it, and acts on what happens there.
import { createEffect, on, onCleanup, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { BrowseTabId } from '../../shared/host-protocol';
import { KeysActive } from '../remote/use-keys';
import { OnScreen } from '../trailer/on-screen';

export interface SurfaceTabProps {
  id: BrowseTabId;
  surface: Surface;
  onUp(): void;
  onOpen(card: TitleCard): void;
  onResume(card: TitleCard): void;
  /** Its first row can be drawn (the launch screen waits for Home's). */
  onReady?(): void;
}

export function SurfaceTab(props: SurfaceTabProps) {
  const focused = useContext(KeysActive);
  const onScreen = useContext(OnScreen);
  createEffect(() => onScreen() && props.surface.show(props.id, focused()));
  createEffect(on(onScreen, (shown, was) => was && !shown && props.surface.hide(props.id)));
  onCleanup(() => props.surface.hide(props.id));
  onCleanup(
    props.surface.on((event) => {
      if (!onScreen()) return;
      if (event.type === 'up') props.onUp();
      else if (event.type === 'open') props.onOpen(event.card);
      else if (event.type === 'resume') props.onResume(event.card);
      else props.onReady?.();
    }),
  );
  return null;
}
