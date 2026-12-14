/** Angle helpers for interpolation and camera follow. Pure functions, unit-tested. */

/** Wraps an angle into (-π, π]. */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Interpolates from angle `a` to `b` along the shorter way round. */
export function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Turn speed of the camera toward the player's facing, in radians per second. */
const CAMERA_FOLLOW_RATE = 2.2;

/**
 * Next camera yaw. The camera swings behind the player only as much as the player is
 * walking away from it: walking straight ahead or turning while walking ahead swings it;
 * walking sideways (strafing) or toward the camera does not, which avoids the "running in
 * circles" feedback loop of camera-relative controls.
 */
export function followCameraYaw(
  cameraYaw: number,
  playerFacing: number,
  playerIsMoving: boolean,
  dtSeconds: number,
): number {
  if (!playerIsMoving) return cameraYaw;
  const diff = wrapAngle(playerFacing - cameraYaw);
  const forwardness = Math.max(0, Math.cos(diff));
  const maxTurn = CAMERA_FOLLOW_RATE * forwardness * dtSeconds;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
  return wrapAngle(cameraYaw + turn);
}
