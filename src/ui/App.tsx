import { Match, Switch, createResource } from 'solid-js';
import type { Health } from '../shared/protocol';

export function App(props: { connect: () => Promise<Health> }) {
  const [health] = createResource(() => props.connect());
  return (
    <main class="app">
      <h1>BingeIt</h1>
      <Switch>
        <Match when={health.error as Error | undefined}>{(error) => <p role="alert">{error().message}</p>}</Match>
        <Match when={health()}>
          {(h) => <p role="status">Engine ready ({h().runtime}, version {h().version})</p>}
        </Match>
        <Match when={health.loading}>
          <p role="status">Starting the engine…</p>
        </Match>
      </Switch>
    </main>
  );
}
