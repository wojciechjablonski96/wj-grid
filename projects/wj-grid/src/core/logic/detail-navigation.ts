/**
 * The keyboard model of the details of rows (#287, D5): pure functions. A detail is addressed by the
 * logical row of its master; it is below every cell of it, and above the next row.
 */

import {
  type ActiveCell,
  type CellFocus,
  type DetailFocus,
  type GridPosition,
  type KeyMods,
  RESERVED,
} from './grid-navigation';

/** Where a key moves focus to: the detail of a logical row, and the column to leave it by. */
export interface DetailPosition {
  readonly detailRow: number;
  readonly column: number;
}

/** What {@link nextDetailCell} needs to know of the rows. */
export interface DetailRows {
  /** Logical rows run up to it. */
  readonly rowCount: number;
  /** Whether a logical row has its detail open. */
  hasDetail(row: number): boolean;
}

/**
 * Where a key moves focus when a detail is involved: Down from its master, Up from the row below,
 * and the arrows, Home and End from a detail. `null` is a key without a rule of its own: the caller
 * asks for it as from the master.
 */
export function nextDetailCell(
  active: ActiveCell,
  key: string,
  mods: KeyMods,
  rows: DetailRows,
): DetailPosition | GridPosition | typeof RESERVED | null {
  if (mods.alt || mods.ctrl || mods.meta || mods.shift) {
    return null;
  }
  switch (active.kind) {
    case 'detail':
      return keyOnDetail(key, active, rows);
    case 'cell':
      return keyIntoDetail(key, active, rows);
    case 'group':
    case 'filter':
      return null;
  }
}

function keyIntoDetail(
  key: string,
  { row, column }: GridPosition,
  rows: DetailRows,
): DetailPosition | null {
  if (key === 'ArrowDown' && rows.hasDetail(row)) {
    return { detailRow: row, column };
  }
  if (key === 'ArrowUp' && rows.hasDetail(row - 1)) {
    return { detailRow: row - 1, column };
  }
  return null;
}

function keyOnDetail(
  key: string,
  { row, column }: GridPosition,
  { rowCount }: DetailRows,
): GridPosition | typeof RESERVED | null {
  switch (key) {
    case 'ArrowUp':
      return { row, column };
    case 'ArrowDown':
      return row < rowCount ? { row: row + 1, column } : RESERVED;
    case 'ArrowLeft':
    case 'ArrowRight':
    case 'Home':
    case 'End':
      return RESERVED;
    default:
      return null;
  }
}

/** The cell of its master that a detail stands for: where focus goes when it closes. */
export function masterCellOf(active: DetailFocus): CellFocus {
  return { ...active, kind: 'cell' };
}

/** The detail under a cell. */
export function detailUnder(cell: CellFocus): DetailFocus {
  return { ...cell, kind: 'detail' };
}
