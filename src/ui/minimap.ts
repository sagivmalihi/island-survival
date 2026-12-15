/**
 * The map of the whole playable area, north up, drawn with canvas 2D. Two sizes: the corner
 * map of the HUD (small dots), and the big map overlay (bigger, distinct symbols, with a
 * legend in the DOM that uses MAP_SYMBOLS' colours).
 *
 * Cheap by design: the static layer (ground and obstacles; the world never changes during a
 * game) is drawn once into an offscreen canvas and only rebuilt when the map's size changes.
 * The dynamic layer (coins, characters, the player's arrow) is redrawn only when the sim
 * tick has advanced, so at most 30 times a second and not at all while paused.
 */
import type { CharacterId, GameState, Vec2, World, WorldId } from '../sim';
import { h } from './dom';
import { mapHeading, mapScale, mapTarget, worldToMap } from './mapMath';
import type { MapLayout } from './mapMath';

export type MapVariant = 'corner' | 'big';

type Sizes = {
  /** CSS pixels between the map's edge and the playable area. */
  padding: number;
  character: number;
  coin: number;
  /** Half-size of a weapon or teleport pickup symbol. */
  pickup: number;
  arrowLength: number;
  arrowWidth: number;
};

const SIZES: Record<MapVariant, Sizes> = {
  corner: { padding: 7, character: 4.5, coin: 2.4, pickup: 3.4, arrowLength: 17, arrowWidth: 12 },
  big: { padding: 14, character: 7, coin: 4, pickup: 8, arrowLength: 30, arrowWidth: 21 },
};

type Palette = { outside: string; ground: string; edge: string; circle: string; box: string };

const PALETTES: Record<WorldId, Palette> = {
  nature: { outside: '#3aa7d6', ground: '#86c95f', edge: '#f3d58a', circle: '#2f7d32', box: '#9c958a' },
  underwater: { outside: '#0f4f78', ground: '#3d9cc4', edge: '#7fd0ea', circle: '#ff8a96', box: '#5f7482' },
  city: { outside: '#4a4656', ground: '#b9b5aa', edge: '#d9d5c9', circle: '#5f9a4a', box: '#6e6878' },
};

/** Colours of the map's marks; the big map's legend draws its swatches with these too. */
export const MAP_SYMBOLS = {
  coin: '#ffd23f',
  coinEdge: '#a77a00',
  weapon: '#9b6bd6',
  teleport: '#36e0ff',
  teleportEdge: '#7a3fc2',
  npc: '#ff4d5e',
  otherPlayer: '#3d7bff',
  dotEdge: '#ffffff',
  me: '#ffffff',
  meEdge: '#0d3b66',
} as const;

const COLORS = MAP_SYMBOLS;

export type Minimap = {
  element: HTMLElement;
  /** The canvas the map is drawn on. */
  canvas: HTMLCanvasElement;
  /** Draws the map for `state`, with `localId` as the arrow. Call every frame; it skips work. */
  draw(state: GameState, localId: CharacterId): void;
  /**
   * The world point under a screen point (e.g. a tap at clientX/clientY), or null if it is
   * outside the playable area or the map has not been drawn yet. For teleport.
   */
  clientToWorld(clientX: number, clientY: number): Vec2 | null;
  dispose(): void;
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  hgt: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, hgt / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + hgt, radius);
  ctx.arcTo(x + w, y + hgt, x, y + hgt, radius);
  ctx.arcTo(x, y + hgt, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStatic(ctx: CanvasRenderingContext2D, world: World, layout: MapLayout): void {
  const palette = PALETTES[world.id];
  const scale = mapScale(layout);
  ctx.fillStyle = palette.outside;
  ctx.fillRect(0, 0, layout.width, layout.height);

  const a = worldToMap(layout, { x: world.bounds.minX, z: world.bounds.minZ });
  const b = worldToMap(layout, { x: world.bounds.maxX, z: world.bounds.maxZ });
  roundRect(ctx, a.x - 2, a.y - 2, b.x - a.x + 4, b.y - a.y + 4, 9);
  ctx.fillStyle = palette.edge;
  ctx.fill();
  roundRect(ctx, a.x, a.y, b.x - a.x, b.y - a.y, 7);
  ctx.fillStyle = palette.ground;
  ctx.fill();

  ctx.globalAlpha = 0.85;
  for (const o of world.obstacles) {
    const c = worldToMap(layout, o);
    if (o.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(2.4, o.radius * scale + 0.8), 0, Math.PI * 2);
      ctx.fillStyle = palette.circle;
      ctx.fill();
    } else {
      const w = Math.max(4, o.halfWidth * 2 * scale);
      const d = Math.max(4, o.halfDepth * 2 * scale);
      roundRect(ctx, c.x - w / 2, c.y - d / 2, w, d, Math.min(3, w / 3, d / 3));
      ctx.fillStyle = palette.box;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  edge: string,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = edge;
  ctx.stroke();
}

/** A weapon lying on the ground: a purple diamond. */
function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = COLORS.weapon;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.dotEdge;
  ctx.stroke();
}

/** The teleport item: a portal, a cyan ring around a purple one. */
function portal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.teleportEdge;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COLORS.dotEdge;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.teleport;
  ctx.fill();
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, sizes: Sizes): void {
  const length = sizes.arrowLength;
  const width = sizes.arrowWidth;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(mapHeading(facing));
  ctx.beginPath();
  ctx.moveTo(0, -length * 0.6);
  ctx.lineTo(width / 2, length * 0.4);
  ctx.lineTo(0, length * 0.2);
  ctx.lineTo(-width / 2, length * 0.4);
  ctx.closePath();
  ctx.fillStyle = COLORS.me;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = COLORS.meEdge;
  ctx.stroke();
  ctx.restore();
}

export function createMinimap(variant: MapVariant = 'corner'): Minimap {
  const sizes = SIZES[variant];
  const canvas = h('canvas', {
    className: 'minimap-canvas',
    testId: variant === 'corner' ? 'minimap' : 'big-map-canvas',
  });
  const element = h('div', { className: variant === 'corner' ? 'minimap' : 'big-map-frame' }, canvas);
  const ctx = canvas.getContext('2d');

  let staticLayer: HTMLCanvasElement | null = null;
  let staticKey = '';
  let lastTick = -1;
  let world: World | null = null;

  const layoutFor = (bounds: World['bounds'], width: number, height: number): MapLayout => ({
    bounds,
    width,
    height,
    padding: sizes.padding,
  });

  return {
    element,
    canvas,
    draw(state, localId) {
      if (ctx === null) return;
      world = state.world;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) return;
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
      const layout = layoutFor(world.bounds, width, height);

      const key = `${world.id}:${String(width)}x${String(height)}@${String(dpr)}`;
      if (key !== staticKey || staticLayer === null) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        staticLayer = document.createElement('canvas');
        staticLayer.width = canvas.width;
        staticLayer.height = canvas.height;
        const sctx = staticLayer.getContext('2d');
        if (sctx === null) return;
        sctx.scale(dpr, dpr);
        drawStatic(sctx, world, layout);
        staticKey = key;
        lastTick = -1;
      }
      if (state.tick === lastTick) return;
      lastTick = state.tick;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(staticLayer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (const p of state.pickups) {
        const m = worldToMap(layout, p.position);
        switch (p.kind) {
          case 'coin':
            dot(ctx, m.x, m.y, sizes.coin, COLORS.coin, COLORS.coinEdge);
            break;
          case 'weapon':
            diamond(ctx, m.x, m.y, sizes.pickup);
            break;
          case 'teleport':
            portal(ctx, m.x, m.y, sizes.pickup);
            break;
        }
      }

      let me: GameState['characters'][number] | null = null;
      for (const c of state.characters) {
        if (c.id === localId) {
          me = c;
          continue;
        }
        if (!c.alive) continue;
        const m = worldToMap(layout, c.position);
        dot(
          ctx,
          m.x,
          m.y,
          sizes.character,
          c.kind === 'npc' ? COLORS.npc : COLORS.otherPlayer,
          COLORS.dotEdge,
        );
      }
      if (me !== null) {
        const m = worldToMap(layout, me.position);
        if (me.alive) {
          arrow(ctx, m.x, m.y, me.facing, sizes);
        } else {
          ctx.globalAlpha = 0.6;
          dot(ctx, m.x, m.y, sizes.character + 1, COLORS.me, COLORS.meEdge);
          ctx.globalAlpha = 1;
        }
      }
    },
    clientToWorld(clientX, clientY) {
      if (world === null) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const layout = layoutFor(world.bounds, rect.width, rect.height);
      return mapTarget(layout, { x: clientX - rect.left, y: clientY - rect.top });
    },
    dispose() {
      element.remove();
    },
  };
}
