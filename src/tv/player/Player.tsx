/** @jsxImportSource @solidtv/solid */
// The player's interface on the WebGL screens (the DOM's PlayerScreen, with the same behaviour from
// player-state): the bars over the film, the pause mark, buffering, subtitles, the next-episode card, the
// episodes and the Audio & Subtitles strip. The film itself is the page's (docs/tv-rendering.md, "The
// player"): the canvas is clear wherever nothing here is drawn, and with the bars hidden nothing is.
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, mergeProps, on } from 'solid-js';
import type { Episode } from '../../shared/catalog/catalog';
import type { SheetAnswer, SheetAsk } from '../../shared/host-protocol';
import type { VersionChoice } from '../../shared/play';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Film } from '../../ui/player/film';
import { formatSpeed, formatTime } from '../../ui/player/format';
import { CONTROL_LABEL, NEXT_COUNTDOWN_MS, PLAYER_VERSIONS_SUB, createPlayerState, type PlayerState, type PlayerStateProps } from '../../ui/player/player-state';
import type { SubtitleSize } from '../../ui/player/track-panel-state';
import { entering } from '../enter';
import { useAllKeys } from '../keys';
import { sized } from '../sized';
import { StartArt, StatusLine } from '../starting/Art';
import { STATUS_LINE } from '../starting/layout';
import { lineY, linesOf, normalLineHeight, textStyle } from '../text';
import { Episodes } from '../title/Sections';
import { textWidth } from './drawn';
import { CUE_TYPE, KBD_HEIGHT, barLayout, cueBottom, cueLayout, episodeTextLines, episodesLayout, nextLayout, tint } from './layout';
import { BAR_WIDTH, Bar, BottomShade, Bubble, Card, ControlButton, Kbd, PauseMark, Times, TopBar, createWidth, fade, grow, type Image } from './parts';
import { TrackPanel } from './TrackPanel';

/** The CSS's motion (with what the shared pieces have, parts.tsx): a subtitle moving clear of the bar (300 ms),
 * the countdown's bar (1 s, even). */
const cueMove = { duration: 300, easing: 'ease' };
const countdown = { duration: 1000, easing: 'linear' };
/** The episodes' shade: to 0.96 by 22% of its height. */
const EPISODES_SHADE = { alpha: 0.96, by: 0.22 };
/** The next-episode card's shadow (the CSS: 0 20px 60px rgba(0, 0, 0, 0.6)). */
const NEXT_SHADOW = { color: tint(COLOR.playerShade, 0.6), x: 0, y: 20, blur: 60, spread: 0 };
const cover = { resizeMode: { type: 'cover' } } as const;

export interface PlayerProps extends Omit<PlayerStateProps, 'onVersion'> {
  /** A version picked: with the moment a skip is heading for, when one is settling (the page knows where
   * the film is otherwise). */
  onVersion(choice: VersionChoice, seekingTo: number | undefined): void;
  /** The film the page plays, as the worker hears of it (remote-film.ts). */
  film: Film;
  title: string;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** "S1:E3 · Name" for an episode. */
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  image: Image;
  /** Readies images (images/prepare.ts): the art it opens on loads while still hidden. */
  prepare?: ((srcs: string[]) => void) | undefined;
  /** False while another screen is on top, or the versions' sheet has the remote. */
  enabled(): boolean;
  /** Offers the versions on the page; resolves with the one picked, or nothing when it was closed. */
  ask(sheet: SheetAsk): Promise<SheetAnswer | undefined>;
}

export function Player(props: PlayerProps) {
  const film = props.film;
  const state: PlayerState = createPlayerState(mergeProps(props, { onVersion: (choice: VersionChoice) => props.onVersion(choice, state.target()) }), film);
  // Every key, also one that is no action of the app's: any key brings the bars back.
  useAllKeys(state.key, props.enabled);

  // The versions, offered on the page once found: the choice comes back by its place in the list.
  createEffect(
    on(
      () => (state.panel() === 'versions' ? state.versionOptions() : undefined),
      (options) => {
        if (!options) return;
        const list = options.map((o, k) => {
          const sub = o.off ?? o.sub;
          return { value: k, label: o.label, ...(sub ? { sub } : {}), ...(o.off ? { off: true } : {}), ...(o.detail ? { detail: o.detail } : {}) };
        });
        void props.ask({ title: 'Versions', sub: PLAYER_VERSIONS_SUB, overVideo: true, options: list, current: 0 }).then((answer) => (answer ? state.pickVersion((options[answer.picked as number] as (typeof options)[number]).value) : state.closePanel()));
      },
    ),
  );
  /** What is said at the top: a message, or that the versions are being found. */
  const message = () => state.toast() ?? (state.panel() === 'versions' && !state.versionOptions() ? 'Finding versions…' : undefined);

  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      {/* In place of the film: the title's art until the picture moves, or why it cannot be played. */}
      <Show when={!film.rolling() && !film.error()}>
        <Opening title={props.title} logo={props.logo} subtitle={props.subtitle} backdrop={props.backdrop} image={props.image} prepare={props.prepare} live={state.swarmLine()} />
      </Show>
      <Show when={film.error()}>{(why) => <PlayerError message={why()} />}</Show>
      <Show when={film.rolling() && film.buffering()}>
        <Card spinner title="Buffering…" lines={state.swarmLine() ? [state.swarmLine(), BUFFERING_NOTE] : [BUFFERING_NOTE]} />
      </Show>
      {/* The transition before the alpha it governs: they are applied in this order. */}
      <View w={CANVAS.width} h={CANVAS.height} transition={{ alpha: fade }} alpha={state.overlay() ? 1 : 0}>
        <TopBar title={props.title} logo={props.logo} subtitle={props.subtitle} image={props.image} />
        <Show when={state.paused()}>
          <PauseMark />
        </Show>
        <BottomBar state={state} film={film} versionLabel={props.versionLabel} />
      </View>
      <Show when={state.cue()} keyed>
        {(text) => <Cue text={text} size={state.size()} bottom={cueBottom(state.overlay(), state.panel() === 'av')} />}
      </Show>
      <Show when={state.nextCard() ? state.next() : undefined}>{(next) => <NextCard next={next()} left={state.nextLeft()} backdrop={props.backdrop} image={props.image} />}</Show>
      <Show when={state.panel() === 'av'}>
        <TrackPanel audio={film.audio()} subtitles={film.subtitles()} subtitle={film.subtitle()} offsetMs={film.offsetMs()} size={state.size()} enabled={props.enabled} {...state.tracks} />
      </Show>
      <Show when={state.panel() === 'episodes'}>
        {/* Only open for a series, which says which episode plays. */}
        <EpisodesSheet episodes={state.seasonEpisodes()} at={state.episodeAt()} playing={props.currentEpisode as string} backdrop={props.backdrop} image={props.image} />
      </Show>
      <Show when={message()}>{(text) => <Toast message={text()} />}</Show>
    </View>
  );
}

const BUFFERING_NOTE = 'Keeps playing as soon as enough is here';

/**
 * What stands in the film's place until its picture moves (the DOM's Opening): the art the title started
 * on (the same picture, so nothing changes on screen as the player takes over), saying that playback is
 * starting and, once the engine has said, what the swarm is doing.
 */
function Opening(props: { title: string; logo: string | undefined; subtitle: string | undefined; backdrop: string | undefined; image: Image; prepare: ((srcs: string[]) => void) | undefined; live: string }) {
  return (
    <StartArt title={props.title} logo={props.logo} subtitle={props.subtitle} backdrop={props.backdrop} image={props.image} prepare={props.prepare}>
      {(top) => (
        <>
          <StatusLine top={top()} text="Starting playback…" color={COLOR.text} />
          <Show when={props.live}>
            <StatusLine top={top() + STATUS_LINE + SIZE.startStatusTop} text={props.live} color={COLOR.muted} />
          </Show>
        </>
      )}
    </StartArt>
  );
}

const ERROR_LINE = normalLineHeight(TYPE.message);
const ERROR_TITLE = normalLineHeight(TYPE.errorTitle);
const ERROR_WIDTH = CANVAS.width - 2 * SIZE.errorPadX;

/**
 * Why the film cannot be played (the DOM's PlayerError, the CSS: .player-error): a dark ground over
 * everything, and in its middle a title, the reason (which may take several lines) and what to press.
 */
function PlayerError(props: { message: string }) {
  const [lines, setLines] = createSignal(1);
  /** Each block's top: the column is centred down the screen. */
  const at = createMemo(() => {
    // A column of a flex box: the margins under the title and above each line both count.
    const reason = ERROR_TITLE + SIZE.errorTitleBottom + SIZE.errorLineTop;
    const hint = reason + lines() * ERROR_LINE + SIZE.errorLineTop;
    const top = (CANVAS.height - (hint + ERROR_LINE)) / 2;
    return { title: top, reason: top + reason, hint: top + hint };
  });
  return (
    <>
      <View w={CANVAS.width} h={CANVAS.height} color={COLOR.errorGround} />
      <Text x={SIZE.errorPadX} y={lineY(TYPE.errorTitle, at().title)} color={COLOR.text} {...textStyle(TYPE.errorTitle)}>
        This video can't be played
      </Text>
      <Text
        x={SIZE.errorPadX}
        y={lineY(TYPE.message, at().reason)}
        maxWidth={ERROR_WIDTH}
        color={COLOR.muted}
        {...textStyle(TYPE.message, props.message)}
        onEvent={{ loaded: sized((_w, h) => setLines(linesOf(h, ERROR_LINE))) }}
      >
        {props.message}
      </Text>
      <Text x={SIZE.errorPadX} y={lineY(TYPE.message, at().hint)} color={COLOR.muted} {...textStyle(TYPE.message)}>
        Press Back to return.
      </Text>
    </>
  );
}

/** The bottom bar (the CSS: .ov-bottom): a shade, the engine's line, the bar, the times and the buttons. */
function BottomBar(props: { state: PlayerState; film: Film; versionLabel: string | undefined }) {
  const { state, film } = props;
  const swarm = () => film.swarm().peers !== undefined;
  const at = createMemo(() => barLayout(state.zone() === 'bar', swarm()));
  // The bar grows over a moment and what is above it follows; the engine's line arriving moves it at once.
  const follow = createMemo<{ swarm: boolean; move: typeof grow | false }>(
    (was) => {
      state.zone(); // worked out anew when focus moves to or from the bar, too
      return { swarm: swarm(), move: was.swarm === swarm() && grow };
    },
    { swarm: swarm(), move: grow },
  );
  const left = () => formatTime(Math.max(0, film.duration() - state.shown()));
  /** More than a minute ready ahead reads as good. */
  const ahead = () => ((film.ahead() as number) > 60_000 ? COLOR.good : COLOR.playerSwarm);
  return (
    <>
      <BottomShade top={at().shade} move={follow().move} />
      <Show when={swarm()}>
        {/* The spaces between its parts are margins: a part made of two texts must not be pulled apart. */}
        <View x={SIZE.gutter} y={lineY(TYPE.playerSwarm, at().swarm)} display="flex" transition={{ y: grow }}>
          <Show when={film.ahead() !== undefined}>
            {/* The dot by itself: the atlases do not hold it, and so it is drawn once, not with every second. */}
            <Text color={ahead()} {...textStyle(TYPE.playerSwarm, '●')}>
              ●
            </Text>
            <Text marginRight={SIZE.swarmGap} color={ahead()} {...textStyle(TYPE.playerSwarm)}>
              {` ${formatTime(film.ahead() as number)} downloaded ahead`}
            </Text>
          </Show>
          <Text color={COLOR.playerSwarm} {...textStyle(TYPE.playerSwarm)}>
            {formatSpeed(film.swarm().downloadBps as number)}
          </Text>
          <Text marginLeft={SIZE.swarmGap} color={COLOR.playerSwarm} {...textStyle(TYPE.playerSwarm)}>
            {`${film.swarm().peers} ${film.swarm().peers === 1 ? 'peer' : 'peers'}`}
          </Text>
          <Show when={props.versionLabel}>
            {(label) => (
              <Text marginLeft={SIZE.swarmGap} color={COLOR.playerSwarm} {...textStyle(TYPE.playerSwarm, label())}>
                {label()}
              </Text>
            )}
          </Show>
        </View>
      </Show>

      <Bar y={at().bar} h={at().barHeight} cached={film.cached()} elapsed={state.elapsed()} knob={state.played()} seeking={state.target() !== undefined} />
      <Show when={state.target() !== undefined}>
        {/* It slides with the knob so that it never leaves the bar: hangs right at the start, left at the end. */}
        <Bubble time={formatTime(state.target() as number)} note={note(state.downloaded(state.target() as number))} place={(w) => SIZE.gutter + (state.played() / 100) * (BAR_WIDTH - w)} />
      </Show>
      <Times top={at().times} at={formatTime(state.shown())} left={left()} />
      <View x={SIZE.gutter} y={at().controls} display="flex" gap={SIZE.buttonsGap}>
        <For each={state.controls()}>{(c, i) => <ControlButton label={CONTROL_LABEL[c]} small={c === 'versions' && state.quality() ? `· ${state.quality()}` : undefined} on={state.zone() === 'controls' && state.control() === i()} />}</For>
      </View>
    </>
  );
}

const NOTE = { ready: 'Downloaded · plays instantly', wait: 'Not downloaded yet · starts in a moment' } as const;

/** Under the time in a skip's bubble, for a film that downloads: whether that moment is there already. */
const note = (downloaded: boolean | undefined) => (downloaded === undefined ? undefined : downloaded ? { text: NOTE.ready, color: COLOR.good } : { text: NOTE.wait, color: COLOR.warn });

/** A subtitle (the CSS: .cue): its lines centred on a dark ground as wide as the longest of them. */
function Cue(props: { text: string; size: SubtitleSize; bottom: number }) {
  const lines = props.text.split('\n');
  const type = () => CUE_TYPE[props.size];
  const each = lines.map((line) => createWidth(type, () => line));
  const w = () => Math.max(...each.map((line) => line.width())) + 2 * SIZE.cuePadX;
  const at = createMemo(() => cueLayout(props.size, lines.length, props.bottom));
  return (
    <View x={Math.round((CANVAS.width - w()) / 2)} y={at().top} w={w()} h={at().height} color={COLOR.cueGround} borderRadius={SIZE.cueRadius} transition={{ y: cueMove }}>
      <For each={lines}>
        {(line, k) => (
          <Text x={w() / 2} mountX={0.5} y={lineY(type(), SIZE.cuePadY + k() * at().line)} color={COLOR.text} {...textStyle(type(), line)} onEvent={{ loaded: (each[k()] as (typeof each)[number]).loaded }}>
            {line}
          </Text>
        )}
      </For>
    </View>
  );
}

/** The next episode, counting down near the end of this one (the CSS: .next-card). */
function NextCard(props: { next: Episode; left: number; backdrop: string | undefined; image: Image }) {
  const [nameLines, setNameLines] = createSignal(1);
  const at = createMemo(() => nextLayout(nameLines()));
  const inner = SIZE.nextWidth - 2 * SIZE.nextPadX;
  const name = () => `S${props.next.season}:E${props.next.episode} · ${props.next.name}`;
  const still = () => props.next.thumbnail ?? props.backdrop;
  /** In a line as tall as a key's name, on that name's baseline. */
  const words = (text: string) => (
    <Text marginTop={lineY(TYPE.note, 0)} color={COLOR.muted} {...textStyle(TYPE.note)}>
      {text}
    </Text>
  );
  return (
    <View x={at().x} y={at().top}>
      <View {...entering({ x: 80 }, 300)}>
        <View w={SIZE.nextWidth} h={at().height} color={COLOR.nextGround} borderRadius={SIZE.nextRadius} shadow={NEXT_SHADOW} />
        <Show when={still()}>
          {(src) => <View w={SIZE.nextWidth} h={SIZE.nextImageHeight} src={props.image(src(), { fit: [2 * SIZE.nextWidth, 2 * SIZE.nextImageHeight] })} textureOptions={cover} borderRadius={[SIZE.nextRadius, SIZE.nextRadius, 0, 0]} />}
        </Show>
        <Text x={SIZE.nextPadX} y={lineY(TYPE.nextLabel, at().label)} color={COLOR.muted} {...textStyle(TYPE.nextLabel)}>
          {`Next episode in ${Math.ceil(props.left / 1000)} s`}
        </Text>
        <Text
          x={SIZE.nextPadX}
          y={lineY(TYPE.nextName, at().name)}
          maxWidth={inner}
          color={COLOR.text}
          {...textStyle(TYPE.nextName, name())}
          onEvent={{ loaded: sized((_w, h) => setNameLines(Math.max(1, Math.round(h / normalLineHeight(TYPE.nextName))))) }}
        >
          {name()}
        </Text>
        <View x={SIZE.nextPadX} y={at().bar} w={inner} h={SIZE.progressBarHeight} color={COLOR.progressTrack} borderRadius={SIZE.progressBarHeight / 2}>
          <View w={(inner * (NEXT_COUNTDOWN_MS - props.left)) / NEXT_COUNTDOWN_MS} h={SIZE.progressBarHeight} color={COLOR.accent} borderRadius={SIZE.progressBarHeight / 2} transition={{ w: countdown }} />
        </View>
        <View x={at().keysX} y={at().keys} h={KBD_HEIGHT} display="flex" alignItems="flexStart">
          <Kbd name="OK" />
          {words(' play now · ')}
          <Kbd name="Back" />
          {words(' stay')}
        </View>
      </View>
    </View>
  );
}

/** A message at the top (the CSS: .toast). It rises into place centred; the page's own starts its rise
 * from the middle of the screen and jumps to its place after (its keyframes replace its centring). */
function Toast(props: { message: string }) {
  const text = createWidth(() => TYPE.toast, () => props.message);
  const w = () => text.width() + 2 * SIZE.toastPadX;
  return (
    <View x={Math.round((CANVAS.width - w()) / 2)} y={SIZE.toastTop}>
      <View {...entering({ y: 12 }, 250)}>
        <View w={w()} h={normalLineHeight(TYPE.toast) + 2 * SIZE.toastPadY} color={COLOR.bubble} borderRadius={SIZE.toastRadius} />
        <Text x={SIZE.toastPadX} y={lineY(TYPE.toast, SIZE.toastPadY)} color={COLOR.text} {...textStyle(TYPE.toast, props.message)} onEvent={{ loaded: text.loaded }}>
          {props.message}
        </Text>
      </View>
    </View>
  );
}

/** The season's episodes, in a sheet from the foot (the CSS: .bottom-sheet): Left and Right move, OK plays. */
function EpisodesSheet(props: { episodes: Episode[]; at: number; playing: string; backdrop: string | undefined; image: Image }) {
  // As tall as its tallest episode: the first whose text takes two lines settles it.
  const lines = createMemo(() => {
    let most = 0;
    for (const episode of props.episodes) {
      most = Math.max(most, episodeTextLines(episode.overview, (text) => textWidth(TYPE.episodeText, text)));
      if (most === 2) break;
    }
    return most;
  });
  const at = createMemo(() => episodesLayout(lines()));
  return (
    <View {...entering({ y: 12 }, 260)}>
      <View y={at().top} w={CANVAS.width} h={at().height * EPISODES_SHADE.by} colorTop={tint(COLOR.sheetShade, 0)} colorBottom={tint(COLOR.sheetShade, EPISODES_SHADE.alpha)} />
      <View y={at().top + at().height * EPISODES_SHADE.by} w={CANVAS.width} h={at().height * (1 - EPISODES_SHADE.by)} color={tint(COLOR.sheetShade, EPISODES_SHADE.alpha)} />
      <Text x={SIZE.gutter} y={lineY(TYPE.rowTitle, at().title)} color={COLOR.text} {...textStyle(TYPE.rowTitle)}>
        {`Season ${(props.episodes[0] as Episode).season}`}
      </Text>
      <Episodes episodes={props.episodes} at={props.at} focused current={undefined} watching={undefined} background={props.backdrop} image={props.image} top={at().strip} playing={props.playing} />
    </View>
  );
}
