/**
 * Input: turns the keyboard, the mouse and the on-screen touch controls into one Intent per
 * tick for the local player. This layer may import only *types* from src/sim (lint-enforced).
 *
 * Touch: floating joystick (lower left) + attack button (lower right), multi-touch safe.
 * Laptop: WASD / arrows move, Space or a left click attacks; 1-6, Q / E, M and Escape are
 * one-press commands (see KeyCommand) that src/app turns into weapon switches and the map.
 *
 * The weapon bar, the shop and the map are HUD buttons (src/ui); their one-tick fields of the
 * Intent (equip, buy, teleportTo) are added by src/app, so readIntent leaves them null.
 */
import type { Intent } from '../sim';
import { createActionButton } from './actionButton';
import { createJoystick } from './joystick';
import { createKeyboard } from './keyboard';
import type { KeyCommand } from './keyboard';
import { createMouseAttack } from './mouse';
import { cameraRelativeToWorld, combineSticks } from './vector';

export type { Stick } from './vector';
export { cameraRelativeToWorld, combineSticks, stickFromOffset } from './vector';
export { keyAction, keyCommand, stickFromKeys } from './keyboard';
export type { KeyAction, KeyCommand } from './keyboard';
export { isAttackClick } from './mouse';

export type InputController = {
  /**
   * The local player's Intent for the next tick. `cameraYaw` is where the camera looks,
   * so "stick up" means "away from the camera".
   */
  readIntent(cameraYaw: number): Intent;
  /** Shows the weapon in hand on the attack button: its icon (trusted SVG) and label. */
  setAttackLook(icon: string, ariaLabel: string): void;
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

export type InputOptions = {
  /** The attack button's first icon (trusted static SVG markup from src/ui). */
  attackIcon: string;
  /** Called once per press of a command key (weapon keys, map, Escape). */
  onCommand: (command: KeyCommand) => void;
};

/** Creates the touch controls and starts listening. Call dispose() when leaving the play screen. */
export function createInputController(
  targets: InputTargets,
  labels: InputLabels,
  options: InputOptions,
): InputController {
  const keyboard = createKeyboard(targets.window, options.onCommand);
  const mouse = createMouseAttack(targets.surface, targets.window);
  const joystick = createJoystick(targets.controls, labels.joystick);
  const attack = createActionButton(targets.controls, {
    className: 'attack-button',
    testId: 'attack',
    ariaLabel: labels.attack,
    icon: options.attackIcon,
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
        equip: null,
        buy: null,
      };
    },
    setAttackLook(icon, ariaLabel) {
      attack.setLook(icon, ariaLabel);
    },
    dispose() {
      keyboard.dispose();
      mouse.dispose();
      joystick.dispose();
      attack.dispose();
    },
  };
}
