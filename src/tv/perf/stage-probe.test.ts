import { describe, expect, it } from 'vitest';
import { probeStage, type ProbedStage } from './stage-probe';

/** A stage whose phases each take a set time on a hand-driven clock. */
function fakeStage(clock: { at: number }, cost: { animate: number; update: number; draw: number; upload: number }, counts: { quads: number; ops: number } = { quads: 40, ops: 6 }): ProbedStage {
  const renderer = {
    reset: () => void 0,
    render: () => void (clock.at += cost.draw),
    getQuadCount: () => counts.quads,
    getRenderOpCount: () => counts.ops,
  };
  return {
    renderer,
    updateAnimations: () => ((clock.at += cost.animate), true),
    drawFrame() {
      clock.at += cost.update;
      this.renderer.reset();
      this.renderer.render();
      clock.at += cost.upload;
    },
  };
}

describe('probeStage', () => {
  it('reports the renderer\'s own work per frame, by phase, a second after the last frame', () => {
    const clock = { at: 0 };
    const cost = { animate: 1, update: 2, draw: 3, upload: 0 };
    const lines: string[] = [];
    const timers: Array<() => void> = [];
    const stage = fakeStage(clock, cost);
    probeStage(stage, (l) => lines.push(l), () => clock.at, (f) => timers.push(f));
    for (let i = 0; i < 19; i++) stage.drawFrame(stage.updateAnimations());
    cost.upload = 20; // one frame uploads a texture
    stage.drawFrame(stage.updateAnimations());
    // Idle ticks step the animations without drawing: they are no frame.
    stage.updateAnimations();
    // A frame with nothing animating: drawn after a change, counted apart.
    cost.upload = 0;
    stage.updateAnimations();
    stage.drawFrame(false);
    expect(timers.length).toBe(1);
    timers[0]?.();
    expect(lines).toEqual([
      'stage: moving 20 frames, work p50 6 ms p95 6 ms max 26 ms (animate p95 1, update p95 2, draw p95 3, upload max 20); ' +
        'still 1 frames, work p50 6 ms p95 6 ms max 6 ms (animate p95 1, update p95 2, draw p95 3, upload max 0); 40 quads, 6 draw calls',
    ]);
    // The next burst starts clean.
    stage.drawFrame(stage.updateAnimations());
    timers[1]?.();
    expect(lines[1]).toContain('moving 1 frames');
    expect(lines[1]).toContain('still 0 frames');
  });

  it('reports the most quads and draw calls of the burst, and leaves the phases\' results alone', () => {
    const clock = { at: 0 };
    const counts = { quads: 10, ops: 2 };
    const lines: string[] = [];
    const timers: Array<() => void> = [];
    const stage = fakeStage(clock, { animate: 0, update: 0, draw: 0, upload: 0 }, counts);
    probeStage(stage, (l) => lines.push(l), () => clock.at, (f) => timers.push(f));
    expect(stage.updateAnimations()).toBe(true);
    stage.drawFrame(true);
    counts.quads = 90;
    counts.ops = 12;
    stage.drawFrame(true);
    counts.quads = 30;
    counts.ops = 3;
    stage.drawFrame(true);
    // A renderer that counts nothing (no frame drawn yet) reports none.
    stage.renderer.getQuadCount = () => null;
    stage.renderer.getRenderOpCount = () => null;
    stage.drawFrame(true);
    timers[0]?.();
    expect(lines[0]).toMatch(/90 quads, 12 draw calls$/);
  });

  it('does nothing without a WebGL stage, and uses the real timer by default', () => {
    expect(() => probeStage({}, () => {}, () => 0)).not.toThrow(); // the DOM renderer, under test
    const stage = fakeStage({ at: 0 }, { animate: 0, update: 0, draw: 0, upload: 0 });
    probeStage(stage, () => {}, () => 0);
    expect(() => stage.drawFrame(true)).not.toThrow();
  });
});
