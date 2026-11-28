import { Show } from 'solid-js';
import type { Toasts } from './toasts';

export { createToasts, type Toasts } from './toasts';

export function Toast(props: { toasts: Toasts }) {
  return (
    <Show when={props.toasts.text()}>
      {(message) => (
        <div class="toast" role="status">
          {message()}
        </div>
      )}
    </Show>
  );
}
