import { For, Show, type JSX } from 'solid-js';
import type { Kind, TitleCard } from '../../shared/catalog/catalog';
import type { StreamOption } from '../../shared/catalog/streams';

export const KIND_NAME: Record<Kind, string> = { movie: 'Film', series: 'Series', anime: 'Anime' };

/** "148 min" as "2 h 28 min". */
export function runtimeText(runtime: string | undefined): string {
  const minutes = Number.parseInt(runtime ?? '', 10);
  if (!(minutes > 0)) return '';
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

/** Quality badges from the best version this TV would play: 4K or HD, HDR, 5.1. */
export function badgesFrom(streams: StreamOption[]): string[] {
  const best = streams[0];
  if (!best) return [];
  const out = [best.height >= 2160 ? '4K' : best.height >= 720 ? 'HD' : 'SD'];
  if (best.hdr) out.push('HDR');
  if (best.audio === 'eac3' || best.audio === 'ac3' || best.audio === 'dts' || best.audio === 'truehd') out.push('5.1');
  return out;
}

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
