import type { Signal } from '@angular/core';
import type { RowPlace } from '../../core/logic/row-places';

/** A line at a height, or with a `height` of its own around a row, in rem. */
export interface RowLine {
  readonly top: number;
  readonly height: number | null;
  /** How deep it starts in a tree; 0 without one. */
  readonly level: number;
}

interface RowLineSource {
  readonly keys: Signal<readonly unknown[]>;
  offsetOf(index: number): number;
  extentOf(index: number): number;
}

/** Where a place is drawn. */
export function lineAt({ kind, key, level }: RowPlace, rows: RowLineSource): RowLine {
  const row = rows.keys().indexOf(key);
  const start = rows.offsetOf(row);
  const extent = rows.extentOf(row);
  return {
    top: kind === 'after' ? start + extent : start,
    height: kind === 'inside' ? extent : null,
    level: kind === 'inside' ? 0 : level,
  };
}
