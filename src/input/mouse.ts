/**
 * Laptop: a left click (or holding the left button) anywhere on the game attacks. Touch and pen
 * are left to the joystick and the on-screen buttons.
 */

/** True for a press that should attack: the left button of a real mouse. Pure. */
export function isAttackClick(e: { pointerType: string; button: number }): boolean {
  return e.pointerType === 'mouse' && e.button === 0;
}

/** Clicks on these are interface clicks (pause, dialog), never attacks. */
const INTERFACE = 'button, a, input, label, select, textarea, [role="dialog"]';

function onInterface(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERFACE) !== null;
}

export type MouseAttack = {
  /** True if the button is held now or was clicked since the last call. */
  take(): boolean;
  dispose(): void;
};

export function createMouseAttack(surface: HTMLElement, win: Window): MouseAttack {
  let held = false;
  let latched = false;

  const onDown = (e: PointerEvent): void => {
    if (!isAttackClick(e) || onInterface(e.target)) return;
    held = true;
    latched = true;
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') held = false;
  };
  const onBlur = (): void => {
    held = false;
  };
  // No right-click menu over the game.
  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('contextmenu', onContextMenu);
  win.addEventListener('pointerup', onUp);
  win.addEventListener('pointercancel', onUp);
  win.addEventListener('blur', onBlur);

  return {
    take() {
      const result = latched || held;
      latched = false;
      return result;
    },
    dispose() {
      surface.removeEventListener('pointerdown', onDown);
      surface.removeEventListener('contextmenu', onContextMenu);
      win.removeEventListener('pointerup', onUp);
      win.removeEventListener('pointercancel', onUp);
      win.removeEventListener('blur', onBlur);
    },
  };
}
