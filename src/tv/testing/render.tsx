/** @jsxImportSource @solidtv/solid */
// Renders WebGL screens as HTML for tests (the binding's DOM renderer), into one root for the whole file.
import { Config, createRenderer } from '@solidtv/solid';
import type { JSX } from 'solid-js';

let render: ((code: () => JSX.Element) => () => void) | undefined;

export function renderTv(code: () => JSX.Element): () => void {
  if (!render) {
    Config.domRendererEnabled = true;
    if (!document.getElementById('app')) document.body.insertAdjacentHTML('beforeend', '<div id="app"></div>');
    render = createRenderer({ appWidth: 1920, appHeight: 1080 } as never, 'app').render as never;
  }
  const dispose = (render as (code: () => JSX.Element) => () => void)(code);
  // The universal renderer's dispose stops the screen but leaves its nodes: clear them for the next test.
  return () => {
    dispose();
    const root = document.querySelector('#app > [data-id]');
    while (root?.firstChild) root.removeChild(root.firstChild);
  };
}

/** Everything written on screen. */
export const screenText = (): string => document.getElementById('app')?.textContent ?? '';
