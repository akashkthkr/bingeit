// Development builds: how much of each frame is the renderer's own work on the TV. The frame probe
// times the gap between frames; this times what Lightning does inside one, by phase: stepping the
// animations, updating the tree (layout, transforms, bounds), filling and issuing the draw calls, and
// uploading textures. Reported as "stage:" lines in the engine's log, a second after the last frame
// drawn, so a burst of keys reads as one line. Frames with something animating ("moving") are
// reported apart from the others.
import { summarise } from '../../ui/perf/frame-probe';

export interface ProbedStage {
  updateAnimations(): boolean;
  drawFrame(animating?: boolean): void;
  renderer: { reset(): void; render(): void; getQuadCount(): number | null; getRenderOpCount(): number | null };
}

const QUIET_MS = 1000;

interface Sample {
  work: number[];
  animate: number[];
  update: number[];
  draw: number[];
  upload: number[];
}
const empty = (): Sample => ({ work: [], animate: [], update: [], draw: [], upload: [] });

export function probeStage(stage: ProbedStage | Partial<ProbedStage>, log: (line: string) => void, now: () => number, later: (f: () => void, ms: number) => unknown = setTimeout): void {
  const { renderer } = stage;
  // The DOM renderer (under test) has no such stage: nothing to watch.
  if (!renderer || !stage.updateAnimations || !stage.drawFrame) return;
  let moving = empty();
  let still = empty();
  let quads = 0;
  let calls = 0;
  let pending = false;
  const describe = (name: string, s: Sample) => {
    const work = summarise(s.work);
    return `${name} ${work.frames} frames, work p50 ${work.p50} ms p95 ${work.p95} ms max ${work.max} ms (animate p95 ${summarise(s.animate).p95}, update p95 ${summarise(s.update).p95}, draw p95 ${summarise(s.draw).p95}, upload max ${summarise(s.upload).max})`;
  };
  const report = () => {
    pending = false;
    log(`stage: ${describe('moving', moving)}; ${describe('still', still)}; ${quads} quads, ${calls} draw calls`);
    moving = empty();
    still = empty();
    quads = 0;
    calls = 0;
  };

  // Stepped on every tick, drawn or not: only the step before a drawn frame belongs to that frame.
  let animateMs = 0;
  const animate = stage.updateAnimations.bind(stage);
  stage.updateAnimations = () => {
    const start = now();
    const active = animate();
    animateMs = now() - start;
    return active;
  };
  // Inside a frame: the tree is updated, then the renderer is reset, filled and told to draw; uploads
  // come after.
  let resetAt = 0;
  let drawnAt = 0;
  const reset = renderer.reset.bind(renderer);
  renderer.reset = () => {
    resetAt = now();
    reset();
  };
  const render = renderer.render.bind(renderer);
  renderer.render = () => {
    render();
    drawnAt = now();
  };
  const draw = stage.drawFrame.bind(stage);
  stage.drawFrame = (animating) => {
    const start = now();
    draw(animating);
    const end = now();
    const sample = animating ? moving : still;
    sample.work.push(animateMs + end - start);
    sample.animate.push(animateMs);
    sample.update.push(resetAt - start);
    sample.draw.push(drawnAt - resetAt);
    sample.upload.push(end - drawnAt);
    quads = Math.max(quads, renderer.getQuadCount() ?? 0);
    calls = Math.max(calls, renderer.getRenderOpCount() ?? 0);
    if (!pending) {
      pending = true;
      later(report, QUIET_MS);
    }
  };
}
