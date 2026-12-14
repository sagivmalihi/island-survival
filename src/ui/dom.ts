/** Tiny helpers for building DOM without a framework. Text is always set as text, never HTML. */
import { ICONS } from './art';
import { STRINGS } from './strings';

type Props = {
  className?: string;
  testId?: string;
  text?: string;
  attrs?: Record<string, string>;
};

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.className !== undefined) el.className = props.className;
  if (props.testId !== undefined) el.dataset.testid = props.testId;
  if (props.text !== undefined) el.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

/** A span holding one of the trusted SVG drawings from ./art. */
export function art(markup: string, className = 'icon'): HTMLSpanElement {
  const span = h('span', { className, attrs: { 'aria-hidden': 'true' } });
  // Trusted static markup from src/ui/art.ts, never user input.
  span.innerHTML = markup;
  return span;
}

/** Every screen is an element plus a cleanup function. */
export type Screen = {
  element: HTMLElement;
  dispose(): void;
};

/** Collects event listeners so dispose() can remove them all. */
export type Listeners = {
  on<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (e: HTMLElementEventMap[K]) => void,
  ): void;
  removeAll(): void;
};

export function listeners(): Listeners {
  const removers: (() => void)[] = [];
  return {
    on(target, type, handler) {
      target.addEventListener(type, handler);
      removers.push(() => {
        target.removeEventListener(type, handler);
      });
    },
    removeAll() {
      for (const remove of removers.splice(0)) remove();
    },
  };
}

/** A button with an icon and a label. */
export function iconButton(
  className: string,
  testId: string,
  icon: string,
  label: string,
): HTMLButtonElement {
  return h(
    'button',
    { className, testId, attrs: { type: 'button' } },
    art(icon),
    h('span', { className: 'button-label', text: label }),
  );
}

/**
 * The top bar of a setup screen: a back button at the start (right, in Hebrew) and the title.
 * The empty end cell keeps the title centred.
 */
export function setupHeader(title: string, back: HTMLButtonElement): HTMLElement {
  return h(
    'header',
    { className: 'setup-header' },
    back,
    h('h1', { className: 'setup-title', text: title }),
    h('span', { className: 'setup-header-end', attrs: { 'aria-hidden': 'true' } }),
  );
}

export function backButton(): HTMLButtonElement {
  return iconButton('back-button', 'back-button', ICONS.back, STRINGS.common.back);
}

/** The orange "continue" button of a setup screen. */
export function nextButton(type: 'button' | 'submit' = 'button'): HTMLButtonElement {
  const button = h(
    'button',
    { className: 'big-button next-button', testId: 'next-button', attrs: { type } },
    h('span', { className: 'button-label', text: STRINGS.common.next }),
    art(ICONS.next),
  );
  return button;
}

/** A round face picture (the selfie, or the default face). */
export function faceImage(src: string, className: string, alt: string): HTMLImageElement {
  const img = h('img', { className, attrs: { alt, draggable: 'false' } });
  img.src = src;
  return img;
}

/** A short bounce, to show that a number on the HUD changed. */
export function pop(el: HTMLElement): void {
  if (typeof el.animate !== 'function') return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], {
    duration: 320,
    easing: 'ease-out',
  });
}

/** A short side-to-side shake, for "you can't pick this yet". */
export function shake(el: HTMLElement): void {
  if (typeof el.animate !== 'function') return;
  el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-10px)' },
      { transform: 'translateX(10px)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 380, easing: 'ease-out' },
  );
}
