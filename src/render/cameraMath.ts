/**
 * Camera and light placement maths: the third-person follow camera and the sun's shadow
 * box that travels with the player. Pure functions, unit-tested; index.ts applies them.
 */
import { followCameraYaw } from './angles';
import { smoothing } from './animation';

export type Vec3 = { x: number; y: number; z: number };
export type CameraPlacement = { eye: Vec3; target: Vec3 };

/** Metres behind the player (horizontally). */
export const CAMERA_DISTANCE = 6.6;
/** Camera height above the ground. */
export const CAMERA_HEIGHT = 3.7;
/** The camera looks at a point this far ahead of the player... */
export const CAMERA_LOOK_AHEAD = 2.4;
/** ...at this height, so more of the world ahead is on screen than sky or ground. */
export const CAMERA_LOOK_HEIGHT = 1.35;
/** The camera never goes lower than this above the ground. */
export const CAMERA_MIN_HEIGHT = 0.8;
/** How quickly the camera catches up with the player (per second). */
const FOCUS_RATE = 14;
/** A jump longer than this (teleport, respawn) moves the camera at once instead of gliding. */
export const CAMERA_SNAP_DISTANCE = 6;

export type FollowRig = { yaw: number; fx: number; fz: number; ready: boolean };

export function createFollowRig(yaw: number): FollowRig {
  return { yaw, fx: 0, fz: 0, ready: false };
}

/**
 * Moves the rig toward the player's pose. The yaw swings lazily behind a player who walks
 * away from the camera (see followCameraYaw); the focus point glides after the player and
 * jumps when the player teleports.
 */
export function updateFollowRig(
  rig: FollowRig,
  pose: { x: number; z: number; facing: number },
  moving: boolean,
  dt: number,
): void {
  if (!Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return;
  const jump = Math.hypot(pose.x - rig.fx, pose.z - rig.fz);
  if (!rig.ready || jump > CAMERA_SNAP_DISTANCE) {
    rig.fx = pose.x;
    rig.fz = pose.z;
    rig.ready = true;
  } else {
    const k = smoothing(FOCUS_RATE, dt);
    rig.fx += (pose.x - rig.fx) * k;
    rig.fz += (pose.z - rig.fz) * k;
  }
  if (Number.isFinite(pose.facing)) rig.yaw = followCameraYaw(rig.yaw, pose.facing, moving, dt);
}

/** Camera eye and look-at target for the rig, above a ground of height `groundY`. */
export function followPlacement(rig: FollowRig, groundY = 0): CameraPlacement {
  const sin = Math.sin(rig.yaw);
  const cos = Math.cos(rig.yaw);
  return {
    eye: {
      x: rig.fx - sin * CAMERA_DISTANCE,
      y: Math.max(groundY + CAMERA_MIN_HEIGHT, groundY + CAMERA_HEIGHT),
      z: rig.fz - cos * CAMERA_DISTANCE,
    },
    target: {
      x: rig.fx + sin * CAMERA_LOOK_AHEAD,
      y: CAMERA_LOOK_HEIGHT,
      z: rig.fz + cos * CAMERA_LOOK_AHEAD,
    },
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/**
 * Snaps `p` to the shadow map's texel grid as seen from a directional light shining along
 * `-toLight`, so shadows stay still (no shimmering) while their box follows the player.
 * Only the two axes across the light are snapped; depth along the light is kept.
 */
export function snapToLightTexels(p: Vec3, toLight: Vec3, texel: number): Vec3 {
  if (!(texel > 0)) return p;
  const f = normalize({ x: -toLight.x, y: -toLight.y, z: -toLight.z });
  // right = f x up, upInLight = right x f
  let r = { x: -f.z, y: 0, z: f.x };
  if (Math.hypot(r.x, r.z) < 1e-6) r = { x: 1, y: 0, z: 0 };
  r = normalize(r);
  const u = normalize({ x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x });
  const a = Math.round(dot(p, r) / texel) * texel;
  const b = Math.round(dot(p, u) / texel) * texel;
  const c = dot(p, f);
  return {
    x: r.x * a + u.x * b + f.x * c,
    y: r.y * a + u.y * b + f.y * c,
    z: r.z * a + u.z * b + f.z * c,
  };
}
