import type { Signal } from '@angular/core';
import type { RowPlace } from '../../core/logic/row-places';

/** What shows where rows would go, in rem. */
export interface RowLine {
  /**
   * A line between two rows, an outline around the row they would go into, or the free place a drag
   * leaves them at (#947, D5).
   */
  readonly kind: 'line' | 'outline' | 'slot';
  readonly top: number;
  /** `null` for a line. */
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
    kind: kind === 'inside' ? 'outline' : 'line',
    top: kind === 'after' ? start + extent : start,
    height: kind === 'inside' ? extent : null,
    level: kind === 'inside' ? 0 : level,
  };
}
