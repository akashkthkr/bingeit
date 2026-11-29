/** @jsxImportSource @solidtv/solid */
// A person's titles on the WebGL screens (the DOM's PersonPage, with the same behaviour from
// person-state): their initials on a circle, role, name and how many titles; then the titles five across.
import { Show, Text, View } from '@solidtv/solid';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { faceColour, initials } from '../../ui/title/faces';
import { PERSON_COLUMNS, createPersonState, type PersonStateProps } from '../../ui/title/person-state';
import type { Hint } from '../images/hint';
import { useKeys } from '../keys';
import { EmptyLine, Posters } from '../Posters';
import { lineY, normalLineHeight, textStyle } from '../text';
import { rgba } from './Sections';

const FACE = SIZE.personHeadFace;
/** Beside the circle, one under the other: the role, the name, and the count under its margin. */
const NAME_TOP = normalLineHeight(TYPE.kind);
const COUNT_TOP = NAME_TOP + normalLineHeight(TYPE.personHeadName) + SIZE.personCountTop;
/** The three are centred on the circle (the CSS: align-items: center). */
const WORDS_TOP = (FACE - (COUNT_TOP + normalLineHeight(TYPE.personHeadCount))) / 2;
/** The titles run from one gutter to the other, and down to the foot of the screen (the CSS: .person-grid). */
const GRID_WIDTH = CANVAS.width - 2 * SIZE.gutter;
const GRID_ROOM = CANVAS.height - SIZE.personGridTop;

export interface PersonPageProps extends PersonStateProps {
  image(url: string, hint?: Hint): string;
  /** False while another screen is on top. */
  enabled(): boolean;
}

export function PersonPage(props: PersonPageProps) {
  const state = createPersonState(props);
  useKeys(state.key, props.enabled, true);
  return (
    <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg}>
      <View x={SIZE.gutter} y={SIZE.personHeadTop}>
        <View w={FACE} h={FACE} color={rgba(faceColour(props.person.name))} borderRadius={FACE / 2}>
          <Text x={FACE / 2} mountX={0.5} y={lineY(TYPE.personHeadFace, (FACE - normalLineHeight(TYPE.personHeadFace)) / 2)} color={COLOR.onFace} {...textStyle(TYPE.personHeadFace, initials(props.person.name))}>
            {initials(props.person.name)}
          </Text>
        </View>
        <View x={FACE + SIZE.personHeadGap} y={WORDS_TOP}>
          <Text y={lineY(TYPE.kind, 0)} color={COLOR.accent} {...textStyle(TYPE.kind)}>
            {props.person.role.toUpperCase()}
          </Text>
          <Text y={lineY(TYPE.personHeadName, NAME_TOP)} color={COLOR.text} {...textStyle(TYPE.personHeadName, props.person.name)}>
            {props.person.name}
          </Text>
          <Text y={lineY(TYPE.personHeadCount, COUNT_TOP)} color={COLOR.muted} {...textStyle(TYPE.personHeadCount)}>
            {state.count()}
          </Text>
        </View>
      </View>
      <View x={SIZE.gutter} y={SIZE.personGridTop}>
        <Show when={state.none()}>{(text) => <EmptyLine text={text()} top={0} width={GRID_WIDTH} />}</Show>
        <Posters
          items={state.titles() ?? []}
          columns={PERSON_COLUMNS}
          at={state.titleAt()}
          focused
          // The focused line is the one at the top, whole. (On the page, focus on a later line sat in the
          // second one, most of which lies under the foot of the screen.)
          top={state.line()}
          w={SIZE.tileWidth}
          h={SIZE.tileHeight}
          step={LAYOUT.tileStep}
          lineStep={LAYOUT.personGridStep}
          room={GRID_ROOM}
          image={props.image}
        />
      </View>
    </View>
  );
}
