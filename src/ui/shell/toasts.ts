// Which message shows now, apart from how it is drawn: shared by the page's toast (Toast.tsx) and the
// WebGL screens' (src/tv/Toast.tsx).
import { createSignal } from 'solid-js';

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
