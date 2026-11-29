/** @jsxImportSource @solidtv/solid */
// The top bar on the WebGL screens (the DOM's Nav, and its CSS under "Top tabs"): the logo, the tabs (the
// selected one underlined, the focused one a white pill), the clock. It lies over the tabs' content, which
// it shades at the top; which tab is selected and whether focus is in the bar is the shell's state
// (src/ui/shell/shell-state.ts). It covers no text of what lies under it, so nothing in it needs a z-index.
import { drawnSource } from '../picture';
import { For, Text, View, renderer } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { createClock } from '../../ui/shell/clock-state';
import { TABS, type TabId } from '../../ui/shell/shell-state';
import { sized } from '../sized';
import { lineY, normalLineHeight, runWidth, textStyle, type TypeToken } from '../text';
import { LOGO_KEY, SEARCH_MARK_KEY, logoImage, searchMark } from './drawn';

/** The CSS: a tab's ground and its colour change over 150 ms. */
const change = { duration: 150, easing: 'ease' };
/** The shade thins out to nothing at the bar's foot. */
const NO_SHADE = (COLOR.navShade & 0xffffff00) >>> 0;
/** A tab's ground while focus is elsewhere: the focused ground's colour, see-through. Between the two the
 * renderer then only ever draws that colour, thinner or fuller, as the page does from `transparent`. */
const NO_GROUND = (COLOR.text & 0xffffff00) >>> 0;
/** The tabs are centred in the bar, and a name in its tab (the CSS: align-items: center). */
const TAB_TOP = (SIZE.navHeight - SIZE.tabHeight) / 2;
/** A text centred in a box `height` tall, on the pixel row the page draws it on. */
const centred = (type: TypeToken, height: number) => lineY(type, (height - normalLineHeight(type)) / 2);

export interface TabBox {
  /** The tab's box, on the whole pixels the page paints it on. */
  x: number;
  w: number;
  /** Where its name starts, from the box's left: as the page's layout has it, between pixels as that may be. */
  name: number;
  /** The line under the selected tab, and the Search tab's icon: from the box's left, on whole pixels. */
  line: number;
  lineWidth: number;
}

/**
 * The tabs' boxes as the page lays them out: after the logo, one after the other, each as wide as what it
 * holds (`inner`: a name's width, or the icon's) and its padding. The layout runs on between pixels (the
 * logo's width is whatever its letters measure); each box is then painted with its edges on the nearest.
 */
export function tabBoxes(logoWidth: number, inner: number[]): TabBox[] {
  let at = SIZE.gutter + logoWidth + SIZE.navGap;
  return inner.map((held) => {
    const x = Math.round(at);
    const from = at + SIZE.tabPad;
    const box = { x, w: Math.round(from + held + SIZE.tabPad) - x, name: from - x, line: Math.round(from) - x, lineWidth: Math.round(from + held) - Math.round(from) };
    at = from + held + SIZE.tabPad + SIZE.tabsGap;
    return box;
  });
}

export interface TopBarProps {
  /** The selected tab, and whether focus is in the bar: then it is on that tab. */
  active: TabId;
  focused: boolean;
  /** The time; the worker's own clock unless given. */
  now?: (() => Date) | undefined;
}

export function TopBar(props: TopBarProps) {
  const logo = logoImage();
  const mark = renderer.createTexture('ImageTexture', { src: drawnSource(searchMark), key: SEARCH_MARK_KEY }) as never;
  const time = createClock(props.now);
  // A tab is as wide as its name, known once that is laid out (the Search tab: as its icon).
  const [held, setHeld] = createSignal<number[]>(TABS.map((tab) => (tab.id === 'search' ? SIZE.tabIcon : 0)));
  const boxes = createMemo(() => tabBoxes(logo.width, held()));
  return (
    <View w={CANVAS.width} h={SIZE.navHeight} colorTop={COLOR.navShade} colorBottom={NO_SHADE}>
      <View x={logo.x} y={logo.y} w={logo.w} h={logo.h} color={0xffffffff} texture={renderer.createTexture('ImageTexture', { src: drawnSource(logo.src), key: LOGO_KEY }) as never} />
      <For each={TABS}>
        {(tab, k) => {
          const box = () => boxes()[k()] as TabBox;
          const selected = () => props.active === tab.id;
          const focused = () => props.focused && selected();
          const ink = () => (focused() ? COLOR.onLight : selected() ? COLOR.text : COLOR.muted);
          return (
            // The transition before the colour it governs: they are applied in this order.
            <View x={box().x} y={TAB_TOP} w={box().w} h={SIZE.tabHeight} borderRadius={SIZE.tabHeight / 2} transition={{ color: change }} color={focused() ? COLOR.text : NO_GROUND}>
              {tab.id === 'search' ? (
                <View x={box().line} y={(SIZE.tabHeight - SIZE.tabIcon) / 2} w={SIZE.tabIcon} h={SIZE.tabIcon} texture={mark} transition={{ color: change }} color={ink()} />
              ) : (
                <Text
                  x={box().name}
                  y={centred(TYPE.tab, SIZE.tabHeight)}
                  transition={{ color: change }}
                  color={ink()}
                  {...textStyle(TYPE.tab)}
                  onEvent={{ loaded: sized((w) => held()[k()] !== runWidth(w) && setHeld(held().map((was, at) => (at === k() ? runWidth(w) : was)))) }}
                >
                  {tab.label}
                </Text>
              )}
              {/* The line under the selected tab, as wide as what the tab holds; not while focus is on it. */}
              <View
                x={box().line}
                y={SIZE.tabHeight - SIZE.tabLineBottom - SIZE.tabLine}
                w={box().lineWidth}
                h={SIZE.tabLine}
                borderRadius={SIZE.tabLine / 2}
                color={COLOR.accent}
                alpha={selected() && !focused() ? 1 : 0}
              />
            </View>
          );
        }}
      </For>
      {/* Against the gutter on the right, whatever the time's width. Only this text changes with the time. */}
      <Text x={CANVAS.width - SIZE.gutter} mountX={1} y={centred(TYPE.clock, SIZE.navHeight)} color={COLOR.muted} {...textStyle(TYPE.clock, time())}>
        {time()}
      </Text>
    </View>
  );
}
