/** @jsxImportSource @solidtv/solid */
// The focused title, fixed at the top while the rows move beneath it (the DOM screens' .hero). Drawn on
// the GPU: the backdrop, faded into the page by quads with corner colours (blended like CSS gradients,
// and batched, unlike a gradient shader), then the text.
import { For, Show, Text, View, type ElementNode } from '@solidtv/solid';
import type { TitleCard } from '../../shared/catalog/catalog';
import { KIND_NAME, runtimeText } from '../../ui/browse/describe';
import { EASE } from '../../ui/design/motion';
import { ALPHA, CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { textStyle } from '../text';

/** The CSS: rising 12 units into place while fading in, over 280 ms. */
export const RISE = { distance: 12, duration: 280 } as const;
/** The backdrop's fades, as fractions of its size: from its left edge, and towards its foot. */
const FADE_LEFT = 0.45;
const FADE_FOOT_FROM = 0.4;
const FADE_FOOT_TO = 0.72;
const clear = (rgba: number) => rgba & 0xffffff00;

export function Hero(props: { card: TitleCard; badges?: string[] | undefined; image(url: string): string }) {
  const artX = CANVAS.width - SIZE.heroArtWidth;
  const rise = (node: ElementNode) => node.animate({ alpha: 1, y: SIZE.heroInfoTop }, { duration: RISE.duration, easing: EASE }).start();
  return (
    <View w={CANVAS.width} h={SIZE.heroArtHeight}>
      <Show when={props.card.background}>
        {(src) => <View x={artX} w={SIZE.heroArtWidth} h={SIZE.heroArtHeight} src={props.image(src())} alpha={ALPHA.heroArt} />}
      </Show>
      <View x={artX} w={SIZE.heroArtWidth * FADE_LEFT} h={SIZE.heroArtHeight} colorLeft={COLOR.bg} colorRight={clear(COLOR.bg)} />
      <View
        x={artX}
        y={SIZE.heroArtHeight * FADE_FOOT_FROM}
        w={SIZE.heroArtWidth}
        h={SIZE.heroArtHeight * (FADE_FOOT_TO - FADE_FOOT_FROM)}
        colorTop={clear(COLOR.bg)}
        colorBottom={COLOR.bg}
      />
      <View x={artX} y={SIZE.heroArtHeight * FADE_FOOT_TO} w={SIZE.heroArtWidth} h={SIZE.heroArtHeight * (1 - FADE_FOOT_TO)} color={COLOR.bg} />
      <View x={SIZE.gutter} y={SIZE.heroInfoTop + RISE.distance} w={SIZE.heroInfoWidth} alpha={0} display="flex" flexDirection="column" onCreate={rise}>
        <Text color={COLOR.accent} {...textStyle(TYPE.kind)}>
          {KIND_NAME[props.card.kind].toUpperCase()}
        </Text>
        <Show
          when={props.card.logo}
          fallback={
            <Text marginTop={12} marginBottom={18} maxWidth={SIZE.heroInfoWidth} color={COLOR.text} {...textStyle(TYPE.title)} lineHeight={TYPE.title.size * 0.95}>
              {props.card.name}
            </Text>
          }
        >
          {(logo) => (
            <View
              marginTop={10}
              marginBottom={14}
              w={SIZE.heroLogoMaxWidth}
              h={SIZE.heroLogoMaxHeight}
              src={props.image(logo())}
              textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 1 } }}
            />
          )}
        </Show>
        <MetaLine card={props.card} badges={props.badges} />
        <Show when={props.card.description}>
          {(desc) => (
            <Text marginTop={16} maxWidth={SIZE.descWidth} maxLines={2} overflowSuffix="…" color={COLOR.descText} {...textStyle(TYPE.desc)}>
              {desc()}
            </Text>
          )}
        </Show>
      </View>
    </View>
  );
}

/** Rating, year, running time, genres and badges, leaving out what is unknown (the DOM's MetaLine). */
export function MetaLine(props: { card: TitleCard; badges?: string[] | undefined }) {
  const parts = () => [props.card.year, runtimeText(props.card.runtime), (props.card.genres ?? []).slice(0, 3).join(' · ')].filter((p): p is string => !!p);
  return (
    <View display="flex" gap={SIZE.metaGap} alignItems="center">
      <Show when={props.card.rating}>
        {(rating) => (
          <View display="flex" alignItems="center">
            <Text color={COLOR.warn} {...textStyle(TYPE.meta)}>
              {'★ '}
            </Text>
            <Text color={COLOR.text} {...textStyle(TYPE.metaStrong)}>
              {rating().toFixed(1)}
            </Text>
          </View>
        )}
      </Show>
      <For each={parts()}>
        {(part) => (
          <Text color={COLOR.muted} {...textStyle(TYPE.meta)}>
            {part}
          </Text>
        )}
      </For>
      <For each={props.badges ?? []}>
        {(badge) => (
          // Padding as margins: the binding's flex layout takes one number for padding, not a pair.
          // The CSS box: 30 high inside a 2 unit border, so 34 in all.
          <View display="flex" alignItems="center" h={SIZE.badgeHeight + 2 * SIZE.badgeBorder} color={0} border={{ width: SIZE.badgeBorder, color: COLOR.line, align: 'inside' }} borderRadius={SIZE.badgeRadius}>
            <Text marginLeft={SIZE.badgePadding + SIZE.badgeBorder} marginRight={SIZE.badgePadding + SIZE.badgeBorder} color={COLOR.text} {...textStyle(TYPE.badge)}>
              {badge}
            </Text>
          </View>
        )}
      </For>
    </View>
  );
}
