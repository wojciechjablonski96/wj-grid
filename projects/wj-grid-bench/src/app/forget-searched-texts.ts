import type { WritableSignal } from '@angular/core';

import type { MeasureRow } from './grid-measure';

/** What the first word of a quick filter is measured on. */
export interface SearchTarget {
  readonly rows: WritableSignal<readonly MeasureRow[]>;
  readonly quickFilter: WritableSignal<string>;
}

/**
 * Leaves the grid as before the first word of its quick filter. It keeps the texts it searched, and
 * does not fold again those that are the same (#282): only without rows, while a word is on, does
 * it let go of them (#294). `rendered` waits for what was just written.
 */
export async function forgetSearchedTexts(
  { rows, quickFilter }: SearchTarget,
  word: string,
  rendered: () => Promise<void>,
): Promise<void> {
  const shown = rows();
  quickFilter.set(word);
  rows.set([]);
  await rendered();
  quickFilter.set('');
  rows.set(shown);
  await rendered();
}
