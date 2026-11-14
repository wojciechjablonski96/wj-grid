/**
 * The grid's keyboard model and focus recovery: pure functions over row and column indices, so
 * they work on all rows, rendered or not (docs/designs/wj-grid-258-aria-keyboard-texts.md, § 2).
 *
 * Logical rows: 0 is the header row, data row `i` (0-based) is logical row `i + 1`, which is
 * `aria-rowindex` `i + 2`.
 */

/** Navigation moves between cells; interaction keeps the keys inside a cell's widgets (a2). */
export type GridMode = 'navigation' | 'interaction';

export interface GridPosition {
  /** 0 is the header row. */
  readonly row: number;
  readonly col: number;
}

/** The active cell: the grid's single Tab stop, whether or not the grid has focus. */
export interface ActiveCell extends GridPosition {
  /** The row's key, `null` on the header row. */
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly mode: GridMode;
}

export interface GridDims {
  /** Data rows; logical rows run from 0 to `rowCount`. */
  readonly rowCount: number;
  readonly colCount: number;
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
  const ctrl = mods.ctrl || mods.meta;
  if (mods.alt) {
    return null;
  }
  if (key === ' ' || (mods.shift && ARROWS.has(key))) {
    return ctrl ? null : RESERVED;
  }
  if (mods.shift) {
    return null;
  }
  const lastCol = dims.colCount - 1;
  if (ctrl) {
    if (key === 'Home') {
      return { row: 0, col: 0 };
    }
    return key === 'End' ? { row: dims.rowCount, col: lastCol } : null;
  }
  const back = dims.rtl ? 1 : -1;
  switch (key) {
    case 'ArrowUp':
      return { row: Math.max(0, pos.row - 1), col: pos.col };
    case 'ArrowDown':
      return { row: Math.min(dims.rowCount, pos.row + 1), col: pos.col };
    case 'ArrowLeft':
      return { row: pos.row, col: clamp(pos.col + back, 0, lastCol) };
    case 'ArrowRight':
      return { row: pos.row, col: clamp(pos.col - back, 0, lastCol) };
    case 'Home':
      return { row: pos.row, col: 0 };
    case 'End':
      return { row: pos.row, col: lastCol };
    case 'PageDown':
      return { row: Math.min(dims.rowCount, pos.row + dims.pageRows), col: pos.col };
    case 'PageUp':
      return { row: pos.row === 0 ? 0 : Math.max(1, pos.row - dims.pageRows), col: pos.col };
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
  active: ActiveCell | null,
  rowKeys: readonly unknown[],
  columnIds: readonly string[],
  moved: boolean,
): ActiveCell | null {
  if (columnIds.length === 0) {
    return null;
  }
  if (active === null) {
    const row = rowKeys.length > 0 ? 1 : 0;
    return cellAt(row, 0, rowKeys, columnIds, 'navigation');
  }
  let row: number;
  if (active.row === 0) {
    row = !moved && rowKeys.length > 0 ? 1 : 0;
  } else {
    const index = rowKeys.indexOf(active.rowKey);
    row = index >= 0 ? index + 1 : Math.min(active.row, rowKeys.length);
  }
  const found = columnIds.indexOf(active.columnId);
  const col = found >= 0 ? found : Math.min(active.col, columnIds.length - 1);
  const next = cellAt(row, col, rowKeys, columnIds, active.mode);
  if (next.rowKey !== active.rowKey || next.columnId !== active.columnId) {
    return { ...next, mode: 'navigation' };
  }
  return next.row === active.row && next.col === active.col ? active : next;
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
  col: number,
  rowKeys: readonly unknown[],
  columnIds: readonly string[],
  mode: GridMode,
): ActiveCell {
  return { row, col, rowKey: row > 0 ? rowKeys[row - 1] : null, columnId: columnIds[col], mode };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
