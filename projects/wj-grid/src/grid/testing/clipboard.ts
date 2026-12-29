/**
 * The event of a copy or of a paste, to dispatch on a cell. Its `clipboardData` is the very object
 * given here: Firefox copies the one a `ClipboardEvent` is made with, and the copy is empty.
 */
export function clipboardEvent(
  type: 'copy' | 'paste',
  clipboardData = new DataTransfer(),
): ClipboardEvent {
  const event = new ClipboardEvent(type, { bubbles: true, cancelable: true, composed: true });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  return event;
}
