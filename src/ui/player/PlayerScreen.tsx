import { For, Show, mergeProps, onCleanup, onMount } from 'solid-js';
import type { Episode } from '../../shared/catalog/catalog';
import { Img } from '../browse/meta';
import { LAYOUT, u } from '../design/tokens';
import { actionFor } from '../remote/keys';
import { Sheet } from '../shell/Sheet';
import type { VersionChoice } from '../title/model';
import { createFilm, type FilmProps } from './film';
import { formatSpeed, formatTime } from './format';
import { Opening, PlayerError } from './Opening';
import { CONTROL_LABEL, NEXT_COUNTDOWN_MS, PLAYER_VERSIONS_SUB, createPlayerState, type PlayerStateProps } from './player-state';
import { TrackPanel } from './TrackPanel';

export { NEXT_LEAD_MS } from './film';
export { NEXT_COUNTDOWN_MS } from './player-state';

export interface PlayerScreenProps extends FilmProps, Omit<PlayerStateProps, 'downloads'> {
  title: string;
  backdrop?: string | undefined;
  subtitle?: string | undefined;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The player as the page draws it: the film (film.ts) and the interface over it (player-state.ts). */
export function PlayerScreen(props: PlayerScreenProps) {
  const film = createFilm(props);
  // Only a torrent downloads: a free copy streams from its site, and has no engine status.
  const state = createPlayerState(
    mergeProps(props, {
      get downloads() {
        return !!props.status;
      },
    }),
    film,
  );
  const { target, shown, played, zone, control, controls, quality, panel, seasonEpisodes, episodeAt, next, nextCard, nextLeft, toast, size } = state;
  const { rolling, buffering, error, duration, swarm: live, cached, ahead } = film;
  // Every key, also one that is no action of the app's: any key brings the bar back.
  const onKey = (event: KeyboardEvent) => state.key(actionFor(event));
  onMount(() => document.addEventListener('keydown', onKey));
  onCleanup(() => document.removeEventListener('keydown', onKey));
  const liveLine = state.swarmLine;
  const shownCue = state.cue;

  return (
    <div class="player" classList={{ 'av-open': panel() === 'av' }}>
      <Show when={!rolling() && !error()}>
        <Opening title={props.title} logo={props.logo} subtitle={props.subtitle} backdrop={props.backdrop} live={liveLine()} />
      </Show>
      <Show when={rolling() && buffering()}>
        <div class="buffering" role="status">
          <div class="spinner" aria-hidden="true" />
          <b data-testid="loading-label">Buffering…</b>
          <p data-testid="loading-stats">{liveLine()}</p>
          <p>Keeps playing as soon as enough is here</p>
        </div>
      </Show>
      <Show when={error()}>{(message) => <PlayerError message={message()} />}</Show>
      <div class="ov" classList={{ hidden: !state.overlay() }} data-testid="overlay">
        <div class="ov-top">
          <Show when={props.logo} fallback={<b class="compact-name">{props.title}</b>}>
            <Img src={props.logo} alt={props.title} />
          </Show>
          <Show when={props.subtitle}>{(sub) => <div class="ep-line">{sub()}</div>}</Show>
        </div>
        <Show when={state.paused()}>
          <div class="big-state" data-testid="paused" aria-label="Paused">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </Show>
        <div class="ov-bottom">
          <Show when={live().peers !== undefined}>
            <div class="swarm" data-testid="live">
              <Show when={ahead() !== undefined}>
                <span classList={{ ok: (ahead() as number) > 60_000 }}>● {formatTime(ahead() as number)} downloaded ahead</span>
              </Show>
              <span>{formatSpeed(live().downloadBps as number)}</span>
              <span>
                {live().peers} {live().peers === 1 ? 'peer' : 'peers'}
              </span>
              <Show when={props.versionLabel}>{(v) => <span>{v()}</span>}</Show>
            </div>
          </Show>
          <div class="pbar" classList={{ focused: zone() === 'bar' }}>
            <For each={cached()}>{([from, to]) => <span class="seg" data-testid="cached" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />}</For>
            <span class="played" data-testid="played" style={{ width: `${state.elapsed()}%` }} />
            <Show when={target()} fallback={<span class="knob" style={{ left: `${played()}%` }} />}>
              {(t) => (
                <>
                  <span class="ghost" data-testid="scrub-thumb" style={{ left: `${played()}%` }} />
                  {/* Slides with the knob, so it never leaves the bar: hangs right at the start, left at the end. */}
                  <div class="bubble" data-testid="scrub-time" style={{ left: `${played()}%`, transform: `translateX(-${played()}%)` }}>
                    <b>{formatTime(t())}</b>
                    {/* Only a torrent downloads: a free copy streams from its site. */}
                    <Show when={state.downloaded(t()) !== undefined}>
                      <Show when={state.downloaded(t())} fallback={<small class="wait">Not downloaded yet · starts in a moment</small>}>
                        <small class="ok">Downloaded · plays instantly</small>
                      </Show>
                    </Show>
                  </div>
                </>
              )}
            </Show>
          </div>
          <div class="times" data-testid="time">
            <span>{formatTime(shown())}</span>
            <span>−{formatTime(Math.max(0, duration() - shown()))}</span>
          </div>
          <div class="controls" data-testid="hints">
            <For each={controls()}>
              {(c, i) => (
                <span class="btn" classList={{ focused: zone() === 'controls' && control() === i() }}>
                  {CONTROL_LABEL[c]}
                  <Show when={c === 'versions' && quality()}>
                    <small> · {quality()}</small>
                  </Show>
                </span>
              )}
            </For>
          </div>
        </div>
      </div>
      <Show when={shownCue()}>
        {(text) => (
          <div class={`cue ${size()}`} data-testid="subtitle">
            <span innerHTML={escapeHtml(text()).replace(/\n/g, '<br>')} />
          </div>
        )}
      </Show>
      <Show when={nextCard()}>
        <div class="next-card" data-testid="next">
          <Img src={(next() as Episode).thumbnail ?? props.backdrop} />
          <div>
            <b>Next episode in {Math.ceil(nextLeft() / 1000)} s</b>
            <h4>
              S{(next() as Episode).season}:E{(next() as Episode).episode} · {(next() as Episode).name}
            </h4>
            <span class="bar">
              <i style={{ width: `${(100 * (NEXT_COUNTDOWN_MS - nextLeft())) / NEXT_COUNTDOWN_MS}%` }} />
            </span>
            <div class="next-keys">
              <span class="kbd">OK</span> play now · <span class="kbd">Back</span> stay
            </div>
          </div>
        </div>
      </Show>
      <Show when={panel() === 'av'}>
        <TrackPanel
          audio={film.audio()}
          subtitles={film.subtitles()}
          subtitle={film.subtitle()}
          offsetMs={film.offsetMs()}
          size={size()}
          {...state.tracks}
        />
      </Show>
      <Show when={panel() === 'episodes'}>
        <div class="bottom-sheet" data-testid="episodes">
          <h2>Season {seasonEpisodes()[0]?.season}</h2>
          <div class="eps-track">
            <div class="eps" style={{ transform: `translateX(${u(-Math.max(0, episodeAt() - 1) * LAYOUT.episodeStep)})` }}>
              <For each={seasonEpisodes()}>
                {(e, i) => (
                  <div class="ep" classList={{ focused: episodeAt() === i() }}>
                    <div class="still">
                      <Img src={e.thumbnail ?? props.backdrop} />
                      <span class="num">{e.episode}</span>
                      <Show when={e.id === props.currentEpisode}>
                        <span class="watched playing-now">PLAYING</span>
                      </Show>
                    </div>
                    <h4>{e.name}</h4>
                    <p>{e.overview ?? ''}</p>
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </Show>
      <Show when={panel() === 'versions'}>
        <Show when={state.versionOptions()} fallback={<div class="toast">Finding versions…</div>}>
            {(options) => (
              <Sheet
                title="Versions"
                sub={PLAYER_VERSIONS_SUB}
                overVideo
                options={options().map((o) => ({ value: o.value, label: o.label, sub: o.off ?? o.sub, off: !!o.off, right: o.detail }))}
                current={options()[0]?.value as VersionChoice}
                onPick={state.pickVersion}
                onBlocked={(o) => state.say(o.sub as string)}
                onClose={state.closePanel}
              />
            )}
        </Show>
      </Show>
      <Show when={toast()}>
        {(message) => (
          <div class="toast" data-testid="toast">
            {message()}
          </div>
        )}
      </Show>
    </div>
  );
}
