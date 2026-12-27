/**
 * The element with the focus, for work put off by a `focusout`. Between two elements a press leaves
 * the focus nowhere for a moment, on the body: then it is `next`, the event's `relatedTarget`,
 * where the browser is about to put it (#649).
 */
export function findFocused(page: Document, next: EventTarget | null): Element | null {
  const { activeElement, body } = page;
  const isOnItsWay = activeElement === body && next instanceof Element && next.isConnected;
  return isOnItsWay ? next : activeElement;
}
