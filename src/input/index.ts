/**
 * Input: turns the keyboard, the mouse and the on-screen touch controls into one Intent per
 * tick for the local player. This layer may import only *types* from src/sim (lint-enforced).
 *
 * Touch: floating joystick (lower left) + attack button (lower right), multi-touch safe.
 * Laptop: WASD / arrows move, Space or a left click attacks.
 */
import type { Intent } from '../sim';
import { createActionButton } from './actionButton';
import { createJoystick } from './joystick';
import { createKeyboard } from './keyboard';
import { createMouseAttack } from './mouse';
import { cameraRelativeToWorld, combineSticks } from './vector';

export type { Stick } from './vector';
export { cameraRelativeToWorld, combineSticks, stickFromOffset } from './vector';
export { keyAction, stickFromKeys } from './keyboard';
export type { KeyAction } from './keyboard';
export { isAttackClick } from './mouse';

export type InputController = {
  /**
   * The local player's Intent for the next tick. `cameraYaw` is where the camera looks,
   * so "stick up" means "away from the camera".
   */
  readIntent(cameraYaw: number): Intent;
  dispose(): void;
};

export type InputLabels = {
  /** Screen-reader label of the joystick. */
  joystick: string;
  /** Screen-reader label of the attack button. */
  attack: string;
};

export type InputTargets = {
  /** Where the joystick and the attack button are created. */
  controls: HTMLElement;
  /** The whole play surface: a left click anywhere on it attacks. */
  surface: HTMLElement;
  /** Keyboard events (and pointer releases) are read from here. */
  window: Window;
};

const SWORD_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M50 6 L58 6 L58 14 L30 42 L22 34 Z" fill="#eef3f8" stroke="#2b3a4a" stroke-width="3" stroke-linejoin="round"/><path d="M16 34 L30 48" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/><path d="M22 42 L10 54" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/><circle cx="9" cy="55" r="5" fill="#f5c542" stroke="#2b3a4a" stroke-width="2"/></svg>';

/** Creates the touch controls and starts listening. Call dispose() when leaving the play screen. */
export function createInputController(targets: InputTargets, labels: InputLabels): InputController {
  const keyboard = createKeyboard(targets.window);
  const mouse = createMouseAttack(targets.surface, targets.window);
  const joystick = createJoystick(targets.controls, labels.joystick);
  const attack = createActionButton(targets.controls, {
    className: 'attack-button',
    testId: 'attack',
    ariaLabel: labels.attack,
    icon: SWORD_ICON,
  });

  return {
    readIntent(cameraYaw) {
      const stick = combineSticks(joystick.stick(), keyboard.stick());
      const move = cameraRelativeToWorld(stick, cameraYaw);
      // Read every source every tick so none keeps a stale latched press.
      const keyAttack = keyboard.takeAttack();
      const mouseAttack = mouse.take();
      const buttonAttack = attack.take();
      return {
        moveX: move.x,
        moveZ: move.z,
        attack: keyAttack || mouseAttack || buttonAttack,
        teleportTo: null,
        // Phase 2: the weapon picker and the shop will set these.
        equip: null,
        buy: null,
      };
    },
    dispose() {
      keyboard.dispose();
      mouse.dispose();
      joystick.dispose();
      attack.dispose();
    },
  };
}
