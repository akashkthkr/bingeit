/** @jsxImportSource @solidtv/solid */
// Renders WebGL screens as HTML for tests (the binding's DOM renderer), into one root for the whole file.
import { Config, createRenderer, rootNode, type ElementNode } from '@solidtv/solid';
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
    (rootNode.children as unknown[]).length = 0;
  };
}

/** Everything written on screen. */
export const screenText = (): string => document.getElementById('app')?.textContent ?? '';

/** Every node on screen that `match` picks, in drawing order. */
export function nodes(match: (node: ElementNode) => boolean): ElementNode[] {
  const found: ElementNode[] = [];
  const walk = (node: ElementNode) => {
    if (match(node)) found.push(node);
    for (const child of node.children as ElementNode[]) if (child.children) walk(child);
  };
  walk(rootNode);
  return found;
}

/** The node that writes exactly `text`. */
export const textNode = (text: string): ElementNode => nodes((node) => (node as { text?: string }).text === text)[0] as ElementNode;

/** Tells a node its text is laid out, or its image loaded, at a size: as the renderer does. */
export function sayLoaded(node: ElementNode, w: number, h: number): void {
  (node.lng as unknown as { emit(name: string, data: unknown): void }).emit('loaded', { type: 'texture', dimensions: { w, h } });
}
