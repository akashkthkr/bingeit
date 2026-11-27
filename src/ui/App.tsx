import { Match, Switch, createResource, createSignal, onCleanup } from 'solid-js';
import type { Health } from '../shared/protocol';
import { PlayerScreen } from './player/PlayerScreen';
import type { VideoPlayer } from './player/video-player';
import { Home } from './screens/Home';
import { Starting } from './screens/Starting';
import { TEST_TITLES, type TestTitle } from './screens/test-titles';
import type { EngineClient } from './service-client';

type Screen =
  | { kind: 'home' }
  | { kind: 'starting'; title: TestTitle }
  | { kind: 'playing'; title: TestTitle; id: string }
  | { kind: 'problem'; message: string };

export interface AppProps {
  connect(): Promise<Health>;
  engine: EngineClient;
  createPlayer(): VideoPlayer;
  titles?: TestTitle[];
}

export function App(props: AppProps) {
  const [health] = createResource(() => props.connect());
  const [screen, setScreen] = createSignal<Screen>({ kind: 'home' });

  function pick(title: TestTitle): void {
    setScreen({ kind: 'starting', title });
    props.engine.play(title.magnet).catch((error: Error) => setScreen({ kind: 'problem', message: error.message }));
  }

  function leave(): void {
    document.body.classList.remove('playing');
    setScreen({ kind: 'home' });
    void props.engine.stop();
  }

  const playing = () => {
    const s = screen();
    return s.kind === 'playing' ? s : undefined;
  };
  const starting = () => {
    const s = screen();
    return s.kind === 'starting' ? s : undefined;
  };
  const problem = () => {
    const s = screen();
    return s.kind === 'problem' ? s : undefined;
  };
  onCleanup(() => document.body.classList.remove('playing'));

  return (
    <Switch>
      <Match when={health.error as Error | undefined}>
        {(error) => (
          <main class="app">
            <h1>BingeIt</h1>
            <p role="alert">{error().message}</p>
          </main>
        )}
      </Match>
      <Match when={health.loading}>
        <main class="app">
          <h1>BingeIt</h1>
          <p role="status">Starting the engine…</p>
        </main>
      </Match>
      <Match when={playing()}>
        {(s) => {
          // The video plane sits behind the page: let it show through.
          document.body.classList.add('playing');
          return <PlayerScreen player={props.createPlayer()} url={props.engine.streamUrl(s().id)} title={s().title.title} onClose={leave} report={props.engine.log} />;
        }}
      </Match>
      <Match when={starting()}>
        {(s) => (
          <Starting
            engine={props.engine}
            title={s().title.title}
            onReady={(id) => setScreen({ kind: 'playing', title: s().title, id })}
            onCancel={leave}
          />
        )}
      </Match>
      <Match when={problem()}>
        {(s) => (
          <main class="app">
            <p role="alert">{s().message}</p>
          </main>
        )}
      </Match>
      <Match when={screen().kind === 'home'}>
        <Home titles={props.titles ?? TEST_TITLES} onPick={pick} />
      </Match>
    </Switch>
  );
}
