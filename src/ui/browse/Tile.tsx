import { Show, type JSX } from 'solid-js';
import { smallBackdrop } from '../../shared/catalog/backdrop';
import type { TitleCard } from '../../shared/catalog/catalog';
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
  return (
    <div
      class="tile"
      classList={{ focused: !!props.focused, expanded: !!props.expanded, ranked: !!props.rank, cwatch: !!props.progress }}
      style={props.x === undefined ? undefined : { transform: `translateX(${u(props.x)})` }}
      data-testid="tile"
    >
      <Show when={props.rank}>{(rank) => <span class="rank">{rank()}</span>}</Show>
      <div class="art">
        <span class="fallback">{props.card.name}</span>
        <Img class="poster" src={props.card.poster} alt={props.card.name} />
        <Show when={props.expanded}>
          <div class="wide">
            {/* The small backdrop, there at once, under the full one: a widened tile is never part empty. */}
            <Img class="bgimg" src={smallBackdrop(props.card.background)} />
            <Img class="bgimg" src={props.card.background} />
          </div>
        </Show>
        <Show when={props.preview}>{(preview) => <div class="pv">{preview()}</div>}</Show>
        <Show when={props.expanded}>
          <div class="wide-top">
            <div class="wide-shade" />
            <Show when={props.card.logo} fallback={<span class="wide-name">{props.card.name}</span>}>
              <Img class="wide-logo" src={props.card.logo} alt={props.card.name} />
            </Show>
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
