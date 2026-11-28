// What the page draws for the player in both builds, in place of the film: the title's art while the
// picture is not moving yet (the same picture as the Starting screen before it), and why a film cannot be
// played. The WebGL build's interface over the moving film is the worker's (src/tv/player).
import { Show } from 'solid-js';
import { Img } from '../browse/meta';

export interface OpeningProps {
  title: string;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** "S1:E3 · Name" for an episode. */
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  /** "4 peers · 3.0 MB/s", once the engine has said. */
  live: string;
}

export function Opening(props: OpeningProps) {
  return (
    <div class="starting player-opening">
      <div class="backdrop">
        <Img src={props.backdrop} />
      </div>
      <div class="start-info">
        <Show when={props.logo} fallback={<div class="title-text">{props.title}</div>}>
          <Img class="logo" src={props.logo} alt={props.title} />
        </Show>
        <Show when={props.subtitle}>{(sub) => <h2>{sub()}</h2>}</Show>
        <div class="status now" data-testid="loading-label" role="status">
          Starting playback…
        </div>
        <div class="status live" data-testid="loading-stats">
          {props.live}
        </div>
      </div>
    </div>
  );
}

export function PlayerError(props: { message: string }) {
  return (
    <div class="player-error" role="alert">
      <h2>This video can't be played</h2>
      <p>{props.message}</p>
      <p>Press Back to return.</p>
    </div>
  );
}
