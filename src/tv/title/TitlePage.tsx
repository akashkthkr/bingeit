/** @jsxImportSource @solidtv/solid */
// A title's page on the WebGL screens (the DOM's TitlePage, with the same behaviour from title-state):
// the backdrop under shades, the info and its buttons, then the sections sliding up under a compact header.
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, on } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { PreviewSpot, SheetAnswer, SheetAsk } from '../../shared/host-protocol';
import type { Progress } from '../../ui/browse/Tile';
import { EASE, SLIDE_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import type { TrailerAvailability } from '../../ui/trailer/availability';
import { seasonName, type Section } from '../../ui/title/model';
import { SECTION_HEIGHT, VERSIONS_SUB, createTitleState, versionsTitle, type TitleStateProps } from '../../ui/title/title-state';
import { HERO_GRID, heroImages } from '../home/Hero';
import { Strip } from '../home/Strip';
import type { Hint } from '../images/hint';
import { useKeys } from '../keys';
import { sized } from '../sized';
import { softBackdrop } from '../starting/backdrop';
import { lineY, normalLineHeight, textStyle } from '../text';
import { Info } from './Info';
import { logoBox } from './layout';
import { Cast, Episodes, Seasons, SectionTitle } from './Sections';

const slide = { duration: SLIDE_MS, easing: EASE };
/** The CSS's fades: the info leaving and the header coming (260 ms), a row above the focused one (220),
 * the backdrop once loaded and its shades changing (300), and the backdrop giving way to the trailer (600). */
const fade = { duration: 260, easing: 'ease' };
const rowFade = { duration: 220, easing: 'ease' };
const artFade = { duration: 300 };
const trailerFade = { duration: 600, easing: 'ease-out' };
/** The shades over the backdrop at the info: from the left (0.96, 0.75 at 38%, 0.1 from 70%), and to the foot (from 55%). */
const shade = (alpha: number) => ((COLOR.bg & 0xffffff00) | Math.round(alpha * 255)) >>> 0;
const LEFT = [shade(0.96), shade(0.75), shade(0.1)] as const;
const STOPS = [0.38, 0.7] as const;
const FOOT_FROM = 0.55;
/** The backdrop goes to the GPU in pieces, each a texture of its own (as the hero's does): 18 of 320x360. */
const COLS = 6;
const ROWS = 3;
const PIECE_W = CANVAS.width / COLS;
const PIECE_H = CANVAS.height / ROWS;
const PIECES: Array<[number, number]> = Array.from({ length: COLS * ROWS }, (_, k) => [k % COLS, Math.floor(k / COLS)]);

type Image = (url: string, hint?: Hint) => string;

/** The pieces of a title page's backdrop, exactly as it asks for them. */
export function backdropImages(background: string | undefined, image: Image): string[] {
  return background ? PIECES.map(([i, j]) => image(background, { crop: [i / COLS, j / ROWS, 1 / COLS, 1 / ROWS], size: [PIECE_W, PIECE_H] })) : [];
}

/** Whether every piece of the backdrop is ready to draw, and how it then shows: at once when they all were
 * within the turn the page was made (a backdrop already on the GPU), with a fade when any came later. */
export function createArt(count: number, later: (run: () => void) => unknown = (run) => setTimeout(run, 0), covered = false) {
  const [got, setGot] = createSignal(0);
  const [late, setLate] = createSignal(false);
  let opening = true;
  later(() => (opening = false));
  return {
    alpha: () => (got() >= count ? 1 : 0),
    // Over the same picture, stretched (`covered`): it takes its place unseen.
    fade: () => (late() && !covered ? artFade : false),
    loaded() {
      if (!opening) setLate(true);
      setGot(got() + 1);
    },
  };
}

export interface TitlePageProps extends TitleStateProps {
  trailers: Pick<TrailerAvailability, 'usable'>;
  image: Image;
  /** Readies images (images/prepare.ts): the backdrop's pieces load while it is still hidden. It also
   * says which images are on the GPU already. */
  prepare?: (((srcs: string[]) => void) & { ready?(src: string): boolean }) | undefined;
  /** False while another screen is on top, the page has the remote, or this page's sheet is open. */
  enabled(): boolean;
  /** Whether the trailer preview asked for is playing now. */
  previewing(): boolean;
  /** Offers the versions in a sheet; resolves with the one picked, or nothing when it was closed. */
  ask(sheet: SheetAsk): Promise<SheetAnswer | undefined>;
  /** Where a trailer preview plays: behind the info, or over the More like this tile focus has rested on. */
  onPreview(spot: PreviewSpot | undefined): void;
  progressOf?: ((card: TitleCard) => Progress | undefined) | undefined;
}

export function TitlePage(props: TitlePageProps) {
  const state = createTitleState(props, props.trailers);
  const { title, section, s } = state;
  useKeys(state.key, () => props.enabled() && !state.sheet(), true);
  const scrolled = () => s() > 0;
  const has = (sec: Section) => state.sections().includes(sec);
  /** Sections above the focused one fade out (the season chips stay while focus is on their episodes). */
  const above = (sec: Section) => state.sections().indexOf(sec) < s() - (sec === 'seasons' ? 1 : 0);
  const top = (sec: Section) => state.tops()[sec] as number;
  const box = (sec: Exclude<Section, 'info'>) => ({ w: CANVAS.width, h: SECTION_HEIGHT[sec] });
  /** All the sections, one under the other. */
  const height = () => (state.sections().slice(1) as Array<Exclude<Section, 'info'>>).reduce((sum, sec) => sum + SECTION_HEIGHT[sec], 0);

  // The versions, offered in a sheet: the choice comes back by its place in the list.
  createEffect(
    on(state.sheet, (open) => {
      if (!open) return;
      const options = open.options.map((o, k) => {
        const sub = o.off ?? o.sub;
        return { value: k, label: o.label, ...(sub ? { sub } : {}), ...(o.off ? { off: true } : {}), ...(o.detail ? { detail: o.detail } : {}), ...(o.dots ? { dots: o.dots } : {}) };
      });
      void props.ask({ title: versionsTitle(open), sub: VERSIONS_SUB, width: SIZE.versionsSheetWidth, options, current: 0 }).then((answer) => (answer ? state.pick((open.options[answer.picked as number] as (typeof open.options)[number]).value) : state.closeSheet()));
    }),
  );

  // The trailer: behind the info after a rest there, or over the More like this tile focus has rested on
  // (which sits at the top of the sections, at the gutter).
  createEffect(() => {
    if (state.backdropTrailer()) return props.onPreview({ card: { id: props.card.id, kind: props.card.kind, name: title().name, trailers: title().trailers as string[] }, x: 0, y: 0, backdrop: true });
    const card = state.morePreview();
    props.onPreview(card ? { card, x: SIZE.gutter, y: SIZE.titleSectionsTop + LAYOUT.rowTitleBlock + SIZE.trackInset } : undefined);
  });

  // Opened from a tile, the top section already holds this backdrop, smaller: the page opens on those
  // pieces, stretched, and its own take their place once they are all there. Otherwise it would open dark.
  const held = heroImages(props.card, props.image).art;
  const warm = held.length > 0 && held.every((src) => props.prepare?.ready?.(src));
  const art = createArt(PIECES.length, undefined, warm);
  const images = createMemo(() => backdropImages(title().background, props.image));
  // What the page's first frame does not show is made a frame after it: the backdrop's pieces (hidden until
  // every one is there, and readied without them, below) and the sections below the screen. Making the
  // whole page at once took the TV ~40-60 ms, frames lost as it opened (measured 2026-11-28).
  const [later, setLater] = createSignal(false);
  requestAnimationFrame(() => setLater(true));
  /** A section is made with the page if it shows as the page opens (the first ones peek in at its foot). */
  const made = (sec: Exclude<Section, 'info'>) => later() || SIZE.titleSectionsPeek + top(sec) < CANVAS.height;
  // Hidden until every piece is there, and a hidden node loads nothing of its own. With them, the small
  // blurred picture the title starts on (starting/backdrop.ts): Play then opens on it, not on a fade.
  // And its logo at both sizes: each is hidden until its size is known, and would never load of its own.
  const logos = () => (title().logo ? [props.image(title().logo as string, { fit: [SIZE.heroLogoMaxWidth, SIZE.heroLogoMaxHeight] }), props.image(title().logo as string, { fit: [SIZE.compactLogoMaxWidth, SIZE.compactLogoMaxHeight] })] : []);
  createEffect(() => props.prepare?.([...images(), ...logos(), ...[softBackdrop(title().background, props.image)].filter((src): src is string => src !== undefined)]));
  /** The backdrop gives way to the trailer playing under the canvas. */
  const behind = () => props.previewing() && state.backdropTrailer();
  // The compact header's logo or name, at its size once drawn: the year sits beside it, centred on it.
  const [compact, setCompact] = createSignal<{ w: number; h: number } | undefined>(undefined);
  const compactLine = () => `${title().year ?? ''}${state.seasonsLine() ? ` · ${state.seasonsLine()}` : ''}`;
  const lastStop = STOPS[1];
  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      {/* The page's own colour under the backdrop, except where the trailer plays under the canvas. */}
      <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg} alpha={behind() ? 0 : 1} transition={{ alpha: trailerFade }}>
        <Show when={warm && art.alpha() === 0}>
          <For each={held}>
            {(src, k) => <View x={(k() % HERO_GRID.cols) * (CANVAS.width / HERO_GRID.cols)} y={Math.floor(k() / HERO_GRID.cols) * (CANVAS.height / HERO_GRID.rows)} w={CANVAS.width / HERO_GRID.cols} h={CANVAS.height / HERO_GRID.rows} src={src} />}
          </For>
        </Show>
        {/* The transition before the alpha it governs: they are applied in this order. */}
        <View transition={{ alpha: art.fade() }} alpha={art.alpha()}>
          <Show when={later()}>
            <For each={PIECES}>{([i, j], k) => <View x={i * PIECE_W} y={j * PIECE_H} w={PIECE_W} h={PIECE_H} src={images()[k()] ?? ''} onEvent={{ loaded: art.loaded }} />}</For>
          </Show>
        </View>
      </View>
      {/* The shades: to the foot, then from the left over it; once scrolled, one even shade. Their colours
          change in place, so nothing is brighter on the way. */}
      <View
        y={CANVAS.height * FOOT_FROM}
        w={CANVAS.width}
        h={CANVAS.height * (1 - FOOT_FROM)}
        colorTop={shade(0)}
        colorBottom={scrolled() ? shade(0) : COLOR.bg}
        transition={{ colorBottom: artFade }}
      />
      <View w={CANVAS.width * STOPS[0]} h={CANVAS.height} colorLeft={scrolled() ? COLOR.titleShade : LEFT[0]} colorRight={scrolled() ? COLOR.titleShade : LEFT[1]} transition={{ colorLeft: artFade, colorRight: artFade }} />
      <View
        x={CANVAS.width * STOPS[0]}
        w={CANVAS.width * (lastStop - STOPS[0])}
        h={CANVAS.height}
        colorLeft={scrolled() ? COLOR.titleShade : LEFT[1]}
        colorRight={scrolled() ? COLOR.titleShade : LEFT[2]}
        transition={{ colorLeft: artFade, colorRight: artFade }}
      />
      <View x={CANVAS.width * lastStop} w={CANVAS.width * (1 - lastStop)} h={CANVAS.height} color={scrolled() ? COLOR.titleShade : LEFT[2]} transition={{ color: artFade }} />

      {/* The header once scrolled: the logo or name, the year and seasons. */}
      <View x={SIZE.gutter} y={SIZE.compactTop} alpha={scrolled() ? 1 : 0} transition={{ alpha: fade }}>
        <Show
          when={title().logo}
          fallback={
            <Text color={COLOR.text} {...textStyle(TYPE.compactName, title().name)} onEvent={{ loaded: sized((w) => setCompact({ w, h: normalLineHeight(TYPE.compactName) })) }}>
              {title().name}
            </Text>
          }
        >
          {(logo) => (
            <View
              w={compact()?.w ?? 0}
              h={Math.ceil(compact()?.h ?? 0)}
              src={props.image(logo(), { fit: [SIZE.compactLogoMaxWidth, SIZE.compactLogoMaxHeight] })}
              onEvent={{ loaded: sized((w, h) => setCompact({ w, h: logoBox(h, SIZE.compactLogoMaxHeight) })) }}
            />
          )}
        </Show>
        <Show when={compact()}>
          {(box) => (
            <Text x={box().w + SIZE.compactGap} y={lineY(TYPE.compactMeta, (box().h - normalLineHeight(TYPE.compactMeta)) / 2)} color={COLOR.muted} {...textStyle(TYPE.compactMeta, compactLine())}>
              {compactLine()}
            </Text>
          )}
        </Show>
      </View>

      <View x={SIZE.gutter} y={SIZE.titleInfoTop - (scrolled() ? SIZE.titleInfoRise : 0)} w={CANVAS.width - SIZE.gutter} h={CANVAS.height - SIZE.titleInfoTop} alpha={scrolled() ? 0 : 1} transition={{ alpha: fade, y: slide }}>
        <Info title={title()} badges={state.badges()} seasons={state.seasonsLine()} actions={state.actions()} focused={s() === 0 ? state.focusedAction() : -1} image={props.image} />
      </View>

      <View y={SIZE.titleSectionsTop} w={CANVAS.width} h={CANVAS.height - SIZE.titleSectionsTop} clipping>
        {/* Each with its size stated: the renderer skips what lies outside the screen by its box, and a box
            left to it is cut from its parent's as first placed. */}
        <View y={(scrolled() ? 0 : LAYOUT.titleSectionsDrop) - state.offset()} w={CANVAS.width} h={height()} transition={{ y: slide }}>
          <Show when={has('seasons') && made('seasons')}>
            <View y={top('seasons')} {...box('seasons')} alpha={above('seasons') ? 0 : 1} transition={{ alpha: rowFade }}>
              <Seasons seasons={state.seasons()} at={state.seasonAt()} focused={section() === 'seasons'} />
            </View>
            <Show when={made('episodes')}>
            <View y={top('episodes')} {...box('episodes')} alpha={above('episodes') ? 0 : 1} transition={{ alpha: rowFade }}>
              <SectionTitle title="Episodes " note={`· ${seasonName(state.season())} · ${state.episodes().length} episodes`} />
              <Episodes episodes={state.episodes()} at={state.epAt()} focused={section() === 'episodes'} current={state.current()} watching={props.watching} background={title().background} image={props.image} />
            </View>
            </Show>
          </Show>
          <Show when={has('cast') && made('cast')}>
            <View y={top('cast')} {...box('cast')} alpha={above('cast') ? 0 : 1} transition={{ alpha: rowFade }}>
              <SectionTitle title="Cast & crew" />
              <Cast crew={state.crew()} at={state.castAt()} focused={section() === 'cast'} />
            </View>
          </Show>
          <Show when={made('more')}>
          <View y={top('more')} {...box('more')}>
            <View x={SIZE.gutter} y={SIZE.rowTitleMargin} h={SIZE.rowTitleHeight}>
              <Text color={COLOR.text} {...textStyle(TYPE.rowTitle)}>
                More like this
              </Text>
            </View>
            <View y={LAYOUT.rowTitleBlock} w={CANVAS.width} h={LAYOUT.trackHeight}>
              <Strip
                items={state.more()}
                col={state.moreAt()}
                wide={section() === 'more' && state.more()?.length ? state.moreAt() : -1}
                focused={section() === 'more' && !!state.more()?.length}
                step={LAYOUT.tileStep}
                kindChips
                progressOf={props.progressOf}
                image={props.image}
              />
            </View>
          </View>
          </Show>
        </View>
      </View>
    </View>
  );
}
