/** @jsxImportSource @solidtv/solid */
// The focused title, fixed at the top while the rows move beneath it (the DOM screens' .hero). Drawn on
// the GPU: the backdrop, faded into the page by quads with corner colours (blended like CSS gradients,
// and batched, unlike a gradient shader), then the text.
import { For, Show, Text, View, type ElementNode } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, on } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import { KIND_NAME, runtimeText } from '../../ui/browse/describe';
import { EASE } from '../../ui/design/motion';
import { ALPHA, CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { textStyle, twoLines } from '../text';

/** The CSS: rising 12 units into place while fading in, over 280 ms. */
export const RISE = { distance: SIZE.rise, duration: 280 } as const;
/** A new backdrop fades in (the DOM's img.fade). */
const ART_FADE_MS = 300;
/** The backdrop's fades, as fractions of its size: from its left edge, and towards its foot. */
const FADE_LEFT = 0.45;
const FADE_FOOT_FROM = 0.4;
const FADE_FOOT_TO = 0.72;
const clear = (rgba: number) => rgba & 0xffffff00;
/** The description's two lines, on the pixel rows the page draws them on. */
const DESC = twoLines(TYPE.desc);
/** The backdrop goes to the GPU in pieces, each a texture of its own: a copy that fits well inside a frame
 * on the TV (a 750x422 piece took 4-13 ms there, and now and then 30-50). Eight, drawn 375x422 each: cut
 * from the picture as it is (480x540 of a 1920x1080 one) and scaled by the GPU, for free. Resized to
 * 375x422 on the image thread, each cost it 100-250 ms there, and at launch two titles' pieces (the
 * focused one's and the next's, readied) held Home's posters ~2 s (measured on the TV, 2026-11-28). */
const COLS = 4;
const ROWS = 2;
/** How the backdrop is cut: its pieces come in rows, left to right. */
export const HERO_GRID = { cols: COLS, rows: ROWS } as const;
const PIECE_W = SIZE.heroArtWidth / COLS;
const PIECE_H = SIZE.heroArtHeight / ROWS;
const PIECES: Array<[number, number]> = Array.from({ length: COLS * ROWS }, (_, k) => [k % COLS, Math.floor(k / COLS)]);

type Image = (url: string, hint?: Hint) => string;

/** The images the hero shows for a title, exactly as it asks for them (and as they are prepared ahead). */
export function heroImages(card: TitleCard, image: Image): { art: string[]; logo: string | undefined } {
  const art = card.background ? PIECES.map(([i, j]) => image(card.background as string, { crop: [i / COLS, j / ROWS, 1 / COLS, 1 / ROWS] })) : [];
  return { art, logo: card.logo ? image(card.logo, { fit: [SIZE.heroLogoMaxWidth, SIZE.heroLogoMaxHeight] }) : undefined };
}

/** Made once, then follows the title: a new title changes its text and images in place (making a hero
 * anew at each rest cost the TV 60-90 ms), dissolving its backdrop from the last one and fading its text
 * up. A ready picture never fades in from nothing (the product owner reads that as loading): the
 * backdrop has two layers, the new title's drawn over the last one's, which goes once it is covered. */
export function Hero(props: { card: TitleCard; badges?: string[] | undefined; image: Image }) {
  const artX = CANVAS.width - SIZE.heroArtWidth;
  const images = createMemo(() => heroImages(props.card, props.image));
  // The backdrop's two layers: the title each shows. The first shows the hero's first title.
  const [first, setFirst] = createSignal<TitleCard | undefined>(props.card);
  const [second, setSecond] = createSignal<TitleCard | undefined>(undefined);
  const shows = [first, second] as const;
  const layers: ElementNode[] = [];
  /** Each layer's running fade, stopped when the layer's part changes. */
  const fades: Array<{ stop(): unknown } | undefined> = [undefined, undefined];
  let front = 0;
  let info: ElementNode | undefined;
  const rise = (node: ElementNode) => node.animate({ alpha: 1, y: SIZE.heroInfoTop }, { duration: RISE.duration, easing: EASE }).start();
  const fadeIn = (node: ElementNode) => node.animate({ alpha: 1 }, { duration: ART_FADE_MS }).start();
  createEffect(
    on(
      () => props.card.id,
      () => {
        // All exist by now: the effect waits for the first change, after the hero is made.
        const text = info as ElementNode;
        text.alpha = 0;
        text.y = SIZE.heroInfoTop + RISE.distance;
        rise(text);
        const back = 1 - front;
        const [incoming, outgoing] = [layers[back] as ElementNode, layers[front] as ElementNode];
        fades[back]?.stop();
        fades[front]?.stop();
        (back === 0 ? setFirst : setSecond)(props.card);
        incoming.zIndex = 1;
        outgoing.zIndex = 0;
        incoming.alpha = 0;
        fades[back] = incoming.animate({ alpha: 1 }, { duration: ART_FADE_MS }).start();
        // Once covered, the last title's layer is not drawn at all.
        fades[front] = outgoing.animate({ alpha: 0 }, { duration: 1, delay: ART_FADE_MS }).start();
        front = back;
      },
      { defer: true },
    ),
  );
  return (
    <View w={CANVAS.width} h={SIZE.heroArtHeight}>
      {/* In pieces, decoded at the size shown: each is copied to the GPU well within a frame. Drawn whole,
          under the page's colour at the rest of the backdrop's alpha: the same pixels as the backdrop drawn
          at its alpha, and two of them dissolve into each other without a dip. */}
      <View alpha={0} onCreate={fadeIn}>
        <For each={[0, 1] as const}>
          {(layer) => (
            <View ref={(node) => (layers[layer] = node)} alpha={layer === 0 ? 1 : 0}>
              <Show when={shows[layer]()}>
                {(card) => {
                  const art = createMemo(() => heroImages(card(), props.image).art);
                  return <For each={PIECES}>{([i, j], k) => <View x={artX + i * PIECE_W} y={j * PIECE_H} w={PIECE_W} h={PIECE_H} src={art()[k()] ?? ''} />}</For>;
                }}
              </Show>
            </View>
          )}
        </For>
      </View>
      <View x={artX} w={SIZE.heroArtWidth} h={SIZE.heroArtHeight} color={COLOR.bg} alpha={1 - ALPHA.heroArt} />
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
      <View ref={(node) => (info = node)} x={SIZE.gutter} y={SIZE.heroInfoTop + RISE.distance} w={SIZE.heroInfoWidth} alpha={0} display="flex" flexDirection="column" onCreate={rise}>
        <Text color={COLOR.accent} {...textStyle(TYPE.kind)}>
          {KIND_NAME[props.card.kind].toUpperCase()}
        </Text>
        <Show
          when={props.card.logo}
          fallback={
            <Text marginTop={12} marginBottom={18} maxWidth={SIZE.heroInfoWidth} color={COLOR.text} {...textStyle(TYPE.title, props.card.name)} lineHeight={TYPE.title.size * 0.95}>
              {props.card.name}
            </Text>
          }
        >
          {(_logo) => (
            <View
              marginTop={10}
              marginBottom={14}
              w={SIZE.heroLogoMaxWidth}
              h={SIZE.heroLogoMaxHeight}
              src={images().logo as string}
              textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 1 } }}
            />
          )}
        </Show>
        <MetaLine card={props.card} badges={props.badges} />
        <Show when={props.card.description}>
          {(desc) => (
            <Text marginTop={16 + DESC.dy} maxWidth={SIZE.descWidth} maxLines={2} overflowSuffix="…" color={COLOR.descText} {...textStyle(TYPE.desc, desc())} lineHeight={DESC.lineHeight}>
              {desc()}
            </Text>
          )}
        </Show>
      </View>
    </View>
  );
}

/** Rating, year, running time, genres and badges, leaving out what is unknown (the DOM's MetaLine). */
export function MetaLine(props: { card: TitleCard; badges?: string[] | undefined; /** After the badges: a series' seasons. */ extra?: string | undefined; y?: number }) {
  const parts = () => [props.card.year, runtimeText(props.card.runtime), (props.card.genres ?? []).slice(0, 3).join(' · ')].filter((p): p is string => !!p);
  return (
    <View y={props.y ?? 0} display="flex" gap={SIZE.metaGap} alignItems="center">
      <Show when={props.card.rating}>
        {(rating) => (
          <View display="flex" alignItems="center">
            {/* The star and its space are the rating's own text, in its weight (the CSS: .imdb::before). */}
            <Text color={COLOR.warn} {...textStyle(TYPE.metaStrong)}>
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
          <Text color={COLOR.muted} {...textStyle(TYPE.meta, part)}>
            {part}
          </Text>
        )}
      </For>
      <For each={props.badges ?? []}>
        {(badge) => (
          // Padding as margins: the binding's flex layout takes one number for padding, not a pair. CSS's
          // letter spacing also follows the last letter, inside the box.
          // The CSS box: 30 high inside a 2 unit border, so 34 in all.
          <View display="flex" alignItems="center" h={SIZE.badgeHeight + 2 * SIZE.badgeBorder} color={0} border={{ width: SIZE.badgeBorder, color: COLOR.line, align: 'inside' }} borderRadius={SIZE.badgeRadius}>
            <Text marginLeft={SIZE.badgePadding + SIZE.badgeBorder} marginRight={SIZE.badgePadding + SIZE.badgeBorder + TYPE.badge.spacing} color={COLOR.text} {...textStyle(TYPE.badge)}>
              {badge}
            </Text>
          </View>
        )}
      </For>
      <Show when={props.extra}>
        {(extra) => (
          <Text color={COLOR.muted} {...textStyle(TYPE.meta, extra())}>
            {extra()}
          </Text>
        )}
      </Show>
    </View>
  );
}
