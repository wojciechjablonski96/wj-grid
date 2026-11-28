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
