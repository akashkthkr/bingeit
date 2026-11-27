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

// Nor has it OffscreenCanvas, which the screens use to measure and draw (the Top 10 ranks): one that
// measures every character at half the font size stands in. Nothing is drawn under test.
class OffscreenCanvasStub {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  getContext() {
    const ctx = {
      font: '10px x',
      measureText: (text: string) => ({ width: text.length * (Number.parseFloat(/(\d+)px/.exec(ctx.font)?.[1] ?? '10') / 2) }),
    };
    return ctx;
  }
}
(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas ??= OffscreenCanvasStub;
