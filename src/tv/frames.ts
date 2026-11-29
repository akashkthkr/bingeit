// When what was just made is on the screen. A frame asked for of the worker (requestAnimationFrame) does not
// say: between frames the renderer's loop mostly waits on a timer (an idle poll of ~15 ms), and asks for its
// next frame only once that timer has run, after the task that made a screen. A frame asked for in that task
// can then come before the renderer's: its callback runs before anything is drawn, and what it makes is
// drawn with the screen, in the very frame it was meant to follow. The renderer's own frames do say: each
// begins with a tick, and the tick after the one that drew what was made comes once it is drawn.
import { createContext, useContext } from 'solid-js';

/** Calls `run` once what is made now has been drawn; returns how to stop waiting. */
export type AfterDrawn = (run: () => void) => () => void;

/** The renderer, as it tells of its frames ('frameTick', at the start of each). */
export interface Ticking {
  on(event: 'frameTick', listener: () => void): void;
  off(event: 'frameTick', listener: () => void): void;
}

/** After the renderer's frames: at the start of its second frame from now, the first having drawn what
 * was made before it. Asked from a step run at a tick, at the start of the next: what that step makes is
 * drawn in the frame that tick begins. */
export function drawnBy(renderer: Ticking): AfterDrawn {
  let inTick = false;
  return (run) => {
    let ticks = inTick ? 1 : 0;
    const stop = () => renderer.off('frameTick', tick);
    function tick() {
      if (++ticks < 2) return;
      stop();
      inTick = true;
      try {
        run();
      } finally {
        inTick = false;
      }
    }
    renderer.on('frameTick', tick);
    return stop;
  };
}

/** Where no renderer tells of its frames (the screens under test): the next animation frame. */
const nextFrame: AfterDrawn = (run) => {
  const frame = requestAnimationFrame(() => run());
  return () => cancelAnimationFrame(frame);
};

/** The worker's start gives the renderer's (start.tsx). */
export const Frames = createContext<AfterDrawn>(nextFrame);

export const useAfterDrawn = (): AfterDrawn => useContext(Frames);
