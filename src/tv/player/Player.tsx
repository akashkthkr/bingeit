/** @jsxImportSource @solidtv/solid */
// The player's interface on the WebGL screens (the DOM's PlayerScreen, with the same behaviour from
// player-state): the bars over the film, the pause mark, buffering, subtitles, the next-episode card, the
// episodes and the Audio & Subtitles strip. The film itself is the page's (docs/tv-rendering.md, "The
// player"): the canvas is clear wherever nothing here is drawn, and with the bars hidden nothing is.
import { For, Index, Show, Text, View, renderer, type ElementNode } from '@solidtv/solid';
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
import type { Hint } from '../images/hint';
import { useAllKeys } from '../keys';
import { sized } from '../sized';
import { lineY, normalLineHeight, textStyle, type TypeToken } from '../text';
import { logoBox } from '../title/layout';
import { Episodes } from '../title/Sections';
import { SPINNER, pauseMark, spinner, textWidth } from './drawn';
import { CUE_TYPE, KBD_HEIGHT, barLayout, bubbleLayout, bufferingLayout, cueBottom, cueLayout, episodeTextLines, episodesLayout, nextLayout, tint } from './layout';
import { TrackPanel } from './TrackPanel';

/** The CSS's motion: the bars fading (300 ms), the bar growing when focus is on it (150), a subtitle moving
 * clear of the bar (300), a button growing (120), the countdown's bar (1 s, even), the spinner's turn (900). */
const fade = { duration: 300, easing: 'ease' };
const grow = { duration: 150, easing: 'ease' };
const cueMove = { duration: 300, easing: 'ease' };
const press = { duration: 120, easing: 'ease' };
const countdown = { duration: 1000, easing: 'linear' };
const SPIN_MS = 900;
const BUTTON_GROW = 1.05;
/** The smaller words in a button are fainter (the CSS: opacity 0.8). */
const SMALL_ALPHA = 0.8;
/** The shades: the top bar's from 0.75 to clear; the bottom bar's to 0.85 by 45% of its height; the
 * episodes' to 0.96 by 22% of theirs. */
const TOP_SHADE = 0.75;
const BOTTOM_SHADE = { alpha: 0.85, by: 0.45 };
const EPISODES_SHADE = { alpha: 0.96, by: 0.22 };
/** The pause mark's centre, down the screen (the CSS: top 46%). */
const PAUSE_AT = 0.46;
/** The next-episode card's shadow (the CSS: 0 20px 60px rgba(0, 0, 0, 0.6)). */
const NEXT_SHADOW = { color: tint(COLOR.playerShade, 0.6), x: 0, y: 20, blur: 60, spread: 0 };
const BAR_WIDTH = CANVAS.width - 2 * SIZE.gutter;
const RING = SIZE.knobSize + 2 * SIZE.knobRing;
const cover = { resizeMode: { type: 'cover' } } as const;

type Image = (url: string, hint?: Hint) => string;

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
  /** False while another screen is on top, or the versions' sheet has the remote. */
  enabled(): boolean;
  /** Offers the versions on the page; resolves with the one picked, or nothing when it was closed. */
  ask(sheet: SheetAsk): Promise<SheetAnswer | undefined>;
}

/** A text's width once drawn; until then (and whenever the text has changed since) as a canvas measures it. */
function createWidth(type: () => TypeToken, text: () => string) {
  const [drawn, setDrawn] = createSignal<{ of: string; w: number } | undefined>(undefined);
  const key = () => `${type().size} ${text()}`;
  const width = createMemo(() => (drawn()?.of === key() ? (drawn() as { w: number }).w : textWidth(type(), text())));
  return {
    width,
    loaded: sized((w) => setDrawn({ of: key(), w })),
  };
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
  const mark = renderer.createTexture('ImageTexture', { src: pauseMark }) as never;
  /** What is said at the top: a message, or that the versions are being found. */
  const message = () => state.toast() ?? (state.panel() === 'versions' && !state.versionOptions() ? 'Finding versions…' : undefined);

  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      <Show when={film.rolling() && film.buffering()}>
        <Buffering live={state.swarmLine()} />
      </Show>
      {/* The transition before the alpha it governs: they are applied in this order. */}
      <View w={CANVAS.width} h={CANVAS.height} transition={{ alpha: fade }} alpha={state.overlay() ? 1 : 0}>
        <TopBar title={props.title} logo={props.logo} subtitle={props.subtitle} image={props.image} />
        <Show when={state.paused()}>
          <View x={(CANVAS.width - SIZE.pauseSize) / 2} y={Math.round(CANVAS.height * PAUSE_AT - SIZE.pauseSize / 2)} w={SIZE.pauseSize} h={SIZE.pauseSize} color={COLOR.pauseGround} borderRadius={SIZE.pauseSize / 2}>
            <View x={(SIZE.pauseSize - SIZE.pauseIcon) / 2} y={(SIZE.pauseSize - SIZE.pauseIcon) / 2} w={SIZE.pauseIcon} h={SIZE.pauseIcon} color={COLOR.knob} texture={mark} />
          </View>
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

/** The top bar (the CSS: .ov-top): a shade, the title's logo or name, and the episode's line under it. */
function TopBar(props: { title: string; logo: string | undefined; subtitle: string | undefined; image: Image }) {
  // How tall the logo is once loaded, as the page lays it out; a name's line is known at once.
  const [logoHeight, setLogoHeight] = createSignal<number | undefined>(undefined);
  const head = () => (props.logo ? logoHeight() : normalLineHeight(TYPE.compactName));
  return (
    <>
      <View w={CANVAS.width} h={SIZE.playerTopHeight} colorTop={tint(COLOR.playerShade, TOP_SHADE)} colorBottom={tint(COLOR.playerShade, 0)} />
      <Show
        when={props.logo}
        fallback={
          <Text x={SIZE.gutter} y={lineY(TYPE.compactName, SIZE.playerTopPad)} color={COLOR.text} {...textStyle(TYPE.compactName, props.title)}>
            {props.title}
          </Text>
        }
      >
        {(logo) => (
          // Decoded to fit its box, and drawn at its own size from the box's top left, as the page does.
          <View
            x={SIZE.gutter}
            y={SIZE.playerTopPad}
            w={SIZE.playerLogoMaxWidth}
            h={SIZE.playerLogoMaxHeight}
            src={props.image(logo(), { fit: [SIZE.playerLogoMaxWidth, SIZE.playerLogoMaxHeight] })}
            textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 0 } }}
            onEvent={{ loaded: sized((_w, h) => setLogoHeight(logoBox(h, SIZE.playerLogoMaxHeight))) }}
          />
        )}
      </Show>
      <Show when={head() !== undefined && props.subtitle}>
        {(line) => (
          <Text x={SIZE.gutter} y={lineY(TYPE.playerEpisode, SIZE.playerTopPad + (head() as number) + SIZE.playerEpisodeTop)} color={COLOR.playerText} {...textStyle(TYPE.playerEpisode, line())}>
            {line()}
          </Text>
        )}
      </Show>
    </>
  );
}

/** A text centred in a button under the bar, on the pixel row the page draws it on. */
const inButton = (type: TypeToken) => lineY(type, (SIZE.controlHeight - normalLineHeight(type)) / 2);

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
  const sheet = () => CANVAS.height - at().shade;
  const knob = () => Math.round((state.played() / 100) * BAR_WIDTH);
  const left = () => formatTime(Math.max(0, film.duration() - state.shown()));
  /** More than a minute ready ahead reads as good. */
  const ahead = () => ((film.ahead() as number) > 60_000 ? COLOR.good : COLOR.playerSwarm);
  return (
    <>
      {/* The transition before the place it governs: they are applied in this order. */}
      <View transition={{ y: follow().move, h: follow().move }} y={at().shade} w={CANVAS.width} h={sheet() * BOTTOM_SHADE.by} colorTop={tint(COLOR.playerShade, 0)} colorBottom={tint(COLOR.playerShade, BOTTOM_SHADE.alpha)} />
      <View transition={{ y: follow().move, h: follow().move }} y={at().shade + sheet() * BOTTOM_SHADE.by} w={CANVAS.width} h={sheet() * (1 - BOTTOM_SHADE.by)} color={tint(COLOR.playerShade, BOTTOM_SHADE.alpha)} />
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

      <View x={SIZE.gutter} y={at().bar} w={BAR_WIDTH} h={at().barHeight} color={COLOR.barTrack} borderRadius={SIZE.barRadius} transition={{ y: grow, h: grow }}>
        {/* By their place in the list: the engine sends the parts anew every second. */}
        <Index each={film.cached()}>{(part) => <View x={part()[0] * BAR_WIDTH} w={(part()[1] - part()[0]) * BAR_WIDTH} h={at().barHeight} color={COLOR.barCached} borderRadius={SIZE.barRadius} transition={{ h: grow }} />}</Index>
        <View w={(state.elapsed() / 100) * BAR_WIDTH} h={at().barHeight} color={COLOR.accent} borderRadius={SIZE.barRadius} transition={{ h: grow }} />
        <Show
          when={state.target() === undefined}
          fallback={<View x={knob() - SIZE.ghostWidth / 2} y={-SIZE.ghostOutset} w={SIZE.ghostWidth} h={at().barHeight + 2 * SIZE.ghostOutset} color={COLOR.knob} transition={{ h: grow }} />}
        >
          {/* The knob, and the ring around it (the CSS: a 6 unit shadow that does not spread). */}
          <View x={knob() - RING / 2} y={(at().barHeight - RING) / 2} w={RING} h={RING} color={COLOR.knobRing} borderRadius={RING / 2} transition={{ y: grow }}>
            <View x={SIZE.knobRing} y={SIZE.knobRing} w={SIZE.knobSize} h={SIZE.knobSize} color={COLOR.knob} borderRadius={SIZE.knobSize / 2} />
          </View>
        </Show>
      </View>
      <Show when={state.target() !== undefined}>
        <Bubble at={state.target() as number} played={state.played()} downloaded={state.downloaded(state.target() as number)} />
      </Show>

      <Text x={SIZE.gutter} y={lineY(TYPE.playerTime, at().times)} color={COLOR.playerText} {...textStyle(TYPE.playerTime)}>
        {formatTime(state.shown())}
      </Text>
      {/* What is left, against the right gutter. Its minus by itself: the atlases do not hold it, and so it
          is drawn once, not with every second. */}
      <View x={CANVAS.width - SIZE.gutter} mountX={1} y={lineY(TYPE.playerTime, at().times)} display="flex">
        <Text color={COLOR.playerText} {...textStyle(TYPE.playerTime, '−')}>
          −
        </Text>
        <Text color={COLOR.playerText} {...textStyle(TYPE.playerTime)}>
          {left()}
        </Text>
      </View>

      <View x={SIZE.gutter} y={at().controls} display="flex" gap={SIZE.buttonsGap}>
        <For each={state.controls()}>
          {(c, i) => {
            const on = () => state.zone() === 'controls' && state.control() === i();
            const ink = () => (on() ? COLOR.onLight : COLOR.text);
            const small = () => (c === 'versions' && state.quality() ? `· ${state.quality()}` : undefined);
            return (
              <View display="flex" alignItems="flexStart" gap={SIZE.buttonGap} h={SIZE.controlHeight} color={on() ? COLOR.text : COLOR.control} borderRadius={SIZE.buttonRadius} scale={on() ? BUTTON_GROW : 1} transition={{ scale: press }}>
                <Text marginLeft={SIZE.controlPad} marginRight={small() ? 0 : SIZE.controlPad} marginTop={inButton(TYPE.control)} color={ink()} {...textStyle(TYPE.control)}>
                  {CONTROL_LABEL[c]}
                </Text>
                <Show when={small()}>
                  {(words) => (
                    <Text marginRight={SIZE.controlPad} marginTop={inButton(TYPE.buttonSmall)} color={ink()} alpha={SMALL_ALPHA} {...textStyle(TYPE.buttonSmall, words())}>
                      {words()}
                    </Text>
                  )}
                </Show>
              </View>
            );
          }}
        </For>
      </View>
    </>
  );
}

const NOTE = { ready: 'Downloaded · plays instantly', wait: 'Not downloaded yet · starts in a moment' } as const;

/** The bubble over a skip's target (the CSS: .bubble): the time and, for a film that downloads, whether that
 * moment is there already. It slides with the knob so that it never leaves the bar. */
function Bubble(props: { at: number; played: number; downloaded: boolean | undefined }) {
  const time = createWidth(() => TYPE.scrubTime, () => formatTime(props.at));
  const note = () => (props.downloaded === undefined ? undefined : props.downloaded ? NOTE.ready : NOTE.wait);
  const noted = createWidth(() => TYPE.scrubNote, () => note() ?? '');
  const at = createMemo(() => bubbleLayout(note() !== undefined));
  const w = () => Math.max(time.width(), noted.width()) + 2 * SIZE.bubblePadX;
  return (
    <View x={Math.round(SIZE.gutter + (props.played / 100) * (BAR_WIDTH - w()))} y={at().top} w={w()} h={at().height} color={COLOR.bubble} borderRadius={SIZE.bubbleRadius}>
      <Text x={w() / 2} mountX={0.5} y={lineY(TYPE.scrubTime, at().time) - at().top} color={COLOR.text} {...textStyle(TYPE.scrubTime)} onEvent={{ loaded: time.loaded }}>
        {formatTime(props.at)}
      </Text>
      <Show when={note()}>
        {(words) => (
          <Text x={w() / 2} mountX={0.5} y={lineY(TYPE.scrubNote, at().note) - at().top} color={props.downloaded ? COLOR.good : COLOR.warn} {...textStyle(TYPE.scrubNote)} onEvent={{ loaded: noted.loaded }}>
            {words()}
          </Text>
        )}
      </Show>
    </View>
  );
}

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

/** A key's name in a line of text (the CSS: .kbd). */
function Kbd(props: { name: string }) {
  return (
    <View display="flex" alignItems="flexStart" h={KBD_HEIGHT} minWidth={SIZE.kbdMinWidth} color={COLOR.surface2} borderRadius={SIZE.kbdRadius}>
      <Text marginLeft={SIZE.kbdPadX} marginRight={SIZE.kbdPadX} marginTop={lineY(TYPE.kbd, SIZE.kbdPadY)} color={COLOR.text} {...textStyle(TYPE.kbd)}>
        {props.name}
      </Text>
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

/** While the film waits for more of itself (the CSS: .buffering): a card in the middle of the picture. */
function Buffering(props: { live: string }) {
  const at = createMemo(() => bufferingLayout(props.live !== ''));
  // Centred by a transform on the page, so possibly between pixel rows: drawn as one piece on the nearest.
  const top = () => Math.round(at().top);
  const line = (y: () => number, text: () => string) => (
    <Text x={at().w / 2} mountX={0.5} y={lineY(TYPE.playerSwarm, y() - at().top)} color={COLOR.muted} {...textStyle(TYPE.playerSwarm, text())}>
      {text()}
    </Text>
  );
  const turn = (node: ElementNode) => void node.animate({ rotation: 2 * Math.PI }, { duration: SPIN_MS, easing: 'linear', loop: true }).start();
  return (
    <View x={at().x} y={top()} w={at().w} h={at().height} color={COLOR.bufferingGround} borderRadius={SIZE.bufferingRadius}>
      <View x={(at().w - SPINNER) / 2} y={at().spinner - at().top} w={SPINNER} h={SPINNER} color={COLOR.knob} texture={renderer.createTexture('ImageTexture', { src: spinner }) as never} onCreate={turn} />
      <Text x={at().w / 2} mountX={0.5} y={lineY(TYPE.rowTitle, at().title - at().top)} color={COLOR.text} {...textStyle(TYPE.rowTitle)}>
        Buffering…
      </Text>
      <Show when={props.live}>{line(() => at().live, () => props.live)}</Show>
      {line(() => at().note, () => 'Keeps playing as soon as enough is here')}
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
