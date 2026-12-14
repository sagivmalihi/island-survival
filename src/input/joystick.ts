import { stickFromOffset, ZERO_STICK } from './vector';
import type { Stick } from './vector';

/** Fraction of the stick radius that reads as zero (thumbs rest on the stick). */
const DEADZONE = 0.12;

export type Joystick = {
  stick(): Stick;
  dispose(): void;
};

/**
 * A virtual thumb-stick drawn in the DOM. The touch zone is the lower-left part of the
 * screen; touching anywhere in it moves the stick under the finger ("floating" stick), which
 * is easier for small hands than hitting a fixed circle. It follows exactly one pointer, so
 * a second finger on the attack button never moves it. Touch and pen only: on a laptop the
 * keys move and the mouse attacks.
 */
export function createJoystick(parent: HTMLElement, ariaLabel: string): Joystick {
  const zone = document.createElement('div');
  zone.className = 'joystick-zone';
  zone.dataset.testid = 'joystick';
  zone.setAttribute('role', 'application');
  zone.setAttribute('aria-label', ariaLabel);
  const base = document.createElement('div');
  base.className = 'joystick-base';
  const knob = document.createElement('div');
  knob.className = 'joystick-knob';
  base.append(knob);
  zone.append(base);
  parent.append(zone);

  let pointerId: number | null = null;
  let centre = { x: 0, y: 0 };
  let current: Stick = ZERO_STICK;

  const radius = (): number => base.offsetWidth / 2;

  const placeBase = (clientX: number, clientY: number): void => {
    const zoneRect = zone.getBoundingClientRect();
    const r = radius();
    // Keep the whole stick on screen even if the touch lands near an edge.
    const x = Math.min(Math.max(clientX, zoneRect.left + r), zoneRect.right - r);
    const y = Math.min(Math.max(clientY, zoneRect.top + r), zoneRect.bottom - r);
    centre = { x, y };
    base.style.left = `${String(x - zoneRect.left - r)}px`;
    base.style.top = `${String(y - zoneRect.top - r)}px`;
    base.classList.add('active');
  };

  const update = (clientX: number, clientY: number): void => {
    const dx = clientX - centre.x;
    const dy = clientY - centre.y;
    current = stickFromOffset(dx, dy, radius(), DEADZONE);
    const r = radius();
    const length = Math.hypot(dx, dy);
    const k = length > r ? r / length : 1;
    knob.style.transform = `translate(${String(dx * k)}px, ${String(dy * k)}px)`;
  };

  const release = (): void => {
    pointerId = null;
    current = ZERO_STICK;
    knob.style.transform = '';
    base.style.left = '';
    base.style.top = '';
    base.classList.remove('active');
  };

  const onDown = (e: PointerEvent): void => {
    // A mouse click is an attack on a laptop (src/input/mouse.ts); the keys move. The
    // event bubbles on to the play surface for that.
    if (pointerId !== null || e.pointerType === 'mouse') return;
    e.preventDefault();
    pointerId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    placeBase(e.clientX, e.clientY);
    update(e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    e.preventDefault();
    update(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    release();
  };

  zone.addEventListener('pointerdown', onDown);
  zone.addEventListener('pointermove', onMove);
  zone.addEventListener('pointerup', onUp);
  zone.addEventListener('pointercancel', onUp);
  zone.addEventListener('lostpointercapture', onUp);

  return {
    stick: () => current,
    dispose() {
      zone.remove();
    },
  };
}
