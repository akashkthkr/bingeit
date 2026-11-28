// A screen the worker draws, in the WebGL build (a browse tab, a title's page, the player's interface): the page draws nothing
// for it but the sheet of choices it asks for. It tells the worker when the screen is on top and whether
// focus is in it, and acts on what happens there.
import { Show, createEffect, createSignal, on, onCleanup, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { FilmAsk, ScreenAsk, SheetAsk } from '../../shared/host-protocol';
import type { PlayRequest } from '../../shared/play';
import { KeysActive } from '../remote/use-keys';
import { Sheet, versionRight } from '../shell/Sheet';
import type { Person } from '../title/model';
import { OnScreen } from '../trailer/on-screen';

export interface SurfaceScreenProps {
  screen: ScreenAsk;
  surface: Surface;
  onOpen?: ((card: TitleCard) => void) | undefined;
  /** From a tab: focus leaving upwards; OK on Continue watching; its first row can be drawn (the launch
   * screen waits for Home's). */
  onUp?: (() => void) | undefined;
  onResume?: ((card: TitleCard) => void) | undefined;
  onReady?: (() => void) | undefined;
  /** From a title's page: Back; something to play; a person's titles; a message; the full trailer, whose
   * Play button plays the title as the page's own would (`play`). */
  onBack?: (() => void) | undefined;
  onPlay?: ((request: PlayRequest) => void) | undefined;
  onPerson?: ((person: Person) => void) | undefined;
  onToast?: ((message: string) => void) | undefined;
  onTrailer?: ((title: TitleDetail, playLabel: string, play: () => void) => void) | undefined;
  /** From the player's interface: what it asks of the film the page plays. */
  onFilm?: ((ask: FilmAsk) => void) | undefined;
}

export function SurfaceScreen(props: SurfaceScreenProps) {
  const focused = useContext(KeysActive);
  const onScreen = useContext(OnScreen);
  const [sheet, setSheet] = createSignal<SheetAsk | undefined>(undefined);
  // While its sheet is open, the sheet has the remote.
  createEffect(() => onScreen() && props.surface.show(props.screen, focused() && !sheet()));
  createEffect(on(onScreen, (shown, was) => was && !shown && props.surface.hide(props.screen)));
  onCleanup(() => {
    props.surface.hide(props.screen);
    // A stacked screen goes for good with its place in the stack.
    if (props.screen.kind !== 'tab') props.surface.drop(props.screen.key);
  });
  onCleanup(
    props.surface.on((event) => {
      if (!onScreen()) return;
      if (event.type === 'up') props.onUp?.();
      else if (event.type === 'open') props.onOpen?.(event.card);
      else if (event.type === 'resume') props.onResume?.(event.card);
      else if (event.type === 'sheet') setSheet(event.sheet);
      else if (event.type === 'ready') props.onReady?.();
      else if (event.type === 'back') props.onBack?.();
      else if (event.type === 'play') props.onPlay?.(event.request);
      else if (event.type === 'person') props.onPerson?.(event.person);
      else if (event.type === 'toast') props.onToast?.(event.message);
      else if (event.type === 'trailer') props.onTrailer?.(event.title, event.playLabel, () => props.surface.answer({ picked: 'play' }));
      else if (event.type === 'film') props.onFilm?.(event.ask);
    }),
  );
  const answer = (picked?: { picked: string | number | null }) => {
    // The answer first, then the remote back to the screen.
    props.surface.answer(picked);
    setSheet(undefined);
  };
  return (
    <Show when={sheet()} keyed>
      {(asked) => (
        <Sheet
          title={asked.title}
          sub={asked.sub}
          options={asked.options.map((o) => ({ value: o.value, label: o.label, sub: o.sub, off: !!o.off, right: o.detail ? versionRight(o) : o.right }))}
          current={asked.current}
          {...(asked.width ? { width: asked.width } : {})}
          {...(asked.overVideo ? { overVideo: true } : {})}
          onPick={(value) => answer({ picked: value })}
          onBlocked={(o) => props.onToast?.(o.sub as string)} // a blocked choice's line says why
          onClose={() => answer()}
        />
      )}
    </Show>
  );
}
