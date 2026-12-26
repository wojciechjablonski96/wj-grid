import type { WjGridCellRange } from '../model/wj-grid-cell-range';
import { areSameKeys } from './row-selection';

/** A cell among the data rows of the page and the shown columns, by place. */
export interface CellPlace {
  readonly row: number;
  readonly column: number;
}

/** The rectangle of a range of cells (#276), every bound included. */
export interface CellRect {
  readonly firstRow: number;
  readonly lastRow: number;
  readonly firstColumn: number;
  readonly lastColumn: number;
}

/** The rectangle with these two opposite corners. */
export function rectBetween(anchor: CellPlace, end: CellPlace): CellRect {
  return {
    firstRow: Math.min(anchor.row, end.row),
    lastRow: Math.max(anchor.row, end.row),
    firstColumn: Math.min(anchor.column, end.column),
    lastColumn: Math.max(anchor.column, end.column),
  };
}

export function isSamePlace(a: CellPlace, b: CellPlace): boolean {
  return a.row === b.row && a.column === b.column;
}

export function isSameRect(a: CellRect, b: CellRect): boolean {
  return (
    a.firstRow === b.firstRow &&
    a.lastRow === b.lastRow &&
    a.firstColumn === b.firstColumn &&
    a.lastColumn === b.lastColumn
  );
}

/** One cell is no range: the active cell stands for itself (D2). */
export function isOneCell(rect: CellRect): boolean {
  return rect.firstRow === rect.lastRow && rect.firstColumn === rect.lastColumn;
}

/** The same row objects and columns. */
export function isSameRange<T>(
  a: WjGridCellRange<T> | null,
  b: WjGridCellRange<T> | null,
): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return areSameKeys(a.rows, b.rows) && areSameKeys(a.columnIds, b.columnIds);
}

/**
 * The edges of the range a cell is on, as `data-wj-grid-range` holds them: `"top start"`, `""` for a
 * cell inside, `null` for one outside. A cell that covers others up to `lastColumn` counts by its own
 * column, and ends where they do (#288, D8).
 */
export function edgesAt(
  rect: CellRect,
  row: number,
  column: number,
  lastColumn = column,
): string | null {
  const isInside =
    row >= rect.firstRow &&
    row <= rect.lastRow &&
    column >= rect.firstColumn &&
    column <= rect.lastColumn;
  if (!isInside) {
    return null;
  }
  const edges = [
    { name: 'top', isOn: row === rect.firstRow },
    { name: 'bottom', isOn: row === rect.lastRow },
    { name: 'start', isOn: column === rect.firstColumn },
    { name: 'end', isOn: lastColumn >= rect.lastColumn },
  ];
  return edges
    .filter((edge) => edge.isOn)
    .map((edge) => edge.name)
    .join(' ');
}

/**
 * The column a move from `from` to `target` ends on: past columns without data (checkboxes), else
 * back towards `from`, which has data.
 */
export function dataColumnNear(target: number, from: number, isData: readonly boolean[]): number {
  const step = target < from ? -1 : 1;
  let column = target;
  while (column >= 0 && column < isData.length && !isData[column]) {
    column += step;
  }
  if (isData[column]) {
    return column;
  }
  column = target;
  while (column !== from && !isData[column]) {
    column -= step;
  }
  return column;
}
