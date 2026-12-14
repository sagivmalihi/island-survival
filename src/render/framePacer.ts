/**
 * Keeps at most one frame waiting on the GPU.
 *
 * requestAnimationFrame does not always wait for the GPU: when drawing is slower than the
 * display (an old tablet, or software WebGL in tests), frames queue up and the picture lags
 * seconds behind the game. After each frame we drop a fence into the command stream and only
 * draw the next frame once the GPU has passed it. A GPU that keeps up passes every fence
 * before the next frame, so nothing is skipped there.
 */

/** The part of WebGL2 the pacer needs (a fake in tests). */
export type FenceGl = Pick<
  WebGL2RenderingContext,
  | 'fenceSync'
  | 'getSyncParameter'
  | 'deleteSync'
  | 'flush'
  | 'SYNC_GPU_COMMANDS_COMPLETE'
  | 'SYNC_STATUS'
  | 'SIGNALED'
>;

export type FramePacer = {
  /** True if a new frame may be drawn now. */
  ready(): boolean;
  /** Call right after drawing a frame. */
  submitted(): void;
  /** Forget the pending fence (the context was lost or restored). */
  reset(): void;
};

/** After this long, draw anyway: a fence that never signals must not freeze the picture. */
export const MAX_FENCE_WAIT_MS = 2000;

export function createFramePacer(gl: FenceGl, now: () => number): FramePacer {
  let fence: WebGLSync | null = null;
  let since = 0;
  const clear = (): void => {
    if (fence !== null) gl.deleteSync(fence);
    fence = null;
  };
  return {
    ready() {
      if (fence === null) return true;
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED || now() - since > MAX_FENCE_WAIT_MS) {
        clear();
        return true;
      }
      return false;
    },
    submitted() {
      clear();
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      since = now();
      gl.flush();
    },
    reset() {
      // The old fence belongs to a dead context: do not touch it.
      fence = null;
    },
  };
}
