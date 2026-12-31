import { isControlColumn } from './control-columns';
import { isSameValue } from './same-value';
import { hasFormulas, isFormula } from './formula-text';
import type { ResolvedColumn } from './resolve-column';

/** What a cell holds, a formula too, and the row it is, or would be, in. */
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
        { value: column.stored(before), row: before },
        { value: column.stored(now), row: now },
      ),
  );
}

/** Whether a cell looks the same with both values. */
export function looksSame<T>(column: ResolvedColumn<T>, a: CellValue<T>, b: CellValue<T>): boolean {
  // Not the results: a row of before is not in the sheet any more (#887, D23).
  if (hasFormulas(column.source) && (isFormula(a.value) || isFormula(b.value))) {
    return a.value === b.value;
  }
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
