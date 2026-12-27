import { focusedFrom } from './shadow-root';

/**
 * The element with the focus, as `host` sees it, for work put off by a `focusout`. Between two elements a press leaves
 * the focus nowhere for a moment, on the body: then it is `next`, the event's `relatedTarget`,
 * where the browser is about to put it (#649).
 */
export function findFocused(host: Element, next: EventTarget | null): Element | null {
  const focused = focusedFrom(host);
  const isNowhere = focused === host.ownerDocument.body;
  const isOnItsWay = isNowhere && next instanceof Element && next.isConnected;
  return isOnItsWay ? next : focused;
}
