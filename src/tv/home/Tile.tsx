/** @jsxImportSource @solidtv/solid */
// A poster in a row (the DOM's Tile). What it shows widened is drawn over it by the row's one Wide; the
// tile itself only grows its ground and stands aside.
import { Show, Text, View, renderer } from '@solidtv/solid';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { Progress } from '../../ui/browse/Tile';
import { KIND_NAME } from '../../ui/browse/describe';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { textStyle } from '../text';
import { ProgressFoot, widen } from './Wide';
import { rankImage } from './rank';

const R = SIZE.tileRadius;
const aside = { x: widen };

export interface TileProps {
  card: TitleCard;
  /** Where it sits in its row (design units). */
  x: number;
  wide: boolean;
  /** In or near the screen: only these glide aside when a tile widens; the rest are simply placed. */
  near: boolean;
  rank?: number | undefined;
  progress?: Progress | undefined;
  kindChip?: boolean;
  image(url: string, hint?: Hint): string;
}

export function Tile(props: TileProps) {
  const left = props.rank ? SIZE.rankWidth : 0;
  const w = () => (props.wide ? SIZE.tileWideWidth : SIZE.tileWidth);
  const rank = props.rank ? rankImage(props.rank) : undefined;
  return (
    <View x={props.x} w={left + w()} h={SIZE.tileHeight} transition={props.near ? aside : false}>
      {/* Drawn in the worker, given as a texture: the binding's src takes URLs only. */}
      <Show when={rank}>{(r) => <View x={r().x} y={r().y} w={r().w} h={r().h} color={0xffffffff} texture={renderer.createTexture('ImageTexture', { src: r().src }) as never} />}</Show>
      <View x={left} w={w()} h={SIZE.tileHeight} color={COLOR.surface} borderRadius={R} transition={{ w: widen }} />
      <Show
        when={props.card.poster}
        fallback={
          <View x={left} w={SIZE.tileWidth} h={SIZE.tileHeight} colorTop={COLOR.surface2} colorBottom={COLOR.surface} borderRadius={R}>
            <Text x={14} y={SIZE.tileHeight - 14} mountY={1} maxWidth={SIZE.tileWidth - 28} color={COLOR.text} {...textStyle(TYPE.fallback, props.card.name)}>
              {props.card.name}
            </Text>
          </View>
        }
      >
        {(poster) => <View x={left} w={SIZE.tileWidth} h={SIZE.tileHeight} src={props.image(poster())} borderRadius={R} />}
      </Show>
      <Show when={props.kindChip && props.card.kind !== 'movie'}>
        {/* Aligned, so the layout heeds the text's top margin; CSS's letter spacing also follows the last letter. */}
        <View x={left + SIZE.chipInset} y={SIZE.chipInset} display="flex" alignItems="flexStart" color={COLOR.chipGround} borderRadius={SIZE.badgeRadius} alpha={props.wide ? 0 : 1}>
          <Text marginTop={SIZE.chipPadY} marginBottom={SIZE.chipPadY} marginLeft={SIZE.chipPadX} marginRight={SIZE.chipPadX + TYPE.chip.spacing} color={COLOR.text} {...textStyle(TYPE.chip)}>
            {KIND_NAME[props.card.kind].toUpperCase()}
          </Text>
        </View>
      </Show>
      <Show when={props.progress}>
        {(p) => (
          <View x={left}>
            <ProgressFoot progress={p()} w={SIZE.tileWidth} />
          </View>
        )}
      </Show>
    </View>
  );
}
