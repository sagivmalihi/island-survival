import { describe, expect, it } from 'vitest';
import { MAX_FENCE_WAIT_MS, createFramePacer, type FenceGl } from '../../src/render/framePacer';

/** A fake GPU: fences signal when `finish()` is called. */
function fakeGl() {
  const live = new Set<object>();
  const signalled = new Set<object>();
  let flushes = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    SYNC_STATUS: 0x9114,
    SIGNALED: 0x9119,
    fenceSync: () => {
      const f = {};
      live.add(f);
      return f;
    },
    getSyncParameter: (f: WebGLSync) => (signalled.has(f) ? 0x9119 : 0x9118),
    deleteSync: (f: WebGLSync | null) => {
      if (f !== null) live.delete(f);
    },
    flush: () => {
      flushes++;
    },
  } as unknown as FenceGl;
  return {
    gl,
    finish: () => {
      for (const f of live) signalled.add(f);
    },
    live: () => live.size,
    flushes: () => flushes,
  };
}

describe('frame pacer', () => {
  it('draws every frame when the GPU keeps up', () => {
    const gpu = fakeGl();
    const pacer = createFramePacer(gpu.gl, () => 0);
    for (let i = 0; i < 5; i++) {
      expect(pacer.ready()).toBe(true);
      pacer.submitted();
      gpu.finish();
    }
    expect(gpu.flushes()).toBe(5);
  });

  it('skips frames while the GPU is still busy, then draws again', () => {
    const gpu = fakeGl();
    let t = 0;
    const pacer = createFramePacer(gpu.gl, () => t);
    pacer.submitted();
    t += 16;
    expect(pacer.ready()).toBe(false);
    t += 16;
    expect(pacer.ready()).toBe(false);
    gpu.finish();
    expect(pacer.ready()).toBe(true);
    expect(gpu.live()).toBe(0);
  });

  it('never waits more than MAX_FENCE_WAIT_MS on a fence that does not signal', () => {
    const gpu = fakeGl();
    let t = 0;
    const pacer = createFramePacer(gpu.gl, () => t);
    pacer.submitted();
    t += MAX_FENCE_WAIT_MS - 1;
    expect(pacer.ready()).toBe(false);
    t += 2;
    expect(pacer.ready()).toBe(true);
    // The stuck fence is dropped and pacing goes on normally with the next frame.
    expect(gpu.live()).toBe(0);
    pacer.submitted();
    t += 16;
    expect(pacer.ready()).toBe(false);
    gpu.finish();
    expect(pacer.ready()).toBe(true);
  });

  it('forgets the fence when the context is lost', () => {
    const gpu = fakeGl();
    const pacer = createFramePacer(gpu.gl, () => 0);
    pacer.submitted();
    pacer.reset();
    expect(pacer.ready()).toBe(true);
  });

  it('keeps one fence at most', () => {
    const gpu = fakeGl();
    const pacer = createFramePacer(gpu.gl, () => 0);
    pacer.submitted();
    pacer.submitted();
    expect(gpu.live()).toBe(1);
  });
});
