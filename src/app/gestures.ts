/**
 * Stops browser gestures that break a game on an iPad or a phone: pinch zoom, double-tap
 * zoom, the long-press menu, text selection and pull-to-refresh. CSS does most of it
 * (styles.css: touch-action, user-select, overscroll-behavior); this covers what iOS Safari
 * ignores in CSS and in the viewport meta tag (it pinch-zooms despite user-scalable=no).
 */
export function installGestureGuards(doc: Document): () => void {
  const prevent = (e: Event): void => {
    e.preventDefault();
  };
  const isEditable = (target: EventTarget | null): boolean =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

  // iOS Safari pinch.
  const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
  for (const type of gestures) doc.addEventListener(type, prevent, { passive: false });

  // Two fingers moving on a non-game screen would still pinch-zoom on some iOS versions.
  const onTouchMove = (e: TouchEvent): void => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  doc.addEventListener('touchmove', onTouchMove, { passive: false });

  // Long-press menu and selecting text (but the name field stays usable).
  const onContextMenu = (e: Event): void => {
    if (!isEditable(e.target)) e.preventDefault();
  };
  const onSelectStart = (e: Event): void => {
    if (!isEditable(e.target)) e.preventDefault();
  };
  doc.addEventListener('contextmenu', onContextMenu);
  doc.addEventListener('selectstart', onSelectStart);

  return () => {
    for (const type of gestures) doc.removeEventListener(type, prevent);
    doc.removeEventListener('touchmove', onTouchMove);
    doc.removeEventListener('contextmenu', onContextMenu);
    doc.removeEventListener('selectstart', onSelectStart);
  };
}
