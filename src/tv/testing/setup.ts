// The binding's DOM renderer (how the TV screens render under test) watches element sizes; jsdom has no
// ResizeObserver and lays nothing out, so a do-nothing one stands in.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

// It writes text through innerText, which jsdom does not implement: textContent stands in.
if (!Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText')?.set) {
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent ?? '';
    },
    set(this: HTMLElement, value: string) {
      this.textContent = value;
    },
  });
}

// Every TV screen renders through the binding's DOM renderer under test, never WebGL.
import { Config } from '@solidtv/solid';
Config.domRendererEnabled = true;
