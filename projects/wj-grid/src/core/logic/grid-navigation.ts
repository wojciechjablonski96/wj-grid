/**
 * The grid's keyboard model and focus recovery: pure functions over row and column indices, so
 * they work on all rows, rendered or not.
 *
 * Logical rows: 0 is the header row, then the top rows, the data rows and the bottom rows, in
 * display order (`row-sections.ts`). With one header row, logical row `r` is `aria-rowindex`
 * `r + 1`.
 */

import { clamp } from './clamp';
import {
  lastRow,
  placeOf,
  type RowCounts,
  type RowPlace,
  type RowSection,
  rowOf,
} from './row-sections';

/** Navigation moves between cells; interaction keeps the keys inside a cell's widgets. */
export type GridMode = 'navigation' | 'interaction';

export interface GridPosition {
  /** 0 is the header row. */
  readonly row: number;
  readonly column: number;
}

/** A leaf header or a body cell as the active cell: logical row 0 is the leaf header row. */
export interface CellFocus extends GridPosition {
  readonly kind: 'cell';
  /** The row's section and its index in it, built with `row` by {@link cellFocusAt}. */
  readonly place: RowPlace;
  /** The row's key, `null` on the header row. */
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly mode: GridMode;
}

/**
 * A group cell as the active cell (#264, D2): its group and the origin column, one of the
 * columns the active fragment spans. A group cell has no interaction mode.
 */
export interface GroupFocus {
  readonly kind: 'group';
  readonly groupId: string;
  readonly originColumnId: string;
  readonly mode: 'navigation';
}

/** The active cell: the grid's single Tab stop, whether or not the grid has focus. */
export type ActiveCell = CellFocus | GroupFocus;

/** The keys of each section, in display order. */
export interface RowKeys {
  readonly top: readonly unknown[];
  readonly data: readonly unknown[];
  readonly bottom: readonly unknown[];
}

/** The number of rows of each section: the lengths of its keys. */
export function countsOf(rowKeys: RowKeys): RowCounts {
  return { top: rowKeys.top.length, data: rowKeys.data.length, bottom: rowKeys.bottom.length };
}

export interface GridDims {
  /** Rows below the header, in every section; logical rows run from 0 to `rowCount`. */
  readonly rowCount: number;
  readonly columnCount: number;
  /** The logical row a Page key moves to from `row`: down by 1, up by -1 (#268, D11). */
  pageTarget(row: number, direction: 1 | -1): number;
  readonly rtl: boolean;
}

export interface KeyMods {
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

/** A key the grid keeps for a later phase: its default is prevented and nothing moves. */
export const RESERVED = 'reserved';

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Where a key moves the active cell: a position, {@link RESERVED}, or `null` for a key the grid
 * leaves to the content, the browser and the OS. Ctrl means `ctrl || meta` on every platform.
 */
export function nextCell(
  pos: GridPosition,
  key: string,
  mods: KeyMods,
  dims: GridDims,
): GridPosition | typeof RESERVED | null {
  // The order is the contract (src/README.md, Keyboard contract): Alt leaves every key alone,
  // Space and Shift+arrows are reserved, other Shift keys and Ctrl keys only jump, then the moves.
  if (mods.alt) {
    return null;
  }
  const ctrl = mods.ctrl || mods.meta;
  if (isReservedKey(key, mods)) {
    return ctrl ? null : RESERVED;
  }
  if (mods.shift) {
    return null;
  }
  if (ctrl) {
    return ctrlJump(key, dims);
  }
  const lastColumn = dims.columnCount - 1;
  const back = dims.rtl ? 1 : -1;
  switch (key) {
    case 'ArrowUp':
      return { row: Math.max(0, pos.row - 1), column: pos.column };
    case 'ArrowDown':
      return { row: Math.min(dims.rowCount, pos.row + 1), column: pos.column };
    case 'ArrowLeft':
      return { row: pos.row, column: clamp(pos.column + back, 0, lastColumn) };
    case 'ArrowRight':
      return { row: pos.row, column: clamp(pos.column - back, 0, lastColumn) };
    case 'Home':
      return { row: pos.row, column: 0 };
    case 'End':
      return { row: pos.row, column: lastColumn };
    case 'PageDown':
      return { row: Math.min(dims.rowCount, dims.pageTarget(pos.row, 1)), column: pos.column };
    case 'PageUp':
      return { row: Math.min(dims.rowCount, dims.pageTarget(pos.row, -1)), column: pos.column };
    default:
      return null;
  }
}

/** Space and Shift+arrows, which the grid keeps for a later phase. */
function isReservedKey(key: string, mods: KeyMods): boolean {
  return key === ' ' || (mods.shift && ARROWS.has(key));
}

/** Ctrl+Home goes to the first header cell, Ctrl+End to the last cell; other Ctrl keys are left. */
function ctrlJump(key: string, dims: GridDims): GridPosition | null {
  switch (key) {
    case 'Home':
      return { row: 0, column: 0 };
    case 'End':
      return { row: dims.rowCount, column: dims.columnCount - 1 };
    default:
      return null;
  }
}

/**
 * The active cell after the rows or the columns changed. A row is looked for by its key in its own
 * section, else kept at its old index clamped to the section; an emptied top section gives the
 * first data row, an emptied bottom section the last one, and no data rows give the header. The
 * column is found by its id, else clamped. `moved` tells whether the user has moved or focused a
 * cell yet: before that, rows arriving after an empty load take the active cell from the header to
 * row 1. The mode is kept only on the same section, row key and column id. Unchanged input returns
 * the same object.
 */
export function recoverFocus(
  active: CellFocus | null,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  moved: boolean,
): CellFocus | null {
  if (columnIds.length === 0) {
    return null;
  }
  const counts = countsOf(rowKeys);
  if (active === null) {
    return cellFocusAt(lastRow(counts) > 0 ? 1 : 0, 0, rowKeys, columnIds, 'navigation');
  }
  const row = recoveredRow(active, rowKeys, counts, moved);
  const column = recoveredColumn(active, columnIds);
  const next = cellFocusAt(row, column, rowKeys, columnIds, active.mode);
  if (!isSameCell(next, active)) {
    return { ...next, mode: 'navigation' };
  }
  return isSamePosition(next, active) ? active : next;
}

/**
 * The one builder of cell foci, so `row` and `place` always agree: `place` and `rowKey` come from
 * `row` and the keys, for `0 <= row <= lastRow(countsOf(rowKeys))`.
 */
export function cellFocusAt(
  row: number,
  column: number,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  mode: GridMode,
): CellFocus {
  const place = placeOf(row, countsOf(rowKeys));
  return {
    kind: 'cell',
    row,
    column,
    place,
    rowKey: place.section === 'header' ? null : rowKeys[place.section][place.index],
    columnId: columnIds[column],
    mode,
  };
}

/**
 * The header stays the header, unless rows arrived before the user moved; any other row is found
 * by its key in its own section, else kept at its index clamped to that section.
 */
function recoveredRow(
  active: CellFocus,
  rowKeys: RowKeys,
  counts: RowCounts,
  moved: boolean,
): number {
  const place = active.place;
  if (place.section === 'header') {
    return !moved && lastRow(counts) > 0 ? 1 : 0;
  }
  const keys = rowKeys[place.section];
  if (keys.length === 0) {
    return rowNearEmptied(place.section, counts);
  }
  const index = keys.indexOf(active.rowKey);
  return rowOf(place.section, index >= 0 ? index : Math.min(place.index, keys.length - 1), counts);
}

/** From an emptied section: the data row next to it, or the header without data rows. */
function rowNearEmptied(section: RowSection, counts: RowCounts): number {
  if (counts.data === 0) {
    return 0;
  }
  return rowOf('data', section === 'bottom' ? counts.data - 1 : 0, counts);
}

/** The column found by its id, else kept at its index clamped to the new count. */
function recoveredColumn(active: CellFocus, columnIds: readonly string[]): number {
  const index = columnIds.indexOf(active.columnId);
  return index >= 0 ? index : Math.min(active.column, columnIds.length - 1);
}

/** The same section, row key and column id: the cell may still have moved. */
function isSameCell(next: CellFocus, active: CellFocus): boolean {
  return (
    next.place.section === active.place.section &&
    next.rowKey === active.rowKey &&
    next.columnId === active.columnId
  );
}

/** The same row, column and index in the section: nothing to tell the active cell. */
function isSamePosition(next: CellFocus, active: CellFocus): boolean {
  return (
    next.row === active.row &&
    next.column === active.column &&
    placeIndex(next.place) === placeIndex(active.place) &&
    next.mode === active.mode
  );
}

/** The index in the section, -1 on the header. */
function placeIndex(place: RowPlace): number {
  return place.section === 'header' ? -1 : place.index;
}
