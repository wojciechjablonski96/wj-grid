import { isCtrlOrMeta } from '../../core/logic/key-modifiers';

/**
 * A key that opens a header's menu: Alt+ArrowDown (Option on macOS), Shift+F10 or the
 * ContextMenu key, with no other modifier.
 */
export function isMenuKey(event: KeyboardEvent): boolean {
  if (isCtrlOrMeta(event)) {
    return false;
  }
  const { altKey: alt, shiftKey: shift } = event;
  return (
    (alt && !shift && event.key === 'ArrowDown') ||
    (shift && !alt && event.key === 'F10') ||
    (!alt && !shift && event.key === 'ContextMenu')
  );
}
