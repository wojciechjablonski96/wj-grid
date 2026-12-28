import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { refusalOf } from './cell-validation';
import type { ResolvedColumn } from './resolve-column';

/** Whether some cell of the column may be changed; a function is asked only per row. */
export function mayBeEditable<T>(column: WjGridColumnBase<T>): boolean {
  const hasValue = column.field !== undefined || column.value !== undefined;
  return hasValue && column.editable !== undefined && column.editable !== false;
}

/** Whether the user may change the cell of `row` (#276, D8). */
export function isEditableAt<T>(column: WjGridColumnBase<T>, row: T): boolean {
  if (!mayBeEditable(column)) {
    return false;
  }
  return typeof column.editable === 'function' ? column.editable(row) : true;
}

export interface FillResult<T> {
  readonly changes: readonly WjGridCellChange<T>[];
  /** How many cells the app refused with `validate` (#280). */
  readonly refused: number;
}

/** What a fill passes by; the default is nothing. */
export interface FillLimits<T> {
  /** Whether a cell has a value to repeat. */
  mayRead(row: T, columnId: string): boolean;
  mayWrite(row: T, columnId: string): boolean;
}

const NO_LIMITS: FillLimits<unknown> = { mayRead: () => true, mayWrite: () => true };

/**
 * What the targets get when the source rows are repeated over them (#276, D10): target `i` the values
 * of source row `i mod n`. Cells outside the limits, not editable, or with the value already, are
 * left out.
 */
export function fillChanges<T>(
  sources: readonly T[],
  targets: readonly T[],
  columns: readonly ResolvedColumn<T>[],
  limits: FillLimits<T> = NO_LIMITS,
): FillResult<T> {
  const cells = targets.flatMap((row, index) => {
    const source = sources[index % sources.length];
    return columns
      .filter(({ id }) => limits.mayRead(source, id) && limits.mayWrite(row, id))
      .filter((column) => isEditableAt(column.source, row))
      .map((column) => ({ row, column, value: column.value(source) }))
      .filter(({ column, value }) => !isSameValue(value, column.value(row)));
  });
  const changes = cells
    .filter(({ row, column, value }) => refusalOf(column, value, row) === null)
    .map(({ row, column, value }) => ({
      row,
      columnId: column.id,
      value,
      previous: column.value(row),
    }));
  return { changes, refused: cells.length - changes.length };
}

/** The same value, or two dates of the same time. */
export function isSameValue(a: unknown, b: unknown): boolean {
  return a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : Object.is(a, b);
}
