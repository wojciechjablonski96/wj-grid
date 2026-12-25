import type { WjGridCellChange } from '../model/wj-grid-cells-change';
import type { WjGridColumn } from '../model/wj-grid-column';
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

/**
 * What the targets get when the source rows are repeated over them (#276, D10): target `i` the values
 * of source row `i mod n`. Cells that are not editable, or have the value already, are left out.
 */
export function fillChanges<T>(
  sources: readonly T[],
  targets: readonly T[],
  columns: readonly WjGridResolvedColumn<T>[],
): readonly WjGridCellChange<T>[] {
  return targets.flatMap((row, index) =>
    columns
      .filter((column) => isEditableAt(column.source, row))
      .map((column) => ({
        row,
        columnId: column.id,
        value: column.value(sources[index % sources.length]),
        previous: column.value(row),
      }))
      .filter((change) => !isSameValue(change.value, change.previous))
      .map(({ row: target, columnId, value }) => ({ row: target, columnId, value })),
  );
}

/** The same value, or two dates of the same time. */
export function isSameValue(a: unknown, b: unknown): boolean {
  return a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : Object.is(a, b);
}
