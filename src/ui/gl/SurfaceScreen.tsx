// A screen the worker draws, in the WebGL build (the tabs, a title's page, a person's titles, a title
// starting, the player's interface, a trailer's, a plain message): the page draws nothing for it (its
// sheets of choices and its messages are the worker's too).
// It tells the worker when the screen is on top and whether focus is in it, and acts on what happens there.
import { createEffect, createMemo, on, onCleanup, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { FilmAsk, ScreenAsk } from '../../shared/host-protocol';
import type { PlayRequest } from '../../shared/play';
import { KeysActive } from '../remote/use-keys';
import type { Person } from '../title/model';
import { OnScreen } from '../trailer/on-screen';

export interface SurfaceScreenProps {
  screen: ScreenAsk;
  surface: Surface;
  onOpen?: ((card: TitleCard) => void) | undefined;
  /** From the tabs: OK on Continue watching; Home's first row can be drawn (the launch screen waits for it). */
  onResume?: ((card: TitleCard) => void) | undefined;
  onReady?: (() => void) | undefined;
  /** From a title's page: Back (from a person's titles, a title starting and a plain message too);
   * something to play; a person's titles; the full trailer, whose Play button plays the title as the
   * page's own would (`play`). */
  onBack?: (() => void) | undefined;
  onPlay?: ((request: PlayRequest) => void) | undefined;
  onPerson?: ((person: Person) => void) | undefined;
  onTrailer?: ((title: TitleDetail, playLabel: string, play: () => void) => void) | undefined;
  /** While a title starts: the torrent that will play has its first minutes (its id, name and file). */
  onStarted?: ((id: string, release: string | undefined, fileIndex: number) => void) | undefined;
  /** From the player's interface, or a trailer's: what it asks of the film the page plays. */
  onFilm?: ((ask: FilmAsk) => void) | undefined;
}

export function SurfaceScreen(props: SurfaceScreenProps) {
  // By its value: what says so reads more than whether it is so (the launch screen fading, then gone), and
  // each telling costs the page a copy of its storage.
  const focused = createMemo(useContext(KeysActive));
  const onScreen = useContext(OnScreen);
  createEffect(() => onScreen() && props.surface.show(props.screen, focused()));
  createEffect(on(onScreen, (shown, was) => was && !shown && props.surface.hide(props.screen)));
  onCleanup(() => {
    props.surface.hide(props.screen);
    // A stacked screen goes for good with its place in the stack.
    if (props.screen.kind !== 'tabs') props.surface.drop(props.screen.key);
  });
  onCleanup(
    props.surface.on((event) => {
      if (!onScreen()) return;
      if (event.type === 'open') props.onOpen?.(event.card);
      else if (event.type === 'resume') props.onResume?.(event.card);
      else if (event.type === 'ready') props.onReady?.();
      else if (event.type === 'back') props.onBack?.();
      else if (event.type === 'play') props.onPlay?.(event.request);
      else if (event.type === 'person') props.onPerson?.(event.person);
      else if (event.type === 'trailer') props.onTrailer?.(event.title, event.playLabel, () => props.surface.answer({ picked: 'play' }));
      else if (event.type === 'started') props.onStarted?.(event.id, event.release, event.fileIndex);
      else if (event.type === 'film') props.onFilm?.(event.ask);
    }),
  );
  return null;
}
