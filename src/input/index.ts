/**
 * Input: turns the keyboard and the on-screen touch controls into one Intent per tick for
 * the local player. This layer may import only *types* from src/sim (lint-enforced).
 */
import type { Intent } from '../sim';
import { createActionButton } from './actionButton';
import { createJoystick } from './joystick';
import { createKeyboard } from './keyboard';
import { cameraRelativeToWorld, combineSticks } from './vector';

export type { Stick } from './vector';
export { cameraRelativeToWorld, combineSticks, stickFromOffset } from './vector';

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

const SWORD_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M50 6 L58 6 L58 14 L30 42 L22 34 Z" fill="#eef3f8" stroke="#2b3a4a" stroke-width="3" stroke-linejoin="round"/><path d="M16 34 L30 48" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/><path d="M22 42 L10 54" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/><circle cx="9" cy="55" r="5" fill="#f5c542" stroke="#2b3a4a" stroke-width="2"/></svg>';

/**
 * Creates the touch controls inside `controlsRoot` and listens to the keyboard on
 * `keyboardTarget`. Call dispose() when leaving the play screen.
 */
export function createInputController(
  controlsRoot: HTMLElement,
  keyboardTarget: Window,
  labels: InputLabels,
): InputController {
  const keyboard = createKeyboard(keyboardTarget);
  const joystick = createJoystick(controlsRoot, labels.joystick);
  const attack = createActionButton(controlsRoot, {
    className: 'attack-button',
    testId: 'attack',
    ariaLabel: labels.attack,
    icon: SWORD_ICON,
  });

  return {
    readIntent(cameraYaw) {
      const stick = combineSticks(joystick.stick(), keyboard.stick());
      const move = cameraRelativeToWorld(stick, cameraYaw);
      // Read both sources every tick so neither keeps a stale latched press.
      const keyAttack = keyboard.takeAttack();
      const buttonAttack = attack.take();
      return {
        moveX: move.x,
        moveZ: move.z,
        attack: keyAttack || buttonAttack,
        teleportTo: null,
      };
    },
    dispose() {
      keyboard.dispose();
      joystick.dispose();
      attack.dispose();
    },
  };
}
