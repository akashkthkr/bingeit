import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus, RaceEntry } from '../../service/engine';
import { Img } from '../browse/meta';
import { formatSpeed, formatTime } from '../player/format';
import { actionFor } from '../remote/keys';
import type { EngineClient } from '../service-client';

const POLL_MS = 500;
/** Metadata comes from the first peer that connects: none by now means nobody is reachable. */
const NOBODY_MS = 25_000;
/** Opened before this much of the film is here, the TV's player gives up waiting (PLAYER_ERROR_CONNECTION_FAILED). */
export const PREBUFFER_BYTES = 8 * 1048576;

export interface StartingProps {
  engine: EngineClient;
  title: string;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** "S1:E3 · Name" for an episode. */
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  /** Where playback will resume, if it will. */
  resumeAtMs?: number | undefined;
  /** The version asked for, when there is no race. */
  label?: string | undefined;
  /** The torrent that will play (a race may have picked another than asked): its id, name and file. */
  onReady(id: string, release: string | undefined, fileIndex: number): void;
  onCancel(): void;
}

/** Between choosing a title and playing it: the versions racing, then the first minutes downloading. */
export function Starting(props: StartingProps) {
  const [status, setStatus] = createSignal('Connecting to people sharing it…');
  const [racers, setRacers] = createSignal<RaceEntry[]>([]);
  const [winner, setWinner] = createSignal<string | undefined>(undefined);
  const [percent, setPercent] = createSignal<number | undefined>(undefined);
  const [live, setLive] = createSignal<{ peers: number; bps: number } | undefined>(undefined);
  const [problem, setProblem] = createSignal<string | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  const startedAt = Date.now();

  function judge(s: EngineStatus): boolean {
    if (s.phase === 'idle') return false;
    if (s.phase === 'racing') {
      setRacers(s.candidates);
      const anyone = s.candidates.some((c) => c.metadata || c.peers > 0);
      setStatus(!anyone ? 'Connecting to people sharing it…' : s.candidates.length > 1 ? 'Trying the best versions at once…' : `Connecting to ${(s.candidates[0] as RaceEntry).label}…`);
      return false;
    }
    if (s.phase === 'failed') {
      setProblem(s.error);
      return true;
    }
    setWinner(s.id);
    if (s.stats) {
      const { peers, downloadBps } = s.stats;
      setLive({ peers, bps: downloadBps });
      // The winner's line goes on live; left at its last racing figures it read 0 while the download ran.
      setRacers((all) => all.map((r) => (r.id === s.id ? { ...r, peers, downloadBps } : r)));
    }
    if (s.phase === 'finding') {
      if (Date.now() - startedAt >= NOBODY_MS && (s.stats?.peers ?? 0) === 0) {
        setProblem('Nobody is sharing this version right now. Press Back to choose another.');
        return true;
      }
      setStatus(props.label ? `Connecting to ${props.label}…` : 'Connecting to people sharing it…');
      return false;
    }
    if (s.fileIndex === undefined) {
      setProblem('This title has no video file BingeIt can play.');
      return true;
    }
    const target = Math.min(PREBUFFER_BYTES, s.fileLength as number);
    const have = s.bufferedBytes as number;
    if (have < target) {
      const won = racers().find((r) => r.id === s.id)?.label ?? props.label;
      setStatus(`Playing ${won ?? 'it'} · downloading the first minutes`);
      setPercent(Math.floor((100 * have) / target));
      return false;
    }
    props.onReady(s.id, s.name, s.fileIndex);
    return true;
  }

  async function poll(): Promise<void> {
    let done = false;
    try {
      done = judge(await props.engine.status());
    } catch {
      // the engine is busy or restarting: ask again
    }
    if (!done && !gone) timer = setTimeout(() => void poll(), POLL_MS);
  }

  function onKey(event: KeyboardEvent): void {
    if (actionFor(event) === 'back') props.onCancel();
  }

  onMount(() => {
    document.addEventListener('keydown', onKey);
    void poll();
  });
  onCleanup(() => {
    gone = true;
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
  });

  /** The meters' full scale: the fastest version or the highest need, with room to spare. */
  const scale = () => Math.max(1, ...racers().map((r) => Math.max(r.downloadBps, r.neededBps))) * 1.25;
  const pct = (bps: number) => `${Math.min(100, (100 * bps) / scale())}%`;

  return (
    <div class="starting">
      <div class="backdrop">
        <Img src={props.backdrop} />
      </div>
      <div class="start-info">
        <Show when={props.logo} fallback={<div class="title-text">{props.title}</div>}>
          <Img class="logo" src={props.logo} alt={props.title} />
        </Show>
        <Show when={props.subtitle}>{(s) => <h2>{s()}</h2>}</Show>
        <Show when={problem()} fallback={<StartStatus />}>
          {(message) => (
            <>
              <p class="status problem" role="alert">
                {message()}
              </p>
              <p class="status">Press Back to choose another version.</p>
            </>
          )}
        </Show>
      </div>
      <div class="start-foot">
        <Show when={racers().length > 1}>White mark: the speed a version needs to play smoothly · </Show>
        <span class="kbd">Back</span> cancels
      </div>
    </div>
  );

  function StartStatus() {
    return (
      <>
        <Show when={props.resumeAtMs}>{(at) => <div class="status">Resuming at {formatTime(at())}</div>}</Show>
        <div class="status now" role="status" data-testid="start-status">
          {status()}
        </div>
        <Show when={racers().length > 1}>
          <div class="racers">
            <For each={racers()}>
              {(r) => (
                <div class="racer" classList={{ won: winner() === r.id, lost: !!winner() && winner() !== r.id }} data-testid="racer">
                  <span>{r.label}</span>
                  <span>
                    {r.peers} {r.peers === 1 ? 'peer' : 'peers'}
                  </span>
                  <span>{formatSpeed(r.downloadBps)}</span>
                  <span class="meter">
                    <i classList={{ slow: r.neededBps > 0 && r.downloadBps < r.neededBps }} style={{ width: pct(r.downloadBps) }} />
                    <Show when={r.neededBps > 0}>
                      <b style={{ left: pct(r.neededBps) }} />
                    </Show>
                  </span>
                </div>
              )}
            </For>
          </div>
        </Show>
        <Show when={percent() !== undefined}>
          <div class="ring">
            <span class="track2">
              <i style={{ width: `${percent()}%` }} />
            </span>
            <span data-testid="percent">{percent()}%</span>
          </div>
        </Show>
        <Show when={racers().length <= 1 && live()}>
          {(l) => (
            <div class="status live" data-testid="live">
              {l().peers} {l().peers === 1 ? 'peer' : 'peers'} · {formatSpeed(l().bps)}
            </div>
          )}
        </Show>
      </>
    );
  }
}
