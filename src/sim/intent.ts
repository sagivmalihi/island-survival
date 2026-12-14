import type { Intent } from './types';

/** An Intent that does nothing: stand still, no attack, no teleport. */
export function idleIntent(): Intent {
  return { moveX: 0, moveZ: 0, attack: false, teleportTo: null };
}

function finiteOr0(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/**
 * Makes any Intent safe to apply: non-finite numbers become 0 and a move vector longer
 * than 1 is scaled down to length 1. step() runs every Intent through this, so callers
 * (input, AI, network) cannot make a character faster than MOVE_SPEED.
 */
export function sanitizeIntent(intent: Intent): Intent {
  let moveX = finiteOr0(intent.moveX);
  let moveZ = finiteOr0(intent.moveZ);
  const length = Math.hypot(moveX, moveZ);
  if (length > 1) {
    moveX /= length;
    moveZ /= length;
  }
  const t = intent.teleportTo;
  const teleportTo =
    t !== null && Number.isFinite(t.x) && Number.isFinite(t.z) ? { x: t.x, z: t.z } : null;
  return { moveX, moveZ, attack: intent.attack, teleportTo };
}
