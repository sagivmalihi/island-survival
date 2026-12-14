export type ActionButton = {
  /** True if the button is held now or was tapped since the last call. */
  take(): boolean;
  /** Changes the icon (trusted static SVG markup) and the screen-reader label. */
  setLook(icon: string, ariaLabel: string): void;
  dispose(): void;
};

/**
 * A big round on-screen button (attack, later: jump, use…). It tracks its own pointer, so
 * it works while another finger is on the joystick. A tap shorter than one tick still
 * registers, because presses are latched until read.
 */
export function createActionButton(
  parent: HTMLElement,
  options: { className: string; testId: string; ariaLabel: string; icon: string },
): ActionButton {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `action-button ${options.className}`;
  button.dataset.testid = options.testId;
  button.setAttribute('aria-label', options.ariaLabel);
  // The icon is trusted static SVG markup from this codebase, never user input.
  button.innerHTML = options.icon;
  parent.append(button);

  const pointers = new Set<number>();
  let latched = false;

  const onDown = (e: PointerEvent): void => {
    e.preventDefault();
    pointers.add(e.pointerId);
    button.setPointerCapture(e.pointerId);
    latched = true;
    button.classList.add('pressed');
  };
  const onUp = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) button.classList.remove('pressed');
  };

  button.addEventListener('pointerdown', onDown);
  button.addEventListener('pointerup', onUp);
  button.addEventListener('pointercancel', onUp);
  button.addEventListener('lostpointercapture', onUp);

  return {
    take() {
      const result = latched || pointers.size > 0;
      latched = false;
      return result;
    },
    setLook(icon, ariaLabel) {
      // Trusted static SVG markup from this codebase, never user input.
      button.innerHTML = icon;
      button.setAttribute('aria-label', ariaLabel);
    },
    dispose() {
      button.remove();
    },
  };
}
