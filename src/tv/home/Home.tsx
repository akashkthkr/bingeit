/** @jsxImportSource @solidtv/solid */
// Home on the WebGL screens (docs/tv-rendering.md, phase 2). First slice: the hero's title and one row,
// with the still focus ring and the widening at rest; everything in design units from the tokens.
import { For, Show, Text, View } from '@solidtv/solid';
import { createResource, createSignal, onCleanup } from 'solid-js';
import type { Catalog } from '../../shared/catalog/catalog';
import { EASE, REST_MS, SLIDE_MS, WIDEN_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { useKeys } from '../keys';
import { textStyle } from '../text';

const slide = { duration: SLIDE_MS, easing: EASE };
const widen = { duration: WIDEN_MS, easing: EASE };

export function Home(props: { catalog: Pick<Catalog, 'list'> }) {
  const [cards] = createResource(() => props.catalog.list('movie', 'top'));
  const [col, setCol] = createSignal(0);
  /** The tile focus rested on: the hero shows it and it widens. Skimming changes neither. */
  const [settled, setSettled] = createSignal(0);
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  useKeys((action) => {
    const count = cards()?.length ?? 0;
    const next = action === 'right' ? Math.min(count - 1, col() + 1) : action === 'left' ? Math.max(0, col() - 1) : col();
    if (next === col()) return;
    setCol(next);
    clearTimeout(rest);
    rest = setTimeout(() => setSettled(next), REST_MS);
  });
  const wide = () => settled() === col();
  const trackTop = SIZE.rowsTop + LAYOUT.rowTitleBlock + SIZE.trackInset;
  return (
    <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg}>
      <Text x={SIZE.gutter} y={SIZE.heroInfoTop} maxWidth={SIZE.heroInfoWidth} color={COLOR.text} {...textStyle(TYPE.title)}>
        {cards()?.[settled()]?.name ?? ''}
      </Text>
      <Text x={SIZE.gutter} y={SIZE.rowsTop + SIZE.rowTitleMargin} color={COLOR.text} {...textStyle(TYPE.rowTitle)}>
        Top films
      </Text>
      {/* The row slides under a still ring. */}
      <View x={SIZE.gutter - col() * LAYOUT.tileStep} y={trackTop} transition={{ x: slide }}>
        <For each={cards() ?? []}>
          {(card, i) => (
            <View
              x={i() * LAYOUT.tileStep + (wide() && i() > col() ? LAYOUT.wideExtra : 0)}
              w={wide() && i() === col() ? SIZE.tileWideWidth : SIZE.tileWidth}
              h={SIZE.tileHeight}
              clipping
              transition={{ x: widen, w: widen }}
            >
              <Show when={wide() && i() === col()}>
                {/* Revealed, not stretched: the wide art is drawn at its own size and cropped by the tile. */}
                <View src={card.background} w={SIZE.tileWideWidth} h={SIZE.tileHeight} />
              </Show>
              <View src={card.poster} w={SIZE.tileWidth} h={SIZE.tileHeight} borderRadius={SIZE.tileRadius} alpha={wide() && i() === col() ? 0 : 1} transition={{ alpha: widen }} />
            </View>
          )}
        </For>
      </View>
      <View
        x={SIZE.gutter - SIZE.ringOutset}
        y={trackTop - SIZE.ringOutset}
        w={(wide() ? SIZE.tileWideWidth : SIZE.tileWidth) + 2 * SIZE.ringOutset}
        h={SIZE.tileHeight + 2 * SIZE.ringOutset}
        color={0}
        border={{ width: SIZE.ringWidth, color: COLOR.text }}
        borderRadius={SIZE.ringRadius}
        transition={{ w: widen }}
      />
    </View>
  );
}
