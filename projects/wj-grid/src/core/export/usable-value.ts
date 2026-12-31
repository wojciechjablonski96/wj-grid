import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';

/** What a file writes in place of the text; an app may have put no real number or day there. */
export function usableValue({ value }: WjGridTableCell): number | bigint | Date | undefined {
  const isNumber = typeof value === 'bigint' || Number.isFinite(value);
  const isDay = value instanceof Date && !Number.isNaN(value.getTime());
  return isNumber || isDay ? value : undefined;
}

/** Whether its text is at the end of the line, as numbers are. */
export function isNumber(cell: WjGridTableCell | undefined): boolean {
  const value = cell && usableValue(cell);
  return value !== undefined && !(value instanceof Date);
}

/** Which columns are of numbers, so that their headers are above them; by their first values. */
export function numberColumns({ columns, rows }: WjGridTable): readonly boolean[] {
  const data = rows.filter(({ kind }) => kind === 'row' || kind === 'context');
  // A group may have a count in a column of names. But a pivot has only groups.
  const typical = data.length > 0 ? data : rows;
  return columns.map((_, column) => hasNumbers(typical, column));
}

function hasNumbers(rows: readonly WjGridTableRow[], column: number): boolean {
  const first = rows.find(
    ({ cells }) => cells[column] !== undefined && usableValue(cells[column]) !== undefined,
  );
  return first !== undefined && isNumber(first.cells[column]);
}
