import { For, Show } from 'solid-js';
import { Tile } from '../browse/Tile';
import { LAYOUT, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';
import { faceColour, initials } from './faces';
import { createPersonState, type PersonStateProps } from './person-state';

export { faceColour, initials };

/** A person: their initials, role and name, and their films and series five across. */
export function PersonPage(props: PersonStateProps) {
  const state = createPersonState(props);
  useKeys(state.key);
  return (
    <div class="page">
      <div class="person-head">
        <div class="face" style={{ background: faceColour(props.person.name) }}>
          {initials(props.person.name)}
        </div>
        <div>
          <div class="kind">{props.person.role}</div>
          <h1>{props.person.name}</h1>
          <p>{state.count()}</p>
        </div>
      </div>
      <div class="person-grid">
        <Show when={!state.none()} fallback={<p class="empty">{state.none()}</p>}>
          <div class="grid g5b" style={{ transform: `translateY(${u(-Math.max(0, state.line() - 1) * LAYOUT.personGridStep)})` }}>
            <For each={state.titles() ?? []}>
              {(card, i) => (
                <div class="cell" classList={{ focused: state.titleAt() === i() }} data-testid="title">
                  <Tile card={card} focused={state.titleAt() === i()} kindChip />
                  <div class="name">{card.name}</div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
