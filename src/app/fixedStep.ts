/**
 * Fixed-timestep accumulator: turns irregular animation frames into a whole number of
 * simulation ticks, plus an interpolation factor for rendering. Pure logic, unit-tested.
 */

export type FixedStepper = {
  /** Feed the frame time (ms, e.g. from requestAnimationFrame). Returns how many ticks to run now. */
  advance(nowMs: number): number;
  /** 0..1: how far the frame time is between the last tick and the next one. */
  alpha(): number;
  /** Seconds since the previous frame, after clamping. */
  frameSeconds(): number;
};

export type FixedStepperOptions = {
  tickSeconds: number;
  /** Never run more ticks than this in one frame; the rest of the backlog is dropped. */
  maxTicksPerFrame: number;
  /** A longer gap (tab in background, debugger) counts as this long. */
  maxFrameSeconds: number;
};

/** Absorbs floating-point drift, so 60 frames of 1/60 s give exactly 30 ticks, not 29. */
const EPSILON = 1e-9;

export function createFixedStepper(options: FixedStepperOptions): FixedStepper {
  const { tickSeconds, maxTicksPerFrame, maxFrameSeconds } = options;
  let lastMs: number | null = null;
  let accumulator = 0;
  let frame = 0;

  return {
    advance(nowMs) {
      if (lastMs === null) {
        lastMs = nowMs;
        frame = 0;
        return 0;
      }
      frame = Math.min(Math.max(0, (nowMs - lastMs) / 1000), maxFrameSeconds);
      lastMs = nowMs;
      accumulator += frame;
      let ticks = 0;
      while (accumulator + EPSILON >= tickSeconds && ticks < maxTicksPerFrame) {
        accumulator = Math.max(0, accumulator - tickSeconds);
        ticks++;
      }
      // Too slow to keep up: drop the backlog instead of spiralling.
      if (accumulator + EPSILON >= tickSeconds) accumulator = 0;
      return ticks;
    },
    alpha: () => accumulator / tickSeconds,
    frameSeconds: () => frame,
  };
}
