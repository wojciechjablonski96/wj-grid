import type { Signal } from '@angular/core';
import type { FocusCommands } from '../contracts/focus-commands';
import { type RowCounts, rowOf } from '../logic/row-sections';

/** What {@link goToRow} reads of the grid and calls. */
export interface GoToRowPort {
  readonly focus: Pick<FocusCommands, 'active' | 'activate'>;
  readonly counts: Signal<RowCounts>;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
}

/** Focuses the row with this key, in the active column; on another page there is nowhere to go. */
export function goToRow({ counts, focus, keys }: GoToRowPort, key: unknown): void {
  const index = keys().indexOf(key);
  const active = focus.active();
  if (index >= 0 && active?.kind === 'cell') {
    const row = rowOf('data', index, counts());
    focus.activate({ row, column: active.column }, { reveal: 'nearest', moved: true });
  }
}
