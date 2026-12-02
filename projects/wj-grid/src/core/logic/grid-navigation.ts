/**
 * The grid's keyboard model and focus recovery: pure functions over row and column indices, so
 * they work on all rows, rendered or not.
 *
 * Logical rows: 0 is the header row, data row `i` (0-based) is logical row `i + 1`, which is
 * `aria-rowindex` `i + 2`.
 */

import { clamp } from './clamp';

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

export interface GridDims {
  /** Data rows; logical rows run from 0 to `rowCount`. */
  readonly rowCount: number;
  readonly columnCount: number;
  readonly pageRows: number;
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
      return { row: Math.min(dims.rowCount, pos.row + dims.pageRows), column: pos.column };
    case 'PageUp':
      return { row: pos.row === 0 ? 0 : Math.max(1, pos.row - dims.pageRows), column: pos.column };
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
 * The active cell after the rows or the columns changed. The row is found by its key, else at
 * its old index clamped to the new count; the column by its id, else clamped. `moved` tells
 * whether the user has moved or focused a cell yet: before that, rows arriving after an empty
 * load take the active cell from the header to the first data row. The mode is kept only when
 * the same cell merely changed index. Unchanged input returns the same object.
 */
export function recoverFocus(
  active: CellFocus | null,
  rowKeys: readonly unknown[],
  columnIds: readonly string[],
  moved: boolean,
): CellFocus | null {
  if (columnIds.length === 0) {
    return null;
  }
  if (active === null) {
    return cellAt(rowKeys.length > 0 ? 1 : 0, 0, rowKeys, columnIds, 'navigation');
  }
  const row = recoveredRow(active, rowKeys, moved);
  const column = recoveredColumn(active, columnIds);
  const next = cellAt(row, column, rowKeys, columnIds, active.mode);
  const sameCell = next.rowKey === active.rowKey && next.columnId === active.columnId;
  if (!sameCell) {
    return { ...next, mode: 'navigation' };
  }
  return next.row === active.row && next.column === active.column ? active : next;
}

/**
 * The header stays the header, unless rows arrived before the user moved; a data row is found by
 * its key, else kept at its index clamped to the new count.
 */
function recoveredRow(active: CellFocus, rowKeys: readonly unknown[], moved: boolean): number {
  if (active.row === 0) {
    return !moved && rowKeys.length > 0 ? 1 : 0;
  }
  const index = rowKeys.indexOf(active.rowKey);
  return index >= 0 ? index + 1 : Math.min(active.row, rowKeys.length);
}

/** The column found by its id, else kept at its index clamped to the new count. */
function recoveredColumn(active: CellFocus, columnIds: readonly string[]): number {
  const index = columnIds.indexOf(active.columnId);
  return index >= 0 ? index : Math.min(active.column, columnIds.length - 1);
}

/** Data rows that fit below the header, minus one, so a page keeps one row of context. */
export function pageRows(viewportPx: number, headerPx: number, rowPx: number): number {
  if (rowPx <= 0) {
    return 1;
  }
  return Math.max(1, Math.floor((viewportPx - headerPx) / rowPx) - 1);
}

function cellAt(
  row: number,
  column: number,
  rowKeys: readonly unknown[],
  columnIds: readonly string[],
  mode: GridMode,
): CellFocus {
  return {
    kind: 'cell',
    row,
    column,
    rowKey: row > 0 ? rowKeys[row - 1] : null,
    columnId: columnIds[column],
    mode,
  };
}
