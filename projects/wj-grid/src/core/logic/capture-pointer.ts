/**
 * Sends the pointer's next events to `element`. A pointer that is already gone throws: the
 * gesture's own listeners still end it, so the error is dropped.
 */
export function capturePointer(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Already gone: nothing to capture.
  }
}

/**
 * Gives the pointer's events back to the page. The element may be gone with its column, which
 * throws: nothing is captured then, so the error is dropped.
 */
export function releasePointer(element: HTMLElement, pointerId: number): void {
  try {
    if (element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  } catch {
    // Gone with its column: nothing to release.
  }
}

/** What a gesture does with the events of its pointer. */
export interface PointerFollower {
  onMove(event: PointerEvent): void;
  onUp(event: PointerEvent): void;
  /** The pointer was taken away, or the element it pressed is gone. */
  onCancel(event: PointerEvent): void;
}

/**
 * Follows the pointers after a press on `element`; returns what stops it. It listens on the
 * document, as an element that is removed gets no more events: the next one cancels (#750).
 */
export function followPointer(element: HTMLElement, follower: PointerFollower): () => void {
  const page = element.ownerDocument;
  const listeners = new AbortController();
  // Capturing: the app may stop the events on their way up.
  const options = { capture: true, signal: listeners.signal };
  const cancel = (event: PointerEvent): void => follower.onCancel(event);
  const unlessGone =
    (react: (event: PointerEvent) => void) =>
    (event: PointerEvent): void =>
      element.isConnected ? react(event) : cancel(event);
  page.addEventListener(
    'pointermove',
    unlessGone((event) => follower.onMove(event)),
    options,
  );
  page.addEventListener(
    'pointerup',
    unlessGone((event) => follower.onUp(event)),
    options,
  );
  page.addEventListener('pointercancel', cancel, options);
  // Only that of `element`: the one that handed the capture over loses it later (#857, D6). Heard
  // on the element, as in a shadow root the page does not see which one it was.
  element.addEventListener(
    'lostpointercapture',
    (event) => {
      if (event.target === element) {
        cancel(event);
      }
    },
    options,
  );
  // The page loses it in place of an element that is gone.
  page.addEventListener(
    'lostpointercapture',
    (event) => {
      if (!element.isConnected) {
        cancel(event);
      }
    },
    options,
  );
  return () => listeners.abort();
}
