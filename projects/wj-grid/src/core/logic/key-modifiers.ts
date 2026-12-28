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

/** The key of a keyboard event. */
export interface PressedKey {
  readonly key: string;
  readonly code?: string;
}

/**
 * Whether the key is a letter of a shortcut. On a keyboard that writes no Latin letters the place
 * of the key counts, as it does for the browser's own shortcuts.
 */
export function isLetterKey({ key, code }: PressedKey, letter: string): boolean {
  const isOtherScript = key.length === 1 && key > '\u007f';
  return key.toLowerCase() === letter || (isOtherScript && code === `Key${letter.toUpperCase()}`);
}

/** Whether the keys are Ctrl+A, or Cmd+A. */
export function isSelectAll(event: ModifierFlags & PressedKey): boolean {
  return isCtrlOrMeta(event) && !event.shiftKey && isLetterKey(event, 'a');
}

/** Whether the keys paste: Ctrl+V or Cmd+V, with or without Shift, or Shift+Insert. */
export function isPaste(event: ModifierFlags & PressedKey): boolean {
  return isCtrlOrMeta(event)
    ? !event.altKey && isLetterKey(event, 'v')
    : event.shiftKey && !event.altKey && event.key === 'Insert';
}

/** What tells whether a key belongs to a composition. */
export interface ComposingKey {
  readonly key: string;
  readonly isComposing: boolean;
  readonly keyCode: number;
}

/**
 * Whether a key belongs to the text being composed (IME). Safari sends the Enter that ends a
 * composition after it, with `isComposing` false: only the code 229 still tells (WebKit bug 165004).
 * The key that starts a composition has that code too, and is not part of one yet: it writes in a
 * cell.
 */
export function isComposingKey({ key, isComposing, keyCode }: ComposingKey): boolean {
  const endsComposition = key === 'Enter' || key === 'Escape';
  return isComposing || (endsComposition && keyCode === 229);
}

/** Whether the key is F10 with Shift held, whatever the other modifiers. */
export function isShiftF10(event: ModifierFlags & { readonly key: string }): boolean {
  return event.key === 'F10' && event.shiftKey;
}
