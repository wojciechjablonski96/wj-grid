/**
 * The modifier vocabulary: each function is named by what it tests, so a caller picks the
 * word that says which modifiers its rule accepts.
 */

/** The modifier flags of a keyboard or mouse event. */
export interface ModifierFlags {
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/** Whether Ctrl or Meta (Cmd on macOS) is held. */
export function isCtrlOrMeta(event: ModifierFlags): boolean {
  return event.ctrlKey || event.metaKey;
}

/** Whether Ctrl, Meta or Alt is held; Shift does not count. */
export function hasCtrlMetaOrAlt(event: ModifierFlags): boolean {
  return isCtrlOrMeta(event) || event.altKey;
}

/** Whether any modifier is held: Ctrl, Meta, Alt or Shift. */
export function hasAnyModifier(event: ModifierFlags): boolean {
  return hasCtrlMetaOrAlt(event) || event.shiftKey;
}

/** Whether the keys are Ctrl+A, or Cmd+A. */
export function isSelectAll(event: ModifierFlags & { readonly key: string }): boolean {
  return isCtrlOrMeta(event) && !event.shiftKey && event.key.toLowerCase() === 'a';
}

/** Whether the key is F10 with Shift held, whatever the other modifiers. */
export function isShiftF10(event: ModifierFlags & { readonly key: string }): boolean {
  return event.key === 'F10' && event.shiftKey;
}
