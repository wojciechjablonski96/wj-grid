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

/**
 * Focuses an element after a render, with its ring when the last input was a key. Firefox would copy the
 * state of the element that had the focus, which after a click has no ring (#789, D3). After a
 * press the browser decides.
 */
export function focusAfterInput(
  element: HTMLElement,
  isLastInputKey: boolean,
  options: FocusOptions = {},
): void {
  // The DOM types of TypeScript 5.9 do not know `focusVisible`: `FocusOptions` alone is enough once
  // Angular 21 is dropped (#842, D3).
  const withRing: FocusOptions & { focusVisible: boolean } = { ...options, focusVisible: true };
  element.focus(isLastInputKey ? withRing : options);
}

const DATE_FIELD = ['date', 'datetime-local', 'month', 'week', 'time']
  .map((type) => `input[type="${type}"]`)
  .join();

/** A field of a date or a time: in WebKit it fires `focus` but not `focusin` (#789, D6). */
export function isDateField(target: EventTarget | null): boolean {
  return target instanceof Element && target.matches(DATE_FIELD);
}
