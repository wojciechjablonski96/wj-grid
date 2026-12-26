import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import type { WjGridColumn } from '../model/wj-grid-column';
import { refusalOf } from './cell-validation';
import type { WjGridResolvedColumn } from './resolve-column';

/** Whether some cell of the column may be changed; a function is asked only per row. */
export function mayBeEditable<T>(column: WjGridColumn<T>): boolean {
  const hasValue = column.field !== undefined || column.value !== undefined;
  return hasValue && column.editable !== undefined && column.editable !== false;
}

/** Whether the user may change the cell of `row` (#276, D8). */
export function isEditableAt<T>(column: WjGridColumn<T>, row: T): boolean {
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

/**
 * What the targets get when the source rows are repeated over them (#276, D10): target `i` the values
 * of source row `i mod n`. Rows that may not be written, and cells that are not editable, or have the value already, are left out.
 */
export function fillChanges<T>(
  sources: readonly T[],
  targets: readonly T[],
  columns: readonly WjGridResolvedColumn<T>[],
  mayWrite: (row: T) => boolean = () => true,
): FillResult<T> {
  const cells = targets.flatMap((row, index) =>
    columns
      .filter((column) => mayWrite(row) && isEditableAt(column.source, row))
      .map((column) => ({ row, column, value: column.value(sources[index % sources.length]) }))
      .filter(({ column, value }) => !isSameValue(value, column.value(row))),
  );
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
