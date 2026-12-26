import type { WjGridCellChange } from './wj-grid-cells-change';
import type { WjGridRowsReceive } from './wj-grid-row-exchange';

/** Where the user wants rows to go (#289); the app changes its rows, for example with {@link wjGridMoveRows}. */
export interface WjGridRowsMove<T> {
  /** The rows that move, as displayed from the top. They end up together, in this order. */
  readonly rows: readonly T[];
  /** The row they go next to, never one of `rows`; `null` to go last. */
  readonly anchor: T | null;
  /** On which side of the anchor. */
  readonly side: 'before' | 'after';
  /**
   * In a tree, the row they go under, `null` at the top: what your `parentId` has to give for each of
   * `rows`. Not there without `parentId`. What is under the rows goes with them, and is not in `rows`.
   */
  readonly parent?: T | null;
  /** The values that put the rows in another group; empty for a move within one. */
  readonly changes: readonly WjGridCellChange<T>[];
}

/**
 * The app's rows after a move, as a new array: the moved rows next to the anchor, or last without
 * one. Rows are told apart by identity, so call it before you change them. Moved rows that are not in
 * the array are left out; the same array comes back when the anchor is not in it. Rows of another
 * grid (`rowsReceive`) are put in, last when the anchor is not there, so that none is lost.
 */
export function wjGridMoveRows<T>(
  rows: readonly T[],
  move: WjGridRowsMove<T> | WjGridRowsReceive<T>,
): readonly T[] {
  const isReceived = 'from' in move;
  const present = new Set(rows);
  const moved = new Set(move.rows.filter((row) => isReceived || present.has(row)));
  const staying = rows.filter((row) => !moved.has(row));
  const anchor = move.anchor === null ? -1 : staying.indexOf(move.anchor);
  if (anchor < 0) {
    return move.anchor === null || isReceived ? [...staying, ...moved] : rows;
  }
  const place = move.side === 'before' ? anchor : anchor + 1;
  return [...staying.slice(0, place), ...moved, ...staying.slice(place)];
}
