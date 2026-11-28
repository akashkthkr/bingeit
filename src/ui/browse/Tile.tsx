import { Show, createEffect, createMemo, createSignal, on, onCleanup, type JSX } from 'solid-js';
import { smallBackdrop } from '../../shared/catalog/backdrop';
import type { TitleCard } from '../../shared/catalog/catalog';
import { WIDEN_MS } from '../design/motion';
import { u } from '../design/tokens';
import { Img, KIND_NAME } from './meta';

/** Time left and how far in, for Continue watching. */
export interface Progress {
  label: string;
  fraction: number;
}

export interface TileProps {
  card: TitleCard;
  focused?: boolean;
  /** Widened to 16:9 with the backdrop and logo; the preview plays here. */
  expanded?: boolean;
  /** Top 10: the rank drawn beside the poster. */
  rank?: number | undefined;
  progress?: Progress | undefined;
  /** SERIES or ANIME on the poster where kinds mix. */
  kindChip?: boolean;
  /** Where it sits in its row (design units), placed by transform so moving it never relays the row out. */
  x?: number | undefined;
  /** The trailer preview, once focus has rested here. */
  preview?: JSX.Element;
}

/** A poster that widens in place to 800x450 when focused in a row. */
export function Tile(props: TileProps) {
  // Focus moving on closes the tile as the next one opens: its picture stays while it is covered again,
  // so the two move as one and no gap opens between them.
  const [closing, setClosing] = createSignal(false);
  // Only this tile's own change: every tile of the row hears of each move.
  const expanded = createMemo(() => !!props.expanded);
  createEffect(
    on(
      expanded,
      (open) => {
        if (open) return void setClosing(false);
        setClosing(true);
        const timer = setTimeout(() => setClosing(false), WIDEN_MS);
        onCleanup(() => clearTimeout(timer));
      },
      { defer: true },
    ),
  );
  return (
    <div
      class="tile"
      classList={{ focused: !!props.focused, expanded: !!props.expanded, closing: closing(), ranked: !!props.rank, cwatch: !!props.progress }}
      style={props.x === undefined ? undefined : { transform: `translateX(${u(props.x)})` }}
      data-testid="tile"
    >
      <Show when={props.rank}>{(rank) => <span class="rank">{rank()}</span>}</Show>
      <div class="art">
        <span class="fallback">{props.card.name}</span>
        <Img class="poster" src={props.card.poster} alt={props.card.name} />
        <Show when={props.expanded || closing()}>
          {/* The tile opens on its picture: the backdrop is there from the first frame (the small one,
              fetched ahead, under the full one) and is uncovered as the tile grows, while the poster,
              drawn again on top, dissolves into it. Nothing is empty and nothing fades in from nothing. */}
          <div class="wide">
            <div class="wide-in">
              <Img class="bgimg" src={smallBackdrop(props.card.background)} still />
              <Img class="bgimg" src={props.card.background} still />
              <Show when={props.card.poster}>{(poster) => <img class="over" src={poster()} alt="" />}</Show>
            </div>
          </div>
        </Show>
        <Show when={props.preview}>{(preview) => <div class="pv">{preview()}</div>}</Show>
        <Show when={props.expanded}>
          <div class="wide-top">
            <div class="wide-in">
              <div class="wide-shade" />
              <Show when={props.card.logo} fallback={<span class="wide-name">{props.card.name}</span>}>
                <Img class="wide-logo" src={props.card.logo} alt={props.card.name} />
              </Show>
            </div>
          </div>
        </Show>
        <Show when={props.kindChip && props.card.kind !== 'movie' && !props.expanded}>
          <span class="kind-chip">{KIND_NAME[props.card.kind].toUpperCase()}</span>
        </Show>
        <Show when={props.progress}>
          {(p) => (
            <div class="cw">
              {p().label}
              <span class="bar">
                <i style={{ width: `${Math.round(p().fraction * 100)}%` }} />
              </span>
            </div>
          )}
        </Show>
      </div>
    </div>
  );
}
