import { For, Show, type JSX } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';

export { KIND_NAME, badgesFrom, runtimeText } from './describe';
import { runtimeText } from './describe';

/** Rating, year, running time, genres and badges, leaving out what is unknown. */
export function MetaLine(props: { card: TitleCard; badges?: string[] | undefined; extra?: JSX.Element }) {
  return (
    <div class="meta">
      <Show when={props.card.rating}>{(r) => <span class="imdb">{r().toFixed(1)}</span>}</Show>
      <Show when={props.card.year}>{(y) => <span>{y()}</span>}</Show>
      <Show when={runtimeText(props.card.runtime)}>{(t) => <span>{t()}</span>}</Show>
      <Show when={props.card.genres?.length}>
        <span>{(props.card.genres as string[]).slice(0, 3).join(' · ')}</span>
      </Show>
      <For each={props.badges ?? []}>{(b) => <span class="badge">{b}</span>}</For>
      {props.extra}
    </div>
  );
}

/** An image that fades in once loaded and hides itself if it fails. */
export function Img(props: { src: string | undefined; class?: string; alt?: string }) {
  return (
    <Show when={props.src}>
      {(src) => (
        <img
          class={`fade ${props.class ?? ''}`}
          src={src()}
          alt={props.alt ?? ''}
          onLoad={(e) => e.currentTarget.classList.add('in')}
          onError={(e) => e.currentTarget.classList.add('broken')}
        />
      )}
    </Show>
  );
}
