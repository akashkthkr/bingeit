/** @jsxImportSource @solidtv/solid */
// The Search tab on the WebGL screens (the DOM's Search, with the same behaviour from search-state): the
// field, keyboard and recent searches on the left; on the right the results, or what is popular before
// anything is typed, five across under a heading.
import { Show, Text, View } from '@solidtv/solid';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { RESULT_COLUMNS, SEARCH_FAILED, createSearchState, nothingFound, type SearchStateProps } from '../../ui/screens/search-state';
import type { Hint } from '../images/hint';
import { useKeys } from '../keys';
import { EmptyLine, Posters } from '../Posters';
import { ascent, lineY, normalLineHeight, textStyle } from '../text';
import { Field, Keyboard, Recent } from './Keyboard';

/** The right side runs from where it begins to the gutter (the CSS: .search-right). */
const PANE_WIDTH = CANVAS.width - SIZE.gutter - SIZE.searchResultsLeft;
const PANE_HEIGHT = CANVAS.height - SIZE.searchTop;
/** The heading's line and the space under it: the titles start there. */
const HEADING_BLOCK = normalLineHeight(TYPE.searchHeading) + SIZE.searchHeadingBottom;
/** The count sits on the heading's baseline: lower by the difference of their ascents. */
const COUNT_DROP = ascent(TYPE.searchHeading) - ascent(TYPE.searchCount);

export interface SearchProps extends SearchStateProps {
  image(url: string, hint?: Hint): string;
  /** False while another screen is on top, or focus is in the top bar. */
  enabled(): boolean;
  /** Whether this tab is the one on screen. */
  shown(): boolean;
}

export function Search(props: SearchProps) {
  const state = createSearchState(props);
  useKeys(state.key, props.enabled, true);
  /** What is said in the titles' place: that the search failed (alone), or that it found nothing (under the heading). */
  const said = () => (state.pane() === 'failed' ? { text: SEARCH_FAILED, top: 0 } : state.pane() === 'nothing' ? { text: nothingFound(state.typed()), top: HEADING_BLOCK } : undefined);
  return (
    <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg}>
      <View x={SIZE.gutter} y={SIZE.searchTop} w={SIZE.searchLeftWidth} h={PANE_HEIGHT}>
        {/* The key and the cursor are lit only while the keyboard has the remote: lit while it was still in the
            top bar, the press that brought it here changed nothing, and seemed lost (reported 2026-11-28). */}
        <Field query={state.query()} cursor={state.zone() === 'keys' && props.enabled()} blinking={props.shown()} />
        <Keyboard at={state.zone() === 'keys' && props.enabled() ? state.keyAt() : -1} />
        <Show when={state.recentShown()}>
          <Recent list={props.recent()} at={state.zone() === 'recent' ? state.recentAt() : -1} />
        </Show>
      </View>
      <View x={SIZE.searchResultsLeft} y={SIZE.searchTop} w={PANE_WIDTH} h={PANE_HEIGHT}>
        <Show when={state.pane() !== 'failed'}>
          {/* Each on its own row of pixels, side by side: only letters, digits and the app's own words. */}
          <View display="flex">
            <Text y={lineY(TYPE.searchHeading, 0)} color={COLOR.text} {...textStyle(TYPE.searchHeading)}>
              {state.heading().title}
            </Text>
            <Show when={state.heading().note}>
              {(note) => (
                <Text y={lineY(TYPE.searchCount, COUNT_DROP)} color={COLOR.muted} {...textStyle(TYPE.searchCount)}>
                  {note()}
                </Text>
              )}
            </Show>
          </View>
        </Show>
        <Show when={said()}>{(words) => <EmptyLine text={words().text} top={words().top} width={PANE_WIDTH} />}</Show>
        <View y={HEADING_BLOCK}>
          <Posters
            items={state.titles()}
            columns={RESULT_COLUMNS}
            at={state.resultAt()}
            focused={state.zone() === 'results'}
            // The second line stays in view under the first: from the third on, the grid slides.
            top={Math.max(0, state.line() - 1)}
            w={SIZE.searchTileWidth}
            h={SIZE.searchTileHeight}
            step={LAYOUT.searchTileStep}
            lineStep={LAYOUT.searchRowStep}
            room={PANE_HEIGHT - HEADING_BLOCK}
            image={props.image}
          />
        </View>
      </View>
    </View>
  );
}
