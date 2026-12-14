/**
 * The badge that floats above every character and always faces the camera: a picture in a
 * circle, the name (Hebrew, right to left, drawn with canvas 2D text) and a small hp bar.
 *
 * - The local player: their selfie in a gold circle (or a friendly default face), on a light
 *   plate.
 * - Other human players: the default face (selfies are not shared), same light plate.
 * - Computer characters: a robot in a purple circle, on a dark purple plate. Clearly not a
 *   real player.
 *
 * The canvas is redrawn only when the name, kind, hp or selfie changes.
 */
import * as THREE from 'three';
import { BADGE_CANVAS, BADGE_FONT_PX, badgeLayout, hpColor } from './badgeLayout';
import type { BadgeLayout } from './badgeLayout';

export type BadgeKind = 'self' | 'player' | 'npc';

/** Same font stack as the interface; DejaVu Sans covers Hebrew on Linux test machines. */
const FONT_STACK =
  "'Rubik', 'Assistant', 'Heebo', 'Arial Hebrew', 'Noto Sans Hebrew', 'Segoe UI', system-ui, 'DejaVu Sans', sans-serif";

type BadgeStyle = {
  plate: string;
  plateEdge: string;
  text: string;
  ring: string;
  hpTrack: string;
};

const STYLES: Record<BadgeKind, BadgeStyle> = {
  self: {
    plate: 'rgba(255,255,255,0.95)',
    plateEdge: '#ffb700',
    text: '#1f2d3a',
    ring: '#ffb700',
    hpTrack: 'rgba(31,45,58,0.18)',
  },
  player: {
    plate: 'rgba(255,255,255,0.95)',
    plateEdge: '#ffb700',
    text: '#1f2d3a',
    ring: '#ffb700',
    hpTrack: 'rgba(31,45,58,0.18)',
  },
  npc: {
    plate: 'rgba(52,36,110,0.94)',
    plateEdge: '#a68cff',
    text: '#ffffff',
    ring: '#a68cff',
    hpTrack: 'rgba(255,255,255,0.22)',
  },
};

export type BadgeContent = { name: string; kind: BadgeKind; hp: number; selfie: CanvasImageSource | null };

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** A friendly cartoon face, for players without a selfie. */
function drawDefaultFace(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.fillStyle = '#8fd3ff';
  ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  ctx.fillStyle = '#f6cba3';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.12, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b3d22';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.02, r * 0.66, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillStyle = '#2b2024';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * r * 0.22, cy + r * 0.08, r * 0.08, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,120,140,0.6)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * r * 0.38, cy + r * 0.3, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#9b3a3a';
  ctx.lineWidth = r * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.28, r * 0.2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

/** A friendly robot, for computer characters. */
function drawRobot(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.fillStyle = '#6a4be0';
  ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  // Antenna.
  ctx.strokeStyle = '#d9e2ef';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.38);
  ctx.lineTo(cx, cy - r * 0.62);
  ctx.stroke();
  ctx.fillStyle = '#ff4b5c';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.66, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#b9c6d8';
  roundRect(ctx, cx - r * 0.66, cy - r * 0.08, r * 0.16, r * 0.34, r * 0.05);
  ctx.fill();
  roundRect(ctx, cx + r * 0.5, cy - r * 0.08, r * 0.16, r * 0.34, r * 0.05);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#e8eef7';
  roundRect(ctx, cx - r * 0.52, cy - r * 0.4, r * 1.04, r * 0.9, r * 0.2);
  ctx.fill();
  // Eyes.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#1d2a44';
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.22, cy - r * 0.05, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3ff0ff';
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.22, cy - r * 0.05, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mouth grille.
  ctx.fillStyle = '#1d2a44';
  roundRect(ctx, cx - r * 0.25, cy + r * 0.22, r * 0.5, r * 0.13, r * 0.05);
  ctx.fill();
  ctx.fillStyle = '#e8eef7';
  for (const k of [-1, 0, 1]) ctx.fillRect(cx + k * r * 0.12 - r * 0.015, cy + r * 0.22, r * 0.03, r * 0.13);
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  layout: BadgeLayout,
  content: BadgeContent,
  style: BadgeStyle,
): void {
  const { cx, cy, r } = layout.avatar;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = style.ring;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const inner = r - 6;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.clip();
  if (content.kind === 'npc') {
    drawRobot(ctx, cx, cy, inner);
  } else if (content.kind === 'self' && content.selfie !== null) {
    ctx.drawImage(content.selfie, cx - inner, cy - inner, inner * 2, inner * 2);
  } else {
    drawDefaultFace(ctx, cx, cy, inner);
  }
  ctx.restore();
}

/** Draws the whole badge on `ctx` (a BADGE_CANVAS-sized canvas). */
export function drawBadge(ctx: CanvasRenderingContext2D, content: BadgeContent, hpFrac: number): void {
  const style = STYLES[content.kind];
  ctx.clearRect(0, 0, BADGE_CANVAS.width, BADGE_CANVAS.height);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${String(BADGE_FONT_PX)}px ${FONT_STACK}`;
  const layout = badgeLayout(ctx.measureText(content.name).width);
  ctx.font = `bold ${String(layout.fontPx)}px ${FONT_STACK}`;

  const p = layout.plate;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = style.plate;
  roundRect(ctx, p.x, p.y, p.w, p.h, p.h / 2);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = style.plateEdge;
  roundRect(ctx, p.x + 2, p.y + 2, p.w - 4, p.h - 4, (p.h - 4) / 2);
  ctx.stroke();

  ctx.fillStyle = style.text;
  ctx.fillText(content.name, layout.name.cx, layout.name.cy, layout.name.maxWidth);

  const hp = layout.hp;
  ctx.fillStyle = style.hpTrack;
  roundRect(ctx, hp.x, hp.y, hp.w, hp.h, hp.h / 2);
  ctx.fill();
  if (hpFrac > 0) {
    // The bar empties toward the picture's far side, like the text reads (right to left).
    const w = Math.max(hp.h, hp.w * hpFrac);
    ctx.fillStyle = hpColor(hpFrac);
    roundRect(ctx, hp.x + hp.w - w, hp.y, w, hp.h, hp.h / 2);
    ctx.fill();
  }

  drawAvatar(ctx, layout, content, style);
}

export type BadgeView = {
  readonly sprite: THREE.Sprite;
  /** Redraws the badge if anything on it changed. */
  update(content: BadgeContent, hpFrac: number): void;
  dispose(): void;
};

export function createBadgeView(): BadgeView {
  const canvas = document.createElement('canvas');
  canvas.width = BADGE_CANVAS.width;
  canvas.height = BADGE_CANVAS.height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 10;
  sprite.name = 'badge';

  let drawn = '';
  let drawnSelfie: CanvasImageSource | null = null;

  return {
    sprite,
    update(content, hpFrac) {
      if (ctx === null) return;
      // hp in steps of 1%, so small changes do not redraw every frame.
      const key = `${content.kind}|${String(Math.round(hpFrac * 100))}|${content.name}`;
      if (key === drawn && content.selfie === drawnSelfie) return;
      drawn = key;
      drawnSelfie = content.selfie;
      drawBadge(ctx, content, hpFrac);
      texture.needsUpdate = true;
    },
    dispose() {
      texture.dispose();
      material.dispose();
    },
  };
}
