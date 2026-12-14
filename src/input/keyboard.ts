import { clampLength, ZERO_STICK } from './vector';
import type { Stick } from './vector';

/**
 * Keys use `KeyboardEvent.code` (the physical key), not `key`, so WASD keeps working when
 * the keyboard is switched to Hebrew (where W types ׳).
 */
const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const ATTACK = ['Space'];
const HANDLED = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, ...ATTACK]);

export type KeyboardSource = {
  stick(): Stick;
  /** True if attack is held now or was pressed since the last call. */
  takeAttack(): boolean;
  dispose(): void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

export function createKeyboard(target: Window): KeyboardSource {
  const down = new Set<string>();
  let attackLatched = false;

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!HANDLED.has(e.code) || isTypingTarget(e.target)) return;
    e.preventDefault();
    down.add(e.code);
    if (ATTACK.includes(e.code)) attackLatched = true;
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    down.delete(e.code);
  };
  // Releasing keys while the window is not focused would leave them "stuck" down.
  const onBlur = (): void => {
    down.clear();
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  const any = (codes: string[]): number => (codes.some((c) => down.has(c)) ? 1 : 0);

  return {
    stick() {
      const s = { x: any(RIGHT) - any(LEFT), y: any(FORWARD) - any(BACK) };
      return s.x === 0 && s.y === 0 ? ZERO_STICK : clampLength(normalizeDiagonal(s));
    },
    takeAttack() {
      const result = attackLatched || ATTACK.some((c) => down.has(c));
      attackLatched = false;
      return result;
    },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

/** Two keys at once (e.g. W + D) still move at full speed, not faster. */
function normalizeDiagonal(s: Stick): Stick {
  const length = Math.hypot(s.x, s.y);
  return { x: s.x / length, y: s.y / length };
}
