/**
 * A key that opens a header's menu (#265, § 3): Alt+ArrowDown (Option on macOS), Shift+F10 or the
 * ContextMenu key, with no other modifier.
 */
export function isMenuKey(event: KeyboardEvent): boolean {
  const { altKey: alt, ctrlKey: ctrl, metaKey: meta, shiftKey: shift } = event;
  if (ctrl || meta) {
    return false;
  }
  return (
    (alt && !shift && event.key === 'ArrowDown') ||
    (shift && !alt && event.key === 'F10') ||
    (!alt && !shift && event.key === 'ContextMenu')
  );
}
