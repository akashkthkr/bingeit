import { Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus } from '../../service/engine';
import { actionFor } from '../remote/keys';
import type { EngineClient } from '../service-client';

const POLL_MS = 500;
/** Opened before this much of the film is here, the TV's player gives up waiting (PLAYER_ERROR_CONNECTION_FAILED). */
export const PREBUFFER_BYTES = 8 * 1048576;

/** Between choosing a title and playing it: peers and metadata are being found. */
export function Starting(props: { engine: EngineClient; title: string; onReady(id: string): void; onCancel(): void }) {
  const [peers, setPeers] = createSignal<number | undefined>(undefined);
  const [problem, setProblem] = createSignal<string | undefined>(undefined);
  const [buffering, setBuffering] = createSignal<number | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;

  function judge(status: EngineStatus): boolean {
    if (status.phase === 'idle') return false;
    setPeers(status.stats?.peers);
    if (status.phase === 'failed') {
      setProblem(status.error);
      return true;
    }
    if (status.phase === 'ready') {
      if (status.fileIndex === undefined) {
        setProblem('This title has no video file BingeIt can play.');
        return true;
      }
      const target = Math.min(PREBUFFER_BYTES, status.fileLength as number);
      const have = status.bufferedBytes as number;
      if (have < target) {
        setBuffering(Math.floor((100 * have) / target));
        return false;
      }
      props.onReady(status.id);
      return true;
    }
    return false;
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
      <h1>{props.title}</h1>
      <Show
        when={problem()}
        fallback={
          <p role="status">
            {buffering() === undefined ? 'Finding peers…' : `Buffering ${buffering()}%`}
            {peers() === undefined ? '' : ` · ${peers()} connected`}
          </p>
        }
      >
        {(message) => <p role="alert">{message()}</p>}
      </Show>
      <p class="hint">Back to cancel</p>
    </main>
  );
}
