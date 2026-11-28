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

/**
 * Nodes that slide (a transition on x or y) but took their size from their parent when first placed. Such
 * a node keeps that size wherever it slides to, and the renderer stops drawing it, children and all, once
 * that box leaves the screen: a row of tiles went black from its seventh tile. Every sliding node states
 * its own size. Flex containers size themselves and are left out.
 */
export function slidingWithoutSize(): string[] {
  return nodes((node) => {
    const moves = node.transition as { x?: unknown; y?: unknown } | undefined;
    const sized = node as unknown as { _calcWidth?: boolean; _calcHeight?: boolean; display?: string };
    return !!moves && (!!moves.x || !!moves.y) && sized.display !== 'flex' && (!!sized._calcWidth || !!sized._calcHeight);
  }).map((node) => `${node.name ?? 'node'} at x ${node.x} y ${node.y}`);
}
