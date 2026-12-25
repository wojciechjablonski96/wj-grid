import type { WjGridResolvedColumn } from './resolve-column';

/** Why the app refuses `value` in the cell of `row`, in its words; `null` when it takes it. */
export function refusalOf<T>(
  column: WjGridResolvedColumn<T>,
  value: unknown,
  row: T,
): string | null {
  // An empty message says nothing is wrong.
  return column.source.validate?.(value, row) || null;
}

/** What is wrong with the cell of `row` as it is; `null` when nothing is. */
export function errorOf<T>(column: WjGridResolvedColumn<T>, row: T): string | null {
  return column.source.cellError?.(row) || null;
}

/** The name of a cell outside its row: the header, and the text that names the row. */
export function cellName<T>(
  columns: readonly WjGridResolvedColumn<T>[],
  column: WjGridResolvedColumn<T>,
  row: T,
): string {
  const naming = columns.find(({ rowHeader }) => rowHeader);
  const name = naming && naming !== column ? naming.text(row) : '';
  return name === '' ? column.header : `${column.header}, ${name}`;
}
