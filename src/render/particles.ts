/**
 * Cartoon particle effects as pure data: the knock-out poof (cloud puffs and stars), hit
 * stars, pickup sparkles and the respawn ring. A burst is a list of particles whose motion is
 * a closed-form function of age, so any moment of an effect can be drawn exactly (gallery
 * screenshots) and tested. Spread comes from a seed, never Math.random.
 */
import { createRandom } from './hash';

/**
 * 'puff' cloud ball, 'star' five-pointed star, 'spark' small diamond, 'ring' a flat glowing
 * ring on the ground (shock waves), 'glow' a soft glowing ball (flashes), 'bubble' an air
 * bubble under the sea.
 */
export type ParticleShape = 'puff' | 'star' | 'spark' | 'ring' | 'glow' | 'bubble';
/** Shapes drawn glowing (additive): they fade out by darkening, see `fade`. */
export const GLOWING_SHAPES: readonly ParticleShape[] = ['ring', 'glow'];
/**
 * How a particle's size changes over its life: 'puff' grows fast and shrinks late, 'shrink'
 * pops in and shrinks away, 'grow' starts small and grows to full size (shock waves).
 */
export type SizeCurve = 'puff' | 'shrink' | 'grow';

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
  /**
   * Swirl: the particle also turns around the vertical axis through (cx, cz) at `rate`
   * radians per second, so radial motion becomes a spiral (teleport swirls).
   */
  orbit?: { cx: number; cz: number; rate: number };
  /** For glowing shapes: darken (fade out) toward the end of its life. */
  fade?: boolean;
};

export type ParticleFrame = {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  /** 0..1 brightness (1 unless the particle fades). */
  light: number;
};

/** Where a particle is at `age` seconds after its burst, or null if not visible then. */
export function particleAt(p: Particle, age: number): ParticleFrame | null {
  const t = age - p.delay;
  if (!(t >= 0) || t >= p.life) return null;
  const travel = p.drag > 0 ? (1 - Math.exp(-p.drag * t)) / p.drag : t;
  const life = t / p.life;
  let s: number;
  switch (p.curve) {
    case 'puff': {
      const grow = Math.min(1, life / 0.16);
      const fade = life < 0.5 ? 1 : 1 - (life - 0.5) / 0.5;
      s = (1 - (1 - grow) * (1 - grow)) * fade * fade * (3 - 2 * fade);
      break;
    }
    case 'shrink':
      s = Math.min(1, life / 0.08) * (1 - life);
      break;
    case 'grow': {
      const u = 1 - life;
      s = 0.15 + 0.85 * (1 - u * u * u);
      break;
    }
  }
  let x = p.x + p.vx * travel;
  let z = p.z + p.vz * travel;
  if (p.orbit !== undefined) {
    const a = p.orbit.rate * t;
    const dx = x - p.orbit.cx;
    const dz = z - p.orbit.cz;
    x = p.orbit.cx + dx * Math.cos(a) - dz * Math.sin(a);
    z = p.orbit.cz + dx * Math.sin(a) + dz * Math.cos(a);
  }
  return {
    x,
    y: p.y + p.vy * travel - 0.5 * p.gravity * t * t,
    z,
    scale: p.size * s,
    rotation: p.spin * t,
    light: p.fade === true ? (1 - life) * (1 - life) : 1,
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

/** Colours of the explosion's clouds: white and cream with a little sunny yellow, no fire. */
const BOOM_PUFFS = [0xffffff, 0xfff4d6, 0xffe9a0, 0xffffff, 0xffd59a, 0xf4f1ff];
const BOOM_STARS = [0xffd93b, 0xffffff, 0xff9f3b, 0xffe66b];

/**
 * A big cartoon boom on the ground at (x, z), as wide as `radius` (the splash radius): a
 * bright flash, a shock-wave ring, a ball of cream and white clouds rolling out, and stars
 * flying off. No fire, no debris.
 */
export function explosionBurst(x: number, z: number, radius: number, seed: number): Particle[] {
  const rand = createRandom(seed);
  const k = Math.min(3, Math.max(0.4, Number.isFinite(radius) ? radius / 2.5 : 1));
  const out: Particle[] = [
    {
      shape: 'glow',
      x,
      y: 0.9 * k,
      z,
      vx: 0,
      vy: 0.6,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.32,
      delay: 0,
      size: 2.4 * k,
      spin: 0,
      color: 0xfff2b0,
      curve: 'shrink',
      fade: true,
    },
    {
      shape: 'ring',
      x,
      y: 0.08,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.5,
      delay: 0.02,
      size: Number.isFinite(radius) && radius > 0 ? Math.min(radius, 7.5) * 1.15 : 2.8,
      spin: 0,
      color: 0xfff0b0,
      curve: 'grow',
      fade: true,
    },
  ];
  const puffs = 22;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2 + rand() * 0.5;
    const up = rand();
    const speed = (2.6 + rand() * 2.2) * k;
    out.push({
      shape: 'puff',
      x: x + Math.sin(a) * 0.3 * k,
      y: (0.3 + up * 1.2) * k,
      z: z + Math.cos(a) * 0.3 * k,
      vx: Math.sin(a) * speed,
      vy: (0.8 + up * 2.6) * k,
      vz: Math.cos(a) * speed,
      gravity: 0,
      drag: 3.6,
      life: 0.95 + rand() * 0.4,
      delay: rand() * 0.06,
      size: (0.6 + rand() * 0.45) * k,
      spin: 0,
      color: BOOM_PUFFS[i % BOOM_PUFFS.length] ?? 0xffffff,
      curve: 'puff',
    });
  }
  const stars = 12;
  for (let i = 0; i < stars; i++) {
    const a = (i / stars) * Math.PI * 2 + rand() * 0.4;
    const speed = (3.4 + rand() * 2) * k;
    out.push({
      shape: 'star',
      x,
      y: 0.8 * k,
      z,
      vx: Math.sin(a) * speed,
      vy: 4.5 + rand() * 2.5,
      vz: Math.cos(a) * speed,
      gravity: 8,
      drag: 0.5,
      life: 1.0 + rand() * 0.35,
      delay: 0.04,
      size: (0.26 + rand() * 0.14) * Math.sqrt(k),
      spin: (rand() < 0.5 ? -1 : 1) * (5 + rand() * 4),
      color: BOOM_STARS[i % BOOM_STARS.length] ?? 0xffd93b,
      curve: 'shrink',
    });
  }
  return out;
}

/**
 * A magic swirl at (x, z) for a teleport: 'vanish' spirals up and inward and is gone,
 * 'appear' spirals down and outward and leaves a ring on the ground.
 */
export function swirlBurst(
  x: number,
  z: number,
  seed: number,
  colors: readonly number[],
  mode: 'vanish' | 'appear',
): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  const count = 22;
  const vanish = mode === 'vanish';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = vanish ? 0.75 + rand() * 0.2 : 0.15;
    const outward = vanish ? -0.55 : 0.9;
    out.push({
      shape: 'spark',
      x: x + Math.sin(a) * r,
      y: vanish ? 0.1 + (i % 4) * 0.25 : 2.3 + rand() * 0.4,
      z: z + Math.cos(a) * r,
      vx: Math.sin(a) * outward,
      vy: vanish ? 2.2 + rand() * 1.0 : -2.2 - rand() * 0.6,
      vz: Math.cos(a) * outward,
      gravity: 0,
      drag: 0.8,
      life: 0.7 + rand() * 0.25,
      delay: (i % 5) * 0.03,
      size: 0.12 + rand() * 0.06,
      spin: 7,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffffff,
      curve: 'shrink',
      orbit: { cx: x, cz: z, rate: vanish ? 7 : -7 },
    });
  }
  out.push({
    shape: 'glow',
    x,
    y: 1.0,
    z,
    vx: 0,
    vy: vanish ? 1.2 : -0.6,
    vz: 0,
    gravity: 0,
    drag: 0,
    life: 0.45,
    delay: vanish ? 0 : 0.12,
    size: 1.5,
    spin: 0,
    color: colors[0] ?? 0xc08cff,
    curve: 'shrink',
    fade: true,
  });
  if (!vanish) {
    out.push({
      shape: 'ring',
      x,
      y: 0.06,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.55,
      delay: 0.2,
      size: 1.3,
      spin: 0,
      color: colors[0] ?? 0xc08cff,
      curve: 'grow',
      fade: true,
    });
  }
  return out;
}

/**
 * The flash at the tip of a shooting weapon, aimed along (dirX, dirZ): a glow and a few
 * sparks forward; with `smoke`, a few puffs drift back and up (bazooka).
 */
export function muzzleBurst(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  seed: number,
  colors: readonly number[],
  smoke: boolean,
): Particle[] {
  const rand = createRandom(seed);
  const len = Math.hypot(dirX, dirZ);
  const fx = len > 1e-6 ? dirX / len : 0;
  const fz = len > 1e-6 ? dirZ / len : 1;
  const out: Particle[] = [
    {
      shape: 'glow',
      x,
      y,
      z,
      vx: fx * 0.5,
      vy: 0,
      vz: fz * 0.5,
      gravity: 0,
      drag: 0,
      life: 0.14,
      delay: 0,
      size: smoke ? 0.8 : 0.45,
      spin: 0,
      color: colors[0] ?? 0xffffff,
      curve: 'shrink',
      fade: true,
    },
  ];
  for (let i = 0; i < 6; i++) {
    const side = (rand() - 0.5) * 1.6;
    const speed = 2.5 + rand() * 2;
    out.push({
      shape: 'spark',
      x,
      y,
      z,
      vx: (fx - fz * side) * speed,
      vy: (rand() - 0.3) * 1.5,
      vz: (fz + fx * side) * speed,
      gravity: 2,
      drag: 3,
      life: 0.25 + rand() * 0.15,
      delay: 0,
      size: 0.08 + rand() * 0.05,
      spin: 9,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffffff,
      curve: 'shrink',
    });
  }
  if (smoke) {
    for (let i = 0; i < 7; i++) {
      const back = 0.6 + rand() * 0.8;
      out.push({
        shape: 'puff',
        x: x - fx * 0.5,
        y,
        z: z - fz * 0.5,
        vx: -fx * back + (rand() - 0.5) * 0.6,
        vy: 0.4 + rand() * 0.6,
        vz: -fz * back + (rand() - 0.5) * 0.6,
        gravity: 0,
        drag: 2,
        life: 0.7 + rand() * 0.3,
        delay: rand() * 0.05,
        size: 0.22 + rand() * 0.14,
        spin: 0,
        color: i % 2 === 0 ? 0xf2f2f2 : 0xdcdcdc,
        curve: 'puff',
      });
    }
  }
  return out;
}

/** Where a shot stopped: a pop of sparks and little stars in its colours; smaller on a miss. */
export function impactBurst(
  x: number,
  y: number,
  z: number,
  seed: number,
  colors: readonly number[],
  hitSomeone: boolean,
): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [
    {
      shape: 'glow',
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.18,
      delay: 0,
      size: hitSomeone ? 0.75 : 0.45,
      spin: 0,
      color: colors[0] ?? 0xffffff,
      curve: 'shrink',
      fade: true,
    },
  ];
  const count = hitSomeone ? 10 : 6;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.5;
    const speed = 1.4 + rand() * 1.8;
    out.push({
      shape: i % 3 === 0 ? 'star' : 'spark',
      x,
      y,
      z,
      vx: Math.sin(a) * speed,
      vy: 1.2 + rand() * 2,
      vz: Math.cos(a) * speed,
      gravity: 5,
      drag: 1.8,
      life: 0.4 + rand() * 0.2,
      delay: 0,
      size: i % 3 === 0 ? 0.15 : 0.09 + rand() * 0.05,
      spin: 8,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffffff,
      curve: 'shrink',
    });
  }
  if (!hitSomeone) {
    for (let i = 0; i < 4; i++) {
      const a = rand() * Math.PI * 2;
      out.push({
        shape: 'puff',
        x,
        y,
        z,
        vx: Math.sin(a) * 0.8,
        vy: 0.5,
        vz: Math.cos(a) * 0.8,
        gravity: 0,
        drag: 3,
        life: 0.5,
        delay: 0,
        size: 0.16 + rand() * 0.08,
        spin: 0,
        color: 0xf2ede2,
        curve: 'puff',
      });
    }
  }
  return out;
}

/**
 * Something new for a character (a purchase, a weapon switch): a soft flash at the chest,
 * sparkles fountaining up and a crown of little stars, in the given colours.
 */
export function celebrationBurst(
  x: number,
  y: number,
  z: number,
  seed: number,
  colors: readonly number[],
): Particle[] {
  const out: Particle[] = [
    {
      shape: 'glow',
      x,
      y,
      z,
      vx: 0,
      vy: 0.8,
      vz: 0,
      gravity: 0,
      drag: 0,
      life: 0.4,
      delay: 0,
      size: 1.6,
      spin: 0,
      color: colors[0] ?? 0xffffff,
      curve: 'shrink',
      fade: true,
    },
    ...sparkleBurst(x, y + 0.2, z, seed, colors, 16),
  ];
  const rand = createRandom(seed + 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    out.push({
      shape: 'star',
      x: x + Math.sin(a) * 0.5,
      y: y + 0.9,
      z: z + Math.cos(a) * 0.5,
      vx: Math.sin(a) * 0.6,
      vy: 1.4 + rand() * 0.4,
      vz: Math.cos(a) * 0.6,
      gravity: 1.5,
      drag: 1,
      life: 0.8,
      delay: 0.05 + i * 0.02,
      size: 0.17,
      spin: 6,
      color: colors[i % Math.max(1, colors.length)] ?? 0xffd93b,
      curve: 'shrink',
    });
  }
  return out;
}

/** A few air bubbles rising from a character's head under the sea. */
export function bubbleTrail(x: number, y: number, z: number, seed: number): Particle[] {
  const rand = createRandom(seed);
  const out: Particle[] = [];
  const n = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i++) {
    out.push({
      shape: 'bubble',
      x: x + (rand() - 0.5) * 0.2,
      y,
      z: z + (rand() - 0.5) * 0.2,
      vx: (rand() - 0.5) * 0.25,
      vy: 0.7 + rand() * 0.4,
      vz: (rand() - 0.5) * 0.25,
      gravity: -0.5,
      drag: 0,
      life: 1.6 + rand() * 0.6,
      delay: i * 0.18,
      size: 0.16 + rand() * 0.12,
      spin: 0,
      color: 0xffffff,
      curve: 'puff',
    });
  }
  return out;
}
