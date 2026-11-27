import { Show, createSignal } from 'solid-js';

/** Short confirmations ("Added to My List"), one at a time, gone after a few seconds. */
export function createToasts(durationMs = 2600) {
  const [text, setText] = createSignal<string | undefined>(undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    text,
    show(message: string): void {
      clearTimeout(timer);
      setText(message);
      timer = setTimeout(() => setText(undefined), durationMs);
    },
  };
}

export type Toasts = ReturnType<typeof createToasts>;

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
