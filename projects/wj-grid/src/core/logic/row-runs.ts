import type { WjGridResolvedColumn } from './resolve-column';
import { valueKeyOf } from './value-key';

/** The rows a run that began above the view shows its value in (#288, D2), by index. */
export interface ViewStart {
  /** The first row wholly in view. */
  readonly whole: number;
  /** The row the top of the view cuts; `whole` when it cuts none. */
  readonly cut: number;
}

/** Whether the cell of `row` shows the same as the one above it, by the column's `spanRows` (D1). */
export function joinsRows<T>(column: WjGridResolvedColumn<T>, row: T, above: T): boolean {
  const { spanRows } = column.source;
  if (typeof spanRows === 'function') {
    return spanRows(row, above);
  }
  if (!spanRows) {
    return false;
  }
  const keyOf = valueKeyOf(
    column.source,
    (one) => column.value(one),
    (one) => column.text(one),
  );
  const key = keyOf(row);
  return key !== null && key === keyOf(above);
}

/** The first rows in view, for a view that starts at `top`. */
export function viewStartAt(
  top: number,
  rows: { indexAt(top: number): number; offsetOf(index: number): number },
): ViewStart {
  const cut = rows.indexAt(top);
  return { cut, whole: rows.offsetOf(cut) < top ? cut + 1 : cut };
}
