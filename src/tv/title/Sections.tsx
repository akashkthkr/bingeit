/** @jsxImportSource @solidtv/solid */
// A title page's sections under its info (the DOM's .sections): the season chips, the episodes of the
// season picked, cast and crew. More like this is a row of tiles like any other (home/Strip.tsx).
import { drawnSource } from '../picture';
import { For, Show, Text, View, renderer, type ElementNode } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import type { Episode } from '../../shared/catalog/catalog';
import { EASE, SLIDE_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { progressOf } from '../../ui/history/progress';
import { seasonName, watched, type Person } from '../../ui/title/model';
import { faceColour, initials } from '../../ui/title/faces';
import type { TitleState } from '../../ui/title/title-state';
import { chipColors } from '../browse/Chips';
import type { Hint } from '../images/hint';
import { ascent, lineY, normalLineHeight, textStyle, twoLines } from '../text';
import { episodeNumber } from './drawn';

const slide = { duration: SLIDE_MS, easing: EASE };
const cover = { resizeMode: { type: 'cover' } } as const;

/** A section's title (the CSS: an h3 with its own margins), and the muted words after it. */
export function SectionTitle(props: { title: string; note?: string | undefined }) {
  return (
    <View x={SIZE.gutter} y={lineY(TYPE.rowTitle, SIZE.sectionTitleMargin)} display="flex">
      <Text color={COLOR.text} {...textStyle(TYPE.rowTitle, props.title)}>
        {props.title}
      </Text>
      <Show when={props.note}>
        {(note) => (
          // On the title's baseline, a space after it (the title's own space).
          <Text y={ascent(TYPE.rowTitle) - ascent(TYPE.rowNote)} color={COLOR.muted} {...textStyle(TYPE.rowNote, note())}>
            {note()}
          </Text>
        )}
      </Show>
    </View>
  );
}

const CHIP_HEIGHT = SIZE.filterChipHeight + 2 * SIZE.filterChipBorder;
const CHIP_EDGE = SIZE.filterChipPad + SIZE.filterChipBorder;
/** The season chips may run this wide before they slide. */
const SEASONS_ROOM = CANVAS.width - 2 * SIZE.gutter;

/** How far the chips slide left so the focused one is in view, from each chip's right edge. */
export const seasonsShift = (edges: number[], at: number): number => Math.max(0, (edges[at] ?? 0) - SEASONS_ROOM);

/** One chip per season: the season shown is in the accent, the focused one white. */
export function Seasons(props: { seasons: number[]; at: number; focused: boolean }) {
  const [edges, setEdges] = createSignal<number[]>([]);
  const laidOut = (node: ElementNode) => {
    const next = (node.children as ElementNode[]).map((chip) => chip.x + (chip.w as number));
    if (next.join() !== edges().join()) setEdges(next);
    return false;
  };
  return (
    <View x={SIZE.gutter - seasonsShift(edges(), props.at)} y={SIZE.seasonsPad} display="flex" gap={SIZE.seasonsGap} onLayout={laidOut} transition={{ x: slide }}>
      <For each={props.seasons}>
        {(n, i) => {
          const colors = () => chipColors(props.focused && props.at === i(), props.at === i());
          return (
            <View display="flex" alignItems="flexStart" h={CHIP_HEIGHT} color={colors().ground} border={{ width: SIZE.filterChipBorder, color: colors().border, align: 'inside' }} borderRadius={CHIP_HEIGHT / 2}>
              <Text marginTop={Math.round((CHIP_HEIGHT - normalLineHeight(TYPE.filterChip)) / 2)} marginLeft={CHIP_EDGE} marginRight={CHIP_EDGE} color={colors().text} {...textStyle(TYPE.filterChip, seasonName(n))}>
                {seasonName(n)}
              </Text>
            </View>
          );
        }}
      </For>
    </View>
  );
}

/** Episodes drawn around the focused one: a season may have hundreds. */
const BEFORE = 3;
const AFTER = 7;
const STILL = { w: SIZE.episodeWidth, h: SIZE.episodeStillHeight };
const NAME_TOP = STILL.h + SIZE.episodeNameTop;
const TEXT_TOP = NAME_TOP + normalLineHeight(TYPE.episodeName) + SIZE.episodeNameBottom;
const WATCHED_HEIGHT = normalLineHeight(TYPE.watched) + 2 * SIZE.watchedPadY;
const BAR = { w: STILL.w - 2 * SIZE.episodeBarInset, h: SIZE.progressBarHeight };

export interface EpisodesProps {
  episodes: Episode[];
  at: number;
  focused: boolean;
  /** The episode being watched, and how far in. */
  current: { season: number; episode: number } | undefined;
  watching: { playKey: string; positionMs: number; durationMs: number } | undefined;
  /** Shown for an episode without a still of its own. */
  background: string | undefined;
  image(url: string, hint?: Hint): string;
  /** Where the strip starts in what holds it, when not under a section's title: it may lie between pixel
   * rows (the player's sheet), and the stills then sit on the nearest row, each text on the row the page
   * draws it on. */
  top?: number | undefined;
  /** The player's strip: the episode playing says so, and none is marked as watched. */
  playing?: string | undefined;
}

export function Episodes(props: EpisodesProps) {
  // Each episode with its place, made once per list: the ones drawn stay the same nodes as focus moves.
  const placed = createMemo(() => props.episodes.map((episode, i) => ({ episode, i })));
  const near = createMemo(() => placed().slice(Math.max(0, props.at - BEFORE), props.at + AFTER));
  const top = () => props.top ?? LAYOUT.sectionContentTop;
  const y = () => Math.round(top());
  /** What an episode's two lines of text need to fall on the page's rows, from where the strip starts. */
  const text = createMemo(() => twoLines(TYPE.episodeText, top() + TEXT_TOP));
  return (
    <View x={SIZE.gutter - Math.max(0, props.at - 1) * LAYOUT.episodeStep} y={y()} w={Math.max(1, props.episodes.length) * LAYOUT.episodeStep} h={SIZE.episodesHeight} transition={{ x: slide }}>
      <For each={near()}>
        {({ episode: e, i }) => {
          const now = () => !!props.current && props.current.season === e.season && props.current.episode === e.episode;
          const number = episodeNumber(e.episode);
          const still = () => e.thumbnail ?? props.background;
          return (
            <View x={i * LAYOUT.episodeStep}>
              <View w={STILL.w} h={STILL.h} color={COLOR.surface} borderRadius={SIZE.episodeRadius} />
              <Show when={still()}>{(src) => <View w={STILL.w} h={STILL.h} src={props.image(src(), { fit: [2 * STILL.w, 2 * STILL.h] })} textureOptions={cover} borderRadius={SIZE.episodeRadius} />}</Show>
              <View x={number.x} y={number.y} w={number.w} h={number.h} color={0xffffffff} texture={renderer.createTexture('ImageTexture', { src: drawnSource(number.src) }) as never} />
              <Show when={props.playing === undefined ? watched(e, props.current) : props.playing === e.id}>
                <View x={STILL.w - SIZE.watchedInset} y={SIZE.watchedInset} mountX={1} display="flex" alignItems="flexStart" h={WATCHED_HEIGHT} color={COLOR.chipGround} borderRadius={SIZE.badgeRadius}>
                  <Text marginTop={SIZE.watchedPadY} marginLeft={SIZE.watchedPadX} marginRight={SIZE.watchedPadX} color={props.playing === undefined ? COLOR.good : COLOR.accent} {...textStyle(TYPE.watched)}>
                    {props.playing === undefined ? '✓ WATCHED' : 'PLAYING'}
                  </Text>
                </View>
              </Show>
              <Show when={now() && props.watching}>
                {(w) => (
                  <View x={SIZE.episodeBarInset} y={STILL.h - SIZE.episodeBarInset - BAR.h} w={BAR.w} h={BAR.h} color={COLOR.progressTrack} borderRadius={BAR.h / 2}>
                    <View w={(BAR.w * Math.round(progressOf(w()).fraction * 100)) / 100} h={BAR.h} color={COLOR.accent} borderRadius={BAR.h / 2} />
                  </View>
                )}
              </Show>
              <Show when={props.focused && props.at === i}>
                <View
                  x={-SIZE.episodeRing}
                  y={-SIZE.episodeRing}
                  w={STILL.w + 2 * SIZE.episodeRing}
                  h={STILL.h + 2 * SIZE.episodeRing}
                  color={0}
                  border={{ width: SIZE.episodeRing, color: COLOR.text, align: 'inside' }}
                  borderRadius={SIZE.episodeRadius + SIZE.episodeRing}
                />
              </Show>
              <Text y={lineY(TYPE.episodeName, top() + NAME_TOP) - y()} maxWidth={STILL.w} maxLines={1} overflowSuffix="…" wordBreak="break-all" color={COLOR.text} {...textStyle(TYPE.episodeName, e.name)}>
                {e.name}
              </Text>
              <Show when={e.overview}>
                {(overview) => (
                  <Text y={top() + TEXT_TOP + text().dy - y()} maxWidth={STILL.w} maxLines={2} overflowSuffix="…" color={COLOR.muted} {...textStyle(TYPE.episodeText, overview())} lineHeight={text().lineHeight}>
                    {overview()}
                  </Text>
                )}
              </Show>
            </View>
          );
        }}
      </For>
    </View>
  );
}

/** A focused person's circle grows a little, inside a ring (the CSS: scale 1.05, a 5 unit shadow). */
const FACE_GROW = 1.05;
const FACE = SIZE.faceSize;
const NAMES_TOP = SIZE.faceTop + FACE + SIZE.faceBottom;
/** "#5b3fd1" as the renderer's colour. */
export const rgba = (hex: string): number => Number.parseInt(`${hex.slice(1)}ff`, 16);

export function Cast(props: { crew: Person[]; at: number; focused: boolean }) {
  return (
    <View x={SIZE.gutter - Math.max(0, props.at - SIZE.personsBeforeScroll) * LAYOUT.personStep} y={LAYOUT.sectionContentTop} w={Math.max(1, props.crew.length) * LAYOUT.personStep} h={SIZE.castHeight} transition={{ x: slide }}>
      <For each={props.crew}>
        {(person, i) => {
          const on = () => props.focused && props.at === i();
          return (
            <View x={i() * LAYOUT.personStep} w={SIZE.personWidth}>
              <View x={(SIZE.personWidth - FACE) / 2} y={SIZE.faceTop} w={FACE} h={FACE} color={rgba(faceColour(person.name))} borderRadius={FACE / 2} scale={on() ? FACE_GROW : 1}>
                <Show when={on()}>
                  <View
                    x={-SIZE.faceRing}
                    y={-SIZE.faceRing}
                    w={FACE + 2 * SIZE.faceRing}
                    h={FACE + 2 * SIZE.faceRing}
                    color={0}
                    border={{ width: SIZE.faceRing, color: COLOR.text, align: 'inside' }}
                    borderRadius={FACE / 2 + SIZE.faceRing}
                  />
                </Show>
                <Text x={FACE / 2} mountX={0.5} y={lineY(TYPE.face, (FACE - normalLineHeight(TYPE.face)) / 2)} color={COLOR.onFace} {...textStyle(TYPE.face, initials(person.name))}>
                  {initials(person.name)}
                </Text>
              </View>
              {/* Centred under the circle; a long name wraps, and the role follows it. */}
              <View y={NAMES_TOP} w={SIZE.personWidth} display="flex" flexDirection="column">
                <Text w={SIZE.personWidth} contain="width" textAlign="center" color={COLOR.text} {...textStyle(TYPE.personName, person.name)}>
                  {person.name}
                </Text>
                <Text w={SIZE.personWidth} contain="width" textAlign="center" color={COLOR.muted} {...textStyle(TYPE.personRole)}>
                  {person.role}
                </Text>
              </View>
            </View>
          );
        }}
      </For>
    </View>
  );
}
