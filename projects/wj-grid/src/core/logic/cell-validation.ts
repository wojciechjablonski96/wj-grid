import type { ResolvedColumn } from './resolve-column';

/** Why the app refuses `value` in the cell of `row`, in its words; `null` when it takes it. */
export function refusalOf<T>(column: ResolvedColumn<T>, value: unknown, row: T): string | null {
  // An empty message says nothing is wrong.
  return column.source.validate?.(value, row) || null;
}

/**
 * The same for what a person writes, which of a formula is judged by its `result` (#887, D16): a
 * blank one is not asked about.
 */
export function refusalOfWritten<T>(
  column: ResolvedColumn<T>,
  written: unknown,
  result: unknown,
  row: T,
): string | null {
  const isBlankResult = result === null && written !== null;
  return isBlankResult ? null : refusalOf(column, result, row);
}

/** What is wrong with the cell of `row` as it is; `null` when nothing is. */
export function errorOf<T>(column: ResolvedColumn<T>, row: T): string | null {
  return column.source.cellError?.(row) || null;
}

type NamingColumn<T> = Pick<ResolvedColumn<T>, 'header' | 'rowHeader' | 'text'>;

/** The name of a cell outside its row: the header, and the text that names the row. */
export function cellName<T>(
  columns: readonly NamingColumn<T>[],
  column: NamingColumn<T>,
  row: T,
): string {
  const naming = columns.find(({ rowHeader }) => rowHeader);
  const name = naming && naming !== column ? naming.text(row) : '';
  return name === '' ? column.header : `${column.header}, ${name}`;
}
