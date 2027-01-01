import type {} from '@vitest/browser-playwright';
import { cdp } from 'vitest/browser';
import { settle } from './grid-dom';

/* An input method of the browser's own, for what no event from a script does. Chromium only. */

/** Shows `text` as being composed in the field with focus; an empty one cancels the composition. */
export async function compose(text: string): Promise<void> {
  const end = text.length;
  await cdp().send('Input.imeSetComposition', { text, selectionStart: end, selectionEnd: end });
  await settle();
}

/** Ends the composition with `text`. */
export async function endComposition(text: string): Promise<void> {
  await cdp().send('Input.insertText', { text });
  await settle();
}
