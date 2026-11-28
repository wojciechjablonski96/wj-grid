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
