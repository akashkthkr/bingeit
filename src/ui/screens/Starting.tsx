import { Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus } from '../../service/engine';
import { actionFor } from '../remote/keys';
import type { EngineClient } from '../service-client';
import { LoadingPanel, type LoadingInfo } from './LoadingPanel';

const POLL_MS = 500;
/** Metadata comes from the first peer that connects: none by now means nobody is reachable. */
const NOBODY_MS = 25_000;
/** Opened before this much of the film is here, the TV's player gives up waiting (PLAYER_ERROR_CONNECTION_FAILED). */
export const PREBUFFER_BYTES = 8 * 1048576;

export interface StartingProps {
  engine: EngineClient;
  title: string;
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  /** The torrent that will play (a race may have picked another than asked): its id, name and file. */
  onReady(id: string, release: string | undefined, fileIndex: number): void;
  onCancel(): void;
}

/** Between choosing a title and playing it: peers, metadata and the first minutes are being fetched. */
export function Starting(props: StartingProps) {
  const [info, setInfo] = createSignal<LoadingInfo>({ label: 'Connecting to peers…' });
  const [problem, setProblem] = createSignal<string | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  const startedAt = Date.now();

  function judge(status: EngineStatus): boolean {
    if (status.phase === 'idle') return false;
    if (status.phase === 'racing') {
      // The candidate furthest along: metadata, then peers, then speed.
      const best = [...status.candidates].sort((a, b) => Number(b.metadata) - Number(a.metadata) || b.peers - a.peers || b.downloadBps - a.downloadBps)[0];
      const n = status.candidates.length;
      setInfo({
        label: n === 1 ? 'Connecting to peers…' : `Checking ${n} versions…`,
        ...(best ? { peers: best.peers, downloadBps: best.downloadBps, note: `Best so far: ${best.label}` } : {}),
      });
      return false;
    }
    const live = status.stats ? { peers: status.stats.peers, discovered: status.stats.discovered, downloadBps: status.stats.downloadBps } : {};
    if (status.phase === 'failed') {
      setProblem(status.error);
      return true;
    }
    if (status.phase === 'finding') {
      if (Date.now() - startedAt >= NOBODY_MS && (status.stats?.peers ?? 0) === 0) {
        setProblem('Nobody is sharing this version right now. Press Back to choose another.');
        return true;
      }
      setInfo({ label: 'Connecting to peers…', ...live });
      return false;
    }
    if (status.fileIndex === undefined) {
      setProblem('This title has no video file BingeIt can play.');
      return true;
    }
    const target = Math.min(PREBUFFER_BYTES, status.fileLength as number);
    const have = status.bufferedBytes as number;
    if (have < target) {
      setInfo({ label: 'Buffering', percent: Math.floor((100 * have) / target), ...live });
      return false;
    }
    props.onReady(status.id, status.name, status.fileIndex);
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

  return (
    <main class="starting">
      <Show
        when={problem()}
        fallback={<LoadingPanel title={props.title} subtitle={props.subtitle} backdrop={props.backdrop} info={info()} />}
      >
        {(message) => (
          <div class="starting-problem">
            <h1>{props.title}</h1>
            <p role="alert">{message()}</p>
            <p class="hint">Press Back to choose another version.</p>
          </div>
        )}
      </Show>
    </main>
  );
}
