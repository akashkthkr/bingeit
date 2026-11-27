import { For, Show, createSignal, onMount } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { Tile } from '../browse/Tile';
import { LAYOUT, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';
import type { Person } from './model';

const COLUMNS = 5;
const FACES = ['#5b3fd1', '#c2410c', '#0f766e', '#be185d', '#1d4ed8', '#a16207', '#15803d', '#7c3aed'];
export const initials = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const faceColour = (name: string): string => FACES[[...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % FACES.length] as string;

/** A person: their initials, role and name, and their films and series five across. */
export function PersonPage(props: { catalog: Pick<Catalog, 'person'>; person: Person; onOpen(card: TitleCard): void; onBack(): void }) {
  const [titles, setTitles] = createSignal<TitleCard[] | undefined>(undefined);
  const [at, setAt] = createSignal(0);
  onMount(() => {
    props.catalog.person(props.person.name).then(setTitles, () => setTitles([]));
  });
  useKeys((action) => {
    const n = titles()?.length ?? 0;
    const i = at();
    if (action === 'back') props.onBack();
    else if (action === 'left' && i % COLUMNS > 0) setAt(i - 1);
    else if (action === 'right' && i % COLUMNS < COLUMNS - 1 && i < n - 1) setAt(i + 1);
    else if (action === 'up' && i >= COLUMNS) setAt(i - COLUMNS);
    else if (action === 'down' && i + COLUMNS < n) setAt(i + COLUMNS);
    else if (action === 'select' && n > 0) props.onOpen((titles() as TitleCard[])[i] as TitleCard);
  });
  const line = () => Math.floor(at() / COLUMNS);
  return (
    <div class="page">
      <div class="person-head">
        <div class="face" style={{ background: faceColour(props.person.name) }}>
          {initials(props.person.name)}
        </div>
        <div>
          <div class="kind">{props.person.role}</div>
          <h1>{props.person.name}</h1>
          <p>{titles() ? `${(titles() as TitleCard[]).length} ${(titles() as TitleCard[]).length === 1 ? 'title' : 'titles'}` : 'Finding titles…'}</p>
        </div>
      </div>
      <div class="person-grid">
        <Show when={titles()?.length !== 0} fallback={<p class="empty">No films or series found for {props.person.name}.</p>}>
          <div class="grid g5b" style={{ transform: `translateY(${u(-Math.max(0, line() - 1) * LAYOUT.personGridStep)})` }}>
            <For each={titles() ?? []}>
              {(card, i) => (
                <div class="cell" classList={{ focused: at() === i() }} data-testid="title">
                  <Tile card={card} focused={at() === i()} kindChip />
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
