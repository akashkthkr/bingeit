/** @jsxImportSource @solidtv/solid */
// A poster that widens in place to 16:9 at rest (the DOM's Tile). The widening is a reveal on the GPU:
// the backdrop is drawn at its own scale and more of it is shown as the tile grows (cover, anchored left),
// never stretched, while it fades in over the poster; its rounded corner travels with the edge.
import { Show, Text, View, renderer, type ElementNode } from '@solidtv/solid';
import { smallBackdrop } from '../../shared/catalog/backdrop';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { Progress } from '../../ui/browse/Tile';
import { KIND_NAME } from '../../ui/browse/describe';
import { EASE, WIDEN_MS } from '../../ui/design/motion';
import { ALPHA, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { textStyle } from '../text';
import { rankImage } from './rank';

const widen = { duration: WIDEN_MS, easing: EASE };
const clear = (rgba: number) => rgba & 0xffffff00;
const R = SIZE.tileRadius;
/** The Continue watching shade: its padding above the label, the label, the bar, the padding below. */
const PROGRESS_HEIGHT = SIZE.progressShade + TYPE.progress.size * 1.2 + SIZE.progressBarGap + SIZE.progressBarHeight + SIZE.progressPad;
/** A widened tile's foot shade covers this much of it. */
const WIDE_SHADE = 0.55;

/** The full backdrop fades in over the small one when it arrives after the tile has widened. */
const SHARPEN_MS = 300;
/** Runs when a backdrop's texture is ready to draw: with the widening if it was ready, or whenever it comes. */
export const fadeIn = (node: ElementNode): void => {
  node.lng.alpha = 0;
  node.animate({ alpha: 1 }, { duration: SHARPEN_MS }).start();
};

/** The images a widened tile shows, exactly as it asks for them (and as they are prepared ahead). */
export function wideImages(card: TitleCard, image: (url: string, hint?: Hint) => string): { small: string | undefined; backdrop: string | undefined; logo: string | undefined } {
  const small = smallBackdrop(card.background);
  return {
    // As it comes (480x270): small enough to go to the GPU while the tile is still widening.
    small: small ? image(small) : undefined,
    backdrop: card.background ? image(card.background, { size: [SIZE.tileWideWidth, SIZE.tileHeight] }) : undefined,
    logo: card.logo ? image(card.logo, { fit: [SIZE.wideLogoMaxWidth, SIZE.wideLogoMaxHeight] }) : undefined,
  };
}

export interface TileProps {
  card: TitleCard;
  /** Where it sits in its row (design units). */
  x: number;
  wide: boolean;
  rank?: number | undefined;
  progress?: Progress | undefined;
  kindChip?: boolean;
  image(url: string, hint?: Hint): string;
}

export function Tile(props: TileProps) {
  const left = props.rank ? SIZE.rankWidth : 0;
  const w = () => (props.wide ? SIZE.tileWideWidth : SIZE.tileWidth);
  const rank = props.rank ? rankImage(props.rank) : undefined;
  const wide = () => wideImages(props.card, props.image);
  return (
    <View x={props.x} w={left + w()} h={SIZE.tileHeight} transition={{ x: widen }}>
      {/* Drawn in the worker, given as a texture: the binding's src takes URLs only. */}
      <Show when={rank}>{(r) => <View x={r().x} y={r().y} w={r().w} h={r().h} color={0xffffffff} texture={renderer.createTexture('ImageTexture', { src: r().src }) as never} />}</Show>
      <View x={left} w={w()} h={SIZE.tileHeight} color={COLOR.surface} borderRadius={R} transition={{ w: widen }} />
      <Show
        when={props.card.poster}
        fallback={
          <View x={left} w={SIZE.tileWidth} h={SIZE.tileHeight} colorTop={COLOR.surface2} colorBottom={COLOR.surface} borderRadius={R}>
            <Text x={14} y={SIZE.tileHeight - 14} mountY={1} maxWidth={SIZE.tileWidth - 28} color={COLOR.text} {...textStyle(TYPE.fallback, props.card.name)}>
              {props.card.name}
            </Text>
          </View>
        }
      >
        {(poster) => <View x={left} w={SIZE.tileWidth} h={SIZE.tileHeight} src={props.image(poster())} borderRadius={R} />}
      </Show>
      {/* The small backdrop, there at once, under the full one: a widened tile is never part empty. */}
      <Show when={wide().small}>
        {(small) => (
          <View x={left} w={w()} h={SIZE.tileHeight} src={small()} textureOptions={{ resizeMode: { type: 'cover', clipX: 0 } }} borderRadius={R} alpha={props.wide ? 1 : 0} transition={{ w: widen, alpha: widen }} />
        )}
      </Show>
      <Show when={props.card.background}>
        {(_background) => (
          <View
            x={left}
            w={w()}
            h={SIZE.tileHeight}
            src={wide().backdrop as string}
            textureOptions={{ resizeMode: { type: 'cover', clipX: 0 } }}
            borderRadius={R}
            alpha={props.wide ? 1 : 0}
            transition={{ w: widen }}
            onEvent={{ loaded: fadeIn }}
          />
        )}
      </Show>
      <View x={left} y={SIZE.tileHeight * (1 - WIDE_SHADE)} w={w()} h={SIZE.tileHeight * WIDE_SHADE} alpha={props.wide ? ALPHA.wideShade : 0} transition={{ w: widen, alpha: widen }}>
        <View w={w()} h={SIZE.tileHeight * WIDE_SHADE} colorTop={clear(COLOR.wideShade)} colorBottom={COLOR.wideShade} borderRadius={[0, 0, R, R]} transition={{ w: widen }} />
      </View>
      <View x={left} w={SIZE.tileWideWidth} h={SIZE.tileHeight} alpha={props.wide ? 1 : 0} transition={{ alpha: widen }}>
        <Show
          when={props.card.logo}
          fallback={
            <Text x={SIZE.wideInset} y={SIZE.tileHeight - (props.progress ? SIZE.wideBottomWithProgress : SIZE.wideNameBottom)} mountY={1} maxWidth={SIZE.tileWideWidth - 2 * SIZE.wideInset} color={COLOR.text} {...textStyle(TYPE.wideName, props.card.name)}>
              {props.card.name}
            </Text>
          }
        >
          {(_logo) => (
            <View
              x={SIZE.wideInset}
              y={SIZE.tileHeight - (props.progress ? SIZE.wideBottomWithProgress : SIZE.wideLogoBottom) - SIZE.wideLogoMaxHeight}
              w={SIZE.wideLogoMaxWidth}
              h={SIZE.wideLogoMaxHeight}
              src={wide().logo as string}
              textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 1 } }}
            />
          )}
        </Show>
      </View>
      <Show when={props.kindChip && props.card.kind !== 'movie'}>
        <View
          x={left + SIZE.chipInset}
          y={SIZE.chipInset}
          display="flex"
          color={COLOR.chipGround}
          borderRadius={SIZE.badgeRadius}
          alpha={props.wide ? 0 : 1}
        >
          <Text marginTop={SIZE.chipPadY} marginBottom={SIZE.chipPadY} marginLeft={SIZE.chipPadX} marginRight={SIZE.chipPadX} color={COLOR.text} {...textStyle(TYPE.chip)}>
            {KIND_NAME[props.card.kind].toUpperCase()}
          </Text>
        </View>
      </Show>
      <Show when={props.progress}>
        {(p) => (
          <View x={left} y={SIZE.tileHeight - PROGRESS_HEIGHT} w={w()} h={PROGRESS_HEIGHT} transition={{ w: widen }}>
            <View w={w()} h={PROGRESS_HEIGHT} colorTop={clear(COLOR.progressShade)} colorBottom={COLOR.progressShade} borderRadius={[0, 0, R, R]} transition={{ w: widen }} />
            <Text x={SIZE.progressPad} y={SIZE.progressShade} color={COLOR.text} {...textStyle(TYPE.progress, p().label)}>
              {p().label}
            </Text>
            <View
              x={SIZE.progressPad}
              y={PROGRESS_HEIGHT - SIZE.progressPad - SIZE.progressBarHeight}
              w={w() - 2 * SIZE.progressPad}
              h={SIZE.progressBarHeight}
              color={COLOR.progressTrack}
              borderRadius={SIZE.progressBarHeight / 2}
              transition={{ w: widen }}
            >
              <View w={(w() - 2 * SIZE.progressPad) * p().fraction} h={SIZE.progressBarHeight} color={COLOR.accent} borderRadius={SIZE.progressBarHeight / 2} transition={{ w: widen }} />
            </View>
          </View>
        )}
      </Show>
    </View>
  );
}
