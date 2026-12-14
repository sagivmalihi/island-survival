/**
 * Small ground-plane helpers shared by the rules and the brains.
 *
 * Yaw convention (same as Character.facing): forward is (sin(yaw), cos(yaw)) in (x, z).
 */
import type { Vec2 } from './types';

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Turns -0 into 0. JSON writes -0 as 0, so a -0 kept in GameState would make a saved and
 * restored game differ from the original (Object.is(-0, 0) is false, and atan2 tells them
 * apart). Every angle and velocity the sim stores goes through this.
 */
export function noNegativeZero(n: number): number {
  return n + 0;
}

/** Yaw that looks from `from` toward `to`. */
export function yawTo(from: Vec2, to: Vec2): number {
  return noNegativeZero(Math.atan2(to.x - from.x, to.z - from.z));
}

/** Smallest signed difference a - b between two yaws, in [-PI, PI]. */
export function yawDifference(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
