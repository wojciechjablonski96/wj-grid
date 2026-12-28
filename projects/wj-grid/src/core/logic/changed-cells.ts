import { isControlColumn } from './control-columns';
import { isSameValue } from './cell-fill';
import type { ResolvedColumn } from './resolve-column';

/** A value of a cell, and the row it is, or would be, in. */
export interface CellValue<T> {
  readonly value: unknown;
  readonly row: T;
}

/** The columns whose cell shows something else for `now` than for `before` (#284, D2). */
export function changedColumns<T>(
  columns: readonly ResolvedColumn<T>[],
  before: T,
  now: T,
): readonly ResolvedColumn<T>[] {
  if (before === now) {
    return [];
  }
  return columns.filter(
    (column) =>
      !isControlColumn(column.source) &&
      !looksSame(
        column,
        { value: column.value(before), row: before },
        { value: column.value(now), row: now },
      ),
  );
}

/** Whether a cell looks the same with both values. */
export function looksSame<T>(column: ResolvedColumn<T>, a: CellValue<T>, b: CellValue<T>): boolean {
  const isSameText = column.textOf(a.value, a.row) === column.textOf(b.value, b.row);
  // A template may show more than the text, so its value counts too.
  return (
    isSameText &&
    (column.cell === undefined || isSameValue(comparable(column, a), comparable(column, b)))
  );
}

function comparable<T>({ source }: ResolvedColumn<T>, { value, row }: CellValue<T>): unknown {
  return source.valueKey ? source.valueKey(value, row) : value;
}
