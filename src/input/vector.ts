/**
 * Pure math for turning device input into a world-space move vector. No DOM here, so it is
 * unit-tested directly (tests/input/vector.test.ts).
 */

/**
 * A screen-space stick direction: x is right on screen, y is "forward" (up on the stick,
 * W on the keyboard). Length 0..1.
 */
export type Stick = { x: number; y: number };

export const ZERO_STICK: Stick = { x: 0, y: 0 };

/** Scales a vector down to length 1 if it is longer. */
export function clampLength(v: Stick): Stick {
  const length = Math.hypot(v.x, v.y);
  return length > 1 ? { x: v.x / length, y: v.y / length } : v;
}

/** Adds several sticks (keyboard + touch) and clamps the result to length 1. */
export function combineSticks(...sticks: Stick[]): Stick {
  let x = 0;
  let y = 0;
  for (const s of sticks) {
    x += s.x;
    y += s.y;
  }
  return clampLength({ x, y });
}

/**
 * Converts a finger offset from the joystick centre (pixels, screen y down) into a Stick.
 * Inside `deadzone` (fraction of the radius) the stick reads zero; beyond it the value
 * ramps smoothly from 0 to 1 at the rim.
 */
export function stickFromOffset(dx: number, dy: number, radius: number, deadzone: number): Stick {
  const length = Math.hypot(dx, dy);
  if (radius <= 0 || length === 0) return ZERO_STICK;
  const normalized = Math.min(length / radius, 1);
  if (normalized <= deadzone) return ZERO_STICK;
  const magnitude = (normalized - deadzone) / (1 - deadzone);
  return { x: (dx / length) * magnitude, y: (-dy / length) * magnitude };
}

/**
 * Rotates a camera-relative stick into a world-space move vector (x, z) for the Intent.
 *
 * The camera looks along yaw `cameraYaw` (forward = (sin yaw, cos yaw) in x/z, the same
 * convention as Character.facing). Stick up moves along the camera's forward; stick right
 * moves to the right of the screen, which is (-cos yaw, sin yaw) in world space.
 */
export function cameraRelativeToWorld(stick: Stick, cameraYaw: number): { x: number; z: number } {
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  return {
    x: stick.y * sin - stick.x * cos,
    z: stick.y * cos + stick.x * sin,
  };
}
