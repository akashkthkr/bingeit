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
/** The full backdrop fades in over the small one, with the widening or when it arrives after it. */
const sharpen = { duration: 300 };
const cover = { resizeMode: { type: 'cover', clipX: 0 } } as const;

type Image = (url: string, hint?: Hint) => string;

/** The images a widened tile shows, exactly as it asks for them (and as they are prepared ahead). */
export function wideImages(card: TitleCard, image: Image): { small: string | undefined; backdrop: string | undefined; logo: string | undefined } {
  const small = smallBackdrop(card.background);
  return {
    // As it comes (480x270): small enough to go to the GPU while the tile is still widening.
    small: small ? image(small) : undefined,
    backdrop: card.background ? image(card.background, { size: [SIZE.tileWideWidth, SIZE.tileHeight] }) : undefined,
    logo: card.logo ? image(card.logo, { fit: [SIZE.wideLogoMaxWidth, SIZE.wideLogoMaxHeight] }) : undefined,
  };
}

/** Whether a node's image is ready to draw: a node hears of its image whether or not it is showing it.
 * - `alpha` is how much of the image to show: none until it is both wanted and ready.
 * - `fade` is how that changes: at once for an image that was ready when the tile opened (`opens`), a fade
 *   for one that came after, and with the tile as it closes. An image already loaded is heard of within
 *   the turn it is asked for, so one heard of after that turn (`later`) came late. */
export function createReady(later: (run: () => void) => unknown = (run) => setTimeout(run, 0)): {
  alpha(wanted: boolean, src: string | undefined): number;
  fade(open: boolean): typeof widen | typeof sharpen | false;
  opens(): void;
  loaded(node: Pick<ElementNode, 'src'>): void;
} {
  const [has, setHas] = createSignal<string | undefined>(undefined);
  const [late, setLate] = createSignal(false);
  let opening = false;
  return {
    alpha: (wanted, src) => (wanted && src !== undefined && has() === src ? 1 : 0),
    fade: (open) => (!open ? widen : late() ? sharpen : false),
    opens() {
      opening = true;
      setLate(false);
      later(() => (opening = false));
    },
    loaded(node) {
      setLate(!opening);
      setHas(node.src as string);
    },
  };
}

/** A backdrop of the widened view, shown once it is both wanted and ready. */
function Picture(props: { src: string | undefined; open: boolean; w: number }) {
  const ready = createReady();
  createEffect(on(() => props.open, (open) => open && ready.opens()));
  // The transition before the alpha it governs: they are applied in this order.
  return <View w={props.w} h={SIZE.tileHeight} src={props.src ?? ''} textureOptions={cover} borderRadius={R} transition={{ w: widen, alpha: ready.fade(props.open) }} alpha={ready.alpha(props.open, props.src)} onEvent={{ loaded: ready.loaded }} />;
}

export interface WideProps {
  /** The title of the tile this view is on: it stays while the tile closes. */
  card: TitleCard;
  /** Where its tile's poster sits in the row now (design units): the view travels there with the tile. */
  x: number;
  /** Where that tile was when the view took it. */
  from: number;
  open: boolean;
  progress?: Progress | undefined;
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
      <Picture src={images().backdrop} open={props.open} w={w()} />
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
