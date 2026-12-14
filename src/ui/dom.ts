/** Tiny helper for building DOM without a framework. Text is always set as text, never HTML. */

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

/** Every screen is an element plus a cleanup function. */
export type Screen = {
  element: HTMLElement;
  dispose(): void;
};
