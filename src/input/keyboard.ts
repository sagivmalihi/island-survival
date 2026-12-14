import { clampLength, ZERO_STICK } from './vector';
import type { Stick } from './vector';

/**
 * Keys use `KeyboardEvent.code` (the physical key), not `key`, so WASD keeps working when
 * the keyboard is switched to Hebrew (where W types ׳).
 */
export type KeyAction = 'forward' | 'back' | 'left' | 'right' | 'attack';

const KEY_ACTIONS: Readonly<Record<string, KeyAction>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'attack',
};

/** What a physical key does in the game, or null if the game ignores it. Pure. */
export function keyAction(code: string): KeyAction | null {
  return Object.hasOwn(KEY_ACTIONS, code) ? (KEY_ACTIONS[code] ?? null) : null;
}

/**
 * One-press commands for the laptop, besides moving and attacking: keys 1-6 pick a weapon
 * (slot N is the weapon of tier N), Q / E switch to the weapon before / after the one in
 * hand, M opens or closes the big map, Escape closes whatever is open.
 */
export type KeyCommand =
  | { kind: 'weapon'; slot: number }
  | { kind: 'cycleWeapon'; step: -1 | 1 }
  | { kind: 'map' }
  | { kind: 'close' };

const KEY_COMMANDS: Readonly<Record<string, KeyCommand>> = {
  Digit1: { kind: 'weapon', slot: 1 },
  Digit2: { kind: 'weapon', slot: 2 },
  Digit3: { kind: 'weapon', slot: 3 },
  Digit4: { kind: 'weapon', slot: 4 },
  Digit5: { kind: 'weapon', slot: 5 },
  Digit6: { kind: 'weapon', slot: 6 },
  Numpad1: { kind: 'weapon', slot: 1 },
  Numpad2: { kind: 'weapon', slot: 2 },
  Numpad3: { kind: 'weapon', slot: 3 },
  Numpad4: { kind: 'weapon', slot: 4 },
  Numpad5: { kind: 'weapon', slot: 5 },
  Numpad6: { kind: 'weapon', slot: 6 },
  KeyQ: { kind: 'cycleWeapon', step: -1 },
  KeyE: { kind: 'cycleWeapon', step: 1 },
  KeyM: { kind: 'map' },
  Escape: { kind: 'close' },
};

/** The one-press command of a physical key, or null. Pure. */
export function keyCommand(code: string): KeyCommand | null {
  return Object.hasOwn(KEY_COMMANDS, code) ? (KEY_COMMANDS[code] ?? null) : null;
}

/** The stick that a set of held actions adds up to. Diagonals move at full speed, not faster. */
export function stickFromKeys(held: ReadonlySet<KeyAction>): Stick {
  const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  const y = (held.has('forward') ? 1 : 0) - (held.has('back') ? 1 : 0);
  if (x === 0 && y === 0) return ZERO_STICK;
  const length = Math.hypot(x, y);
  return clampLength({ x: x / length, y: y / length });
}

export type KeyboardSource = {
  stick(): Stick;
  /** True if attack is held now or was pressed since the last call. */
  takeAttack(): boolean;
  dispose(): void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

export function createKeyboard(target: Window, onCommand: (command: KeyCommand) => void): KeyboardSource {
  /** Physical keys held, so releasing ArrowUp does not stop W. */
  const down = new Map<string, KeyAction>();
  let attackLatched = false;

  const onKeyDown = (e: KeyboardEvent): void => {
    if (isTypingTarget(e.target)) return;
    const command = keyCommand(e.code);
    if (command !== null) {
      // One command per press: a held key does not repeat it.
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onCommand(command);
      return;
    }
    const action = keyAction(e.code);
    if (action === null) return;
    // Also keeps Space from scrolling or pressing a focused button.
    e.preventDefault();
    down.set(e.code, action);
    if (action === 'attack') attackLatched = true;
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (keyAction(e.code) !== null && !isTypingTarget(e.target)) e.preventDefault();
    down.delete(e.code);
  };
  // Releasing keys while the window is not focused would leave them "stuck" down.
  const onBlur = (): void => {
    down.clear();
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  return {
    stick: () => stickFromKeys(new Set(down.values())),
    takeAttack() {
      const result = attackLatched || [...down.values()].includes('attack');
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
