import { For, Show, createSignal, type JSX } from 'solid-js';
import { SIZE, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';

export interface SheetOption<T> {
  value: T;
  label: string;
  /** A second, muted line under the label. */
  sub?: string | undefined;
  /** Shown on the right: a role, a size, health dots. */
  right?: JSX.Element;
  /** Listed but not pickable (shown greyed): OK says why through `onBlocked`. */
  off?: boolean;
}

export interface SheetProps<T> {
  title: string;
  sub: string;
  options: Array<SheetOption<T>>;
  /** The value ticked as chosen now. */
  current: T;
  onPick(value: T): void;
  onBlocked?(option: SheetOption<T>): void;
  onClose(): void;
  /** Over the video: no dimming, a see-through sheet. */
  overVideo?: boolean;
  width?: number;
}


/** What a version shows on the right of its line: its size and sharing, and dots for how well it is shared. */
export function versionRight(o: { detail?: string | undefined; dots?: number | undefined }): JSX.Element {
  if (!o.detail) return undefined;
  return (
    <>
      {o.detail}
      <Show when={o.dots}>
        <br />
      </Show>
      <Show when={o.dots}>
        {(dots) => (
          <span class="dots">
            <For each={[1, 2, 3, 4]}>{(n) => <i classList={{ on: n <= dots() }} />}</For>
          </span>
        )}
      </Show>
    </>
  );
}

/** A list in a sheet from the right: Up and Down move, OK picks, Back closes without changing anything. */
export function Sheet<T>(props: SheetProps<T>) {
  const [i, setI] = createSignal(Math.max(0, props.options.findIndex((o) => o.value === props.current)));
  useKeys((action) => {
    if (action === 'back') return props.onClose();
    if (action === 'up') return void setI(Math.max(0, i() - 1));
    if (action === 'down') return void setI(Math.min(props.options.length - 1, i() + 1));
    if (action === 'select') {
      const option = props.options[i()] as SheetOption<T>;
      if (option.off) return props.onBlocked?.(option);
      props.onPick(option.value);
    }
  });
  return (
    <>
      <Show when={!props.overVideo}>
        <div class="scrim" />
      </Show>
      <aside class="sheet" classList={{ 'see-through': !!props.overVideo }} style={props.width ? { width: u(props.width) } : undefined} role="dialog" aria-label={props.title}>
        <h2>{props.title}</h2>
        <p class="sub">{props.sub}</p>
        <div class="list">
          <div class="list-inner" style={{ transform: `translateY(${u(-Math.max(0, i() - (SIZE.sheetVisibleOptions - 1)) * SIZE.sheetOptionHeight)})` }}>
            <For each={props.options}>
              {(option, n) => (
                <div class="opt" classList={{ focused: n() === i(), off: !!option.off }} role="option" aria-selected={option.value === props.current}>
                  <span class="tick">{option.value === props.current ? '✓' : ''}</span>
                  <Show when={option.sub} fallback={option.label}>
                    <span class="two">
                      {option.label}
                      <small>{option.sub}</small>
                    </span>
                  </Show>
                  <Show when={option.right}>
                    <span class="right">{option.right}</span>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </div>
      </aside>
    </>
  );
}
