/** @jsxImportSource @solidtv/solid */
// What a tile shows widened to 16:9: the backdrop, a shade at its foot, the logo or name. Two per row
// (slots.ts), made once and moved to the tile that widens: tiles themselves stay posters, so a row is a third
// of the nodes, and nothing is made at a rest. The widening is a reveal on the GPU: the backdrop is drawn
// at its own scale and more of it is shown as the tile grows (cover, anchored left), never stretched; its
// rounded corner travels with the edge. The tile opens on its picture: a backdrop that is ready is whole
// from the first frame, and the poster, drawn again on top, dissolves into it. Fading a ready picture in
// showed an empty widened tile first, which reads as loading.
import { Show, Text, View, type ElementNode } from '@solidtv/solid';
import { createEffect, createRenderEffect, createSignal, on, untrack } from 'solid-js';
import { smallBackdrop } from '../../shared/catalog/backdrop';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { Progress } from '../../ui/browse/Tile';
import { EASE, WIDEN_MS } from '../../ui/design/motion';
import { ALPHA, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { textStyle } from '../text';

export const widen = { duration: WIDEN_MS, easing: EASE };
export const clear = (rgba: number) => rgba & 0xffffff00;
const R = SIZE.tileRadius;
/** The Continue watching shade: its padding above the label, the label, the bar, the padding below. */
export const PROGRESS_HEIGHT = SIZE.progressShade + TYPE.progress.size * 1.2 + SIZE.progressBarGap + SIZE.progressBarHeight + SIZE.progressPad;
/** A widened tile's foot shade covers this much of it. */
const WIDE_SHADE = 0.55;
/**
 * A tile closing: its picture fades late, as the tile narrows, so the poster under it comes back as the picture
 * shrinks onto it. Faded on the curve of the narrowing (most of it in the first fifth), the picture was gone
 * while the tile was still wide: an empty box beside the poster at every step of a held key.
 */
export const shut = { duration: WIDEN_MS, easing: 'ease-in' };
/** The full backdrop fades in over the small one, with the widening or when it arrives after it. */
const sharpen = { duration: 300 };
const cover = { resizeMode: { type: 'cover', clipX: 0 } } as const;

type Image = (url: string, hint?: Hint) => string;

/** The small backdrop is decoded at this size at most. */
export const SMALL_BACKDROP: [number, number] = [480, 270];

/** The images a widened tile shows, exactly as it asks for them (and as they are prepared ahead). */
export function wideImages(card: TitleCard, image: Image): { small: string | undefined; backdrop: string | undefined; logo: string | undefined } {
  const small = smallBackdrop(card.background);
  return {
    // At 480x270 at most: small enough to go to the GPU while something moves (images/upload-policy.ts), so
    // while the tile is still widening and under a held key. Its host sends it at that size for most titles
    // and at 780x439 for the newer ones (seen 2026-11-29): as it came, theirs waited for a still frame, the
    // tile standing on its poster until the row stopped.
    small: small ? image(small, { fit: SMALL_BACKDROP }) : undefined,
    backdrop: card.background ? image(card.background, { size: [SIZE.tileWideWidth, SIZE.tileHeight] }) : undefined,
    logo: card.logo ? image(card.logo, { fit: [SIZE.wideLogoMaxWidth, SIZE.wideLogoMaxHeight] }) : undefined,
  };
}

/** Whether a node's image is ready to draw: a node hears of its image whether or not it is showing it.
 * - `alpha` is how much of the image to show: none until it is both wanted and ready.
 * - `fade` is how that changes: at once for an image that was ready when the tile opened (`opens`), a fade
 *   for one that came after, and late in the narrowing as the tile closes (`shut`). An image already loaded is heard of within
 *   the turn it is asked for, so one heard of after that turn (`later`) came late. */
export function createReady(later: (run: () => void) => unknown = (run) => setTimeout(run, 0)): {
  alpha(wanted: boolean, src: string | undefined): number;
  fade(open: boolean): typeof shut | typeof sharpen | false;
  opens(): void;
  closes(): void;
  /** `open`: whether the tile is open as its image is heard of (it is, when not said). */
  loaded(node: Pick<ElementNode, 'src'>, open?: boolean): void;
} {
  const [has, setHas] = createSignal<string | undefined>(undefined);
  const [late, setLate] = createSignal(false);
  let opening = false;
  return {
    alpha: (wanted, src) => (wanted && src !== undefined && has() === src ? 1 : 0),
    fade: (open) => (!open ? shut : late() ? sharpen : false),
    opens() {
      opening = true;
      setLate(false);
      later(() => (opening = false));
    },
    // Late only while the tile is open. One heard of while it was shut (its row out of focus) is there when
    // it opens: taken for late, a ready picture faded in over 300 ms each time focus came to its row, the
    // tile standing on its poster meanwhile (seen on the TV, 2026-11-29). Nor does one that came late once
    // stay late for the next time the tile opens.
    closes: () => void setLate(false),
    loaded(node, open = true) {
      setLate(open && !opening);
      setHas(node.src as string);
    },
  };
}

/** A backdrop of the widened view, shown once it is both wanted and ready. */
function Picture(props: { src: string | undefined; open: boolean; w: number }) {
  const ready = createReady();
  let node: ElementNode | undefined;
  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!open) return ready.closes();
        ready.opens();
        // On the GPU already (readied ahead, or shown before): whole from the first frame. Its node hears of
        // it only once it is drawn: a frame or more after the tile opens when its row was out of sight (the
        // row above, faded out), and a picture that was ready then faded in as one come late, the tile
        // standing on its poster meanwhile (seen on the TV, 2026-11-29).
        const picture = node as ElementNode;
        if (onGpu(picture)) ready.loaded(picture);
      },
    ),
  );
  // The transition before the alpha it governs: they are applied in this order.
  return <View ref={(view) => (node = view)} w={props.w} h={SIZE.tileHeight} src={props.src ?? ''} textureOptions={cover} borderRadius={R} transition={{ w: widen, alpha: ready.fade(props.open) }} alpha={ready.alpha(props.open, props.src)} onEvent={{ loaded: (view) => ready.loaded(view, props.open) }} />;
}

/** Whether the picture a node shows is on the GPU now (the renderer's texture of it, loaded). */
export const onGpu = (node: Pick<ElementNode, 'lng'>): boolean => (node.lng as { texture?: { state?: string } | null }).texture?.state === 'loaded';

export interface WideProps {
  /** The title of the tile this view is on: it stays while the tile closes. */
  card: TitleCard;
  /** Where its tile's poster sits in the row now (design units): the view travels there with the tile. */
  x: number;
  /** Where that tile was when the view took it. */
  from: number;
  open: boolean;
  progress?: Progress | undefined;
  /** Whether it asks for the full backdrop (always, when not said). Not while a held key glides along the row:
   * the small one is readied ahead for every tile and shows at once; the full one is cut from a large image
   * (~0.1-0.6 s of the image thread on the TV), one for every tile passed, and held the posters back. */
  sharp?: boolean | undefined;
  image: Image;
}

export function Wide(props: WideProps) {
  const w = () => (props.open ? SIZE.tileWideWidth : SIZE.tileWidth);
  const images = () => wideImages(props.card, props.image);
  let root: ElementNode | undefined;
  let poster: ElementNode | undefined;
  // On another tile: the view starts where that tile is and travels with it, as its own tile does when it
  // stands aside. Set by hand: the place it leaves is not where it starts from.
  createRenderEffect(
    on(
      () => [props.card.id, props.x] as const,
      ([id, x], was) => {
        if (!was) return; // made at its place
        const view = root as ElementNode;
        if (was[0] !== id) (view.lng as { x: number }).x = props.from;
        view.x = x;
      },
    ),
  );
  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!open || !props.card.poster) return;
        // There by now: made with the card, before this runs.
        const over = poster as ElementNode;
        over.alpha = 1;
        over.animate({ alpha: 0 }, widen).start();
      },
      { defer: true },
    ),
  );
  return (
    <View ref={(node) => (root = node)} x={untrack(() => props.x)} w={SIZE.tileWideWidth} h={SIZE.tileHeight} transition={{ x: widen }}>
      {/* The small backdrop, fetched ahead, under the full one: a widened tile is never part empty. */}
      <Picture src={images().small} open={props.open} w={w()} />
      <Picture src={props.sharp === false ? undefined : images().backdrop} open={props.open} w={w()} />
      {/* The poster again, over the picture, dissolving into it as the tile opens. */}
      <Show when={props.card.poster}>{(src) => <View ref={(node) => (poster = node)} w={SIZE.tileWidth} h={SIZE.tileHeight} src={props.image(src())} borderRadius={R} alpha={0} />}</Show>
      <View y={SIZE.tileHeight * (1 - WIDE_SHADE)} w={w()} h={SIZE.tileHeight * WIDE_SHADE} alpha={props.open ? ALPHA.wideShade : 0} transition={{ w: widen, alpha: widen }}>
        <View w={w()} h={SIZE.tileHeight * WIDE_SHADE} colorTop={clear(COLOR.wideShade)} colorBottom={COLOR.wideShade} borderRadius={[0, 0, R, R]} transition={{ w: widen }} />
      </View>
      <View w={SIZE.tileWideWidth} h={SIZE.tileHeight} alpha={props.open ? 1 : 0} transition={{ alpha: widen }}>
        <Show
          when={images().logo}
          fallback={
            <Text x={SIZE.wideInset} y={SIZE.tileHeight - (props.progress ? SIZE.wideBottomWithProgress : SIZE.wideNameBottom)} mountY={1} maxWidth={SIZE.tileWideWidth - 2 * SIZE.wideInset} color={COLOR.text} {...textStyle(TYPE.wideName, props.card.name)}>
              {props.card.name}
            </Text>
          }
        >
          {(logo) => (
            <View
              x={SIZE.wideInset}
              y={SIZE.tileHeight - (props.progress ? SIZE.wideBottomWithProgress : SIZE.wideLogoBottom) - SIZE.wideLogoMaxHeight}
              w={SIZE.wideLogoMaxWidth}
              h={SIZE.wideLogoMaxHeight}
              src={logo()}
              textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 1 } }}
            />
          )}
        </Show>
      </View>
      {/* Continue watching: the tile's own time left and bar, drawn again over the backdrop, growing with it. */}
      <Show when={props.progress}>{(p) => <ProgressFoot progress={p()} w={w()} alpha={props.open ? 1 : 0} />}</Show>
    </View>
  );
}

/** Time left and how far in, at a tile's foot (Continue watching). */
export function ProgressFoot(props: { progress: Progress; w: number; alpha?: number }) {
  return (
    <View y={SIZE.tileHeight - PROGRESS_HEIGHT} w={props.w} h={PROGRESS_HEIGHT} alpha={props.alpha ?? 1} transition={{ w: widen, alpha: widen }}>
      <View w={props.w} h={PROGRESS_HEIGHT} colorTop={clear(COLOR.progressShade)} colorBottom={COLOR.progressShade} borderRadius={[0, 0, R, R]} transition={{ w: widen }} />
      <Text x={SIZE.progressPad} y={SIZE.progressShade} color={COLOR.text} {...textStyle(TYPE.progress, props.progress.label)}>
        {props.progress.label}
      </Text>
      <View
        x={SIZE.progressPad}
        y={PROGRESS_HEIGHT - SIZE.progressPad - SIZE.progressBarHeight}
        w={props.w - 2 * SIZE.progressPad}
        h={SIZE.progressBarHeight}
        color={COLOR.progressTrack}
        borderRadius={SIZE.progressBarHeight / 2}
        transition={{ w: widen }}
      >
        <View w={(props.w - 2 * SIZE.progressPad) * props.progress.fraction} h={SIZE.progressBarHeight} color={COLOR.accent} borderRadius={SIZE.progressBarHeight / 2} transition={{ w: widen }} />
      </View>
    </View>
  );
}
