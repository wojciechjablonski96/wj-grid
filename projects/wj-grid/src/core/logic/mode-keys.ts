/**
 * The key rules resize mode and move mode share: the parts of a `keydown` their reducers read,
 * and the keys both ignore.
 */

import { ModifierFlags, isShiftF10 } from './key-modifiers';

/** The parts of a `keydown` the resize and move reducers read. */
export interface ModeKey extends ModifierFlags {
  readonly key: string;
  readonly repeat: boolean;
}

/** Keys that do nothing in resize and move mode but must not scroll or navigate. */
export const IGNORED: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  ' ',
  'F2',
]);

/** Whether the key is ArrowLeft or ArrowRight, the keys that step in both modes. */
export function isHorizontalArrow(key: ModeKey): boolean {
  return key.key === 'ArrowLeft' || key.key === 'ArrowRight';
}

/**
 * Whether resize and move mode ignore the key, preventing its default: an `IGNORED` key, or
 * Shift+F10 (which would open a menu over the mode), whatever the other modifiers.
 */
export function isIgnoredInModalMode(key: ModeKey): boolean {
  return IGNORED.has(key.key) || isShiftF10(key);
}
