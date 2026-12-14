/**
 * Badge geometry, as pure numbers: where the picture circle, the name and the hp bar go on
 * the badge canvas, and how big and opaque a badge is at a given distance from the camera.
 * badgeView.ts draws with these. Unit-tested.
 *
 * The badge reads right to left (Hebrew): the picture circle is on the right, the name to
 * its left on a rounded plate, the hp bar under the name.
 */

/** Badge canvas size in pixels. Power of two, so the texture gets mipmaps and stays crisp. */
export const BADGE_CANVAS = { width: 512, height: 128 } as const;

const AVATAR_RADIUS = 56;
const PLATE_HEIGHT = 84;
const PAD = 16;
/** Keep drawing this far from the canvas edge (outline and shadow need room). */
const MARGIN = 6;
/** Narrowest name area, so short names still get a proper hp bar. */
const MIN_TEXT_AREA = 120;
export const BADGE_FONT_PX = 46;
export const BADGE_MIN_FONT_PX = 26;
const HP_HEIGHT = 11;

export type Circle = { cx: number; cy: number; r: number };
export type Rect = { x: number; y: number; w: number; h: number };

export type BadgeLayout = {
  fontPx: number;
  avatar: Circle;
  plate: Rect;
  /** Name text: centred on (cx, cy); fillText's maxWidth is `maxWidth`. */
  name: { cx: number; cy: number; maxWidth: number };
  hp: Rect;
};

/** Widest name area that fits next to the picture. */
export const MAX_TEXT_AREA = BADGE_CANVAS.width - 2 * MARGIN - 2 * PAD - 2 * AVATAR_RADIUS;

/**
 * Lays out a badge for a name that measures `textWidth` pixels at BADGE_FONT_PX. Long names
 * get a smaller font (down to BADGE_MIN_FONT_PX), then are squeezed by maxWidth; everything
 * stays inside the canvas, and the whole badge is centred on it.
 */
export function badgeLayout(textWidth: number): BadgeLayout {
  const measured = Number.isFinite(textWidth) && textWidth > 0 ? textWidth : 0;
  const fit = measured > MAX_TEXT_AREA ? MAX_TEXT_AREA / measured : 1;
  const fontPx = Math.max(BADGE_MIN_FONT_PX, Math.round(BADGE_FONT_PX * fit));
  const textArea = Math.min(MAX_TEXT_AREA, Math.max(MIN_TEXT_AREA, measured * (fontPx / BADGE_FONT_PX)));
  const plateWidth = PAD + textArea + PAD + AVATAR_RADIUS;
  const total = plateWidth + AVATAR_RADIUS;
  const left = (BADGE_CANVAS.width - total) / 2;
  const plateY = (BADGE_CANVAS.height - PLATE_HEIGHT) / 2;
  const textLeft = left + PAD;
  return {
    fontPx,
    avatar: { cx: left + plateWidth, cy: BADGE_CANVAS.height / 2, r: AVATAR_RADIUS },
    plate: { x: left, y: plateY, w: plateWidth, h: PLATE_HEIGHT },
    name: { cx: textLeft + textArea / 2, cy: plateY + 33, maxWidth: textArea },
    hp: { x: textLeft, y: plateY + PLATE_HEIGHT - HP_HEIGHT - 12, w: textArea, h: HP_HEIGHT },
  };
}

export function hpFraction(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || !(maxHp > 0)) return 0;
  return Math.min(1, Math.max(0, hp / maxHp));
}

/** Green when healthy, yellow when hurt, red when nearly out. */
export function hpColor(fraction: number): string {
  if (fraction > 0.6) return '#3fd25a';
  if (fraction > 0.3) return '#ffc91f';
  return '#ff4b3e';
}

/** Width of a badge in metres when it is close to the camera. */
export const BADGE_WORLD_WIDTH = 1.9;
/** Beyond this camera distance a badge grows, so its size on screen holds... */
const GROW_FROM = 8;
/** ...up to this factor; further away it shrinks with perspective. */
const GROW_LIMIT = 1.9;
const FADE_FROM = 24;
const FADE_TO = 38;

/** Scale factor (>= 1) for a badge `distance` metres from the camera. */
export function badgeDistanceScale(distance: number): number {
  if (!(distance > GROW_FROM)) return 1;
  return Math.min(GROW_LIMIT, distance / GROW_FROM);
}

/** Closer to the camera than this, another character's badge starts to fade... */
const NEAR_FADE_FROM = 4.5;
/** ...and is gone at this distance. The follow camera is about 6.8 m from the player. */
const NEAR_FADE_TO = 3;

/**
 * Opacity factor for the badge of a character standing between the camera and the player:
 * it would cover the player with a huge plate. 1 from NEAR_FADE_FROM metres on.
 */
export function badgeNearFade(distance: number): number {
  if (!(distance < NEAR_FADE_FROM)) return 1;
  if (distance <= NEAR_FADE_TO) return 0;
  const t = (distance - NEAR_FADE_TO) / (NEAR_FADE_FROM - NEAR_FADE_TO);
  return t * t * (3 - 2 * t);
}

/** Opacity of a badge `distance` metres from the camera: 1 nearby, fading out far away. */
export function badgeOpacity(distance: number): number {
  if (!(distance > FADE_FROM)) return 1;
  if (distance >= FADE_TO) return 0;
  const t = (distance - FADE_FROM) / (FADE_TO - FADE_FROM);
  return 1 - t * t * (3 - 2 * t);
}
