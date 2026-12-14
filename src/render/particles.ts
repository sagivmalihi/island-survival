/**
 * Cartoon particle effects as pure data: the knock-out poof (cloud puffs and stars), hit
 * stars, pickup sparkles and the respawn ring. A burst is a list of particles whose motion is
 * a closed-form function of age, so any moment of an effect can be drawn exactly (gallery
 * screenshots) and tested. Spread comes from a seed, never Math.random.
 */
import { createRandom } from './hash';

export type ParticleShape = 'puff' | 'star' | 'spark';
/** How a particle's size changes over its life. */
export type SizeCurve = 'puff' | 'shrink';

export type Particle = {
  shape: ParticleShape;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Downward acceleration, m/s². */
  gravity: number;
  /** Air drag per second (0 = none); slows the starting velocity. */
  drag: number;
  /** Seconds the particle lives (after its delay). */
  life: number;
  /** Seconds before it appears. */
  delay: number;
  /** Full size in metres. */
  size: number;
  /** Spin, radians per second. */
  spin: number;
  color: number;
  curve: SizeCurve;
};

export type ParticleFrame = { x: number; y: number; z: number; scale: number; rotation: number };

/** Where a particle is at `age` seconds after its burst, or null if not visible then. */
export function particleAt(p: Particle, age: number): ParticleFrame | null {
  const t = age - p.delay;
  if (!(t >= 0) || t >= p.life) return null;
  const travel = p.drag > 0 ? (1 - Math.exp(-p.drag * t)) / p.drag : t;
  const life = t / p.life;
  let s: number;
  if (p.curve === 'puff') {
    const grow = Math.min(1, life / 0.16);
    const fade = life < 0.5 ? 1 : 1 - (life - 0.5) / 0.5;
    s = (1 - (1 - grow) * (1 - grow)) * fade * fade * (3 - 2 * fade);
  } else {
    s = Math.min(1, life / 0.08) * (1 - life);
  }
  return {
    x: p.x + p.vx * travel,
    y: p.y + p.vy * travel - 0.5 * p.gravity * t * t,
    z: p.z + p.vz * travel,
    scale: p.size * s,
    rotation: p.spin * t,
  };
}

/** Seconds until every particle of a burst is gone. */
export function burstDuration(particles: readonly Particle[]): number {
  let end = 0;
  for (const p of particles) end = Math.max(end, p.delay + p.life);
  return end;
}

const PUFF_COLORS = [0xffffff, 0xf4f1ff, 0xe9edf5, 0xffffff];
const STAR_COLORS = [0xffd93b, 0xffe66b, 0xffc21a];

/** The knock-out poof: a burst of soft cloud puffs and a ring of spinning yellow stars. */
export function poofBurst(x: number, y: number, z: number, seed: number): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  const puffs = 16;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2 + rand() * 0.4;
    const up = rand();
    const speed = 2.2 + rand() * 1.8;
    out.push({
      shape: 'puff',
      x: x + Math.sin(a) * 0.15,
      y: y - 0.3 + up * 0.9,
      z: z + Math.cos(a) * 0.15,
      vx: Math.sin(a) * speed,
      vy: 0.6 + up * 2.2,
      vz: Math.cos(a) * speed,
      gravity: 0,
      drag: 4.5,
      life: 0.75 + rand() * 0.35,
      delay: rand() * 0.05,
      size: 0.42 + rand() * 0.3,
      spin: 0,
      color: PUFF_COLORS[i % PUFF_COLORS.length] ?? 0xffffff,
      curve: 'puff',
    });
  }
  const stars = 8;
  for (let i = 0; i < stars; i++) {
    const a = (i / stars) * Math.PI * 2 + rand() * 0.3;
    const speed = 2.6 + rand() * 1.4;
    out.push({
      shape: 'star',
      x,
      y: y + 0.4,
      z,
      vx: Math.sin(a) * speed,
      vy: 3.6 + rand() * 1.8,
      vz: Math.cos(a) * speed,
      gravity: 7,
      drag: 0.6,
      life: 0.95 + rand() * 0.3,
      delay: 0.03,
      size: 0.24 + rand() * 0.1,
      spin: (rand() < 0.5 ? -1 : 1) * (5 + rand() * 4),
      color: STAR_COLORS[i % STAR_COLORS.length] ?? 0xffd93b,
      curve: 'shrink',
    });
  }
  return out;
}

/** Little stars around the head of someone who was hit. */
export function hitBurst(x: number, y: number, z: number, seed: number): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand();
    out.push({
      shape: 'star',
      x,
      y,
      z,
      vx: Math.sin(a) * 1.8,
      vy: 1.2 + rand() * 1.2,
      vz: Math.cos(a) * 1.8,
      gravity: 3,
      drag: 2,
      life: 0.45 + rand() * 0.15,
      delay: 0,
      size: 0.16,
      spin: 8,
      color: i % 2 === 0 ? 0xffffff : 0xffe14a,
      curve: 'shrink',
    });
  }
  return out;
}

/** A fountain of sparkles (pickups, coins), in the given colours. */
export function sparkleBurst(
  x: number,
  y: number,
  z: number,
  seed: number,
  colors: readonly number[],
  count = 14,
): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const speed = 0.8 + rand() * 1.6;
    out.push({
      shape: 'spark',
      x,
      y,
      z,
      vx: Math.sin(a) * speed,
      vy: 2.2 + rand() * 2.4,
      vz: Math.cos(a) * speed,
      gravity: 5,
      drag: 1.5,
      life: 0.55 + rand() * 0.35,
      delay: rand() * 0.08,
      size: 0.11 + rand() * 0.08,
      spin: 6,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffffff,
      curve: 'shrink',
    });
  }
  return out;
}

/** A ring of sparkles rising around the feet (respawn, teleport arrival). */
export function ringBurst(x: number, z: number, seed: number, colors: readonly number[]): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    out.push({
      shape: 'spark',
      x: x + Math.sin(a) * 0.7,
      y: 0.1,
      z: z + Math.cos(a) * 0.7,
      vx: Math.sin(a) * 0.4,
      vy: 1.8 + rand() * 1.2,
      vz: Math.cos(a) * 0.4,
      gravity: 0,
      drag: 1.2,
      life: 0.7 + rand() * 0.2,
      delay: rand() * 0.1,
      size: 0.13,
      spin: 5,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffffff,
      curve: 'shrink',
    });
  }
  return out;
}
