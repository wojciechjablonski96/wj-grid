/**
 * The keyboard model of the filter row (#273, D14, D15): pure functions over the shown column ids.
 * A filter cell is addressed by its column, never by a row number; the leaf header row stays
 * logical row 0 and the first body row 1.
 */

import { clamp } from './clamp';
import {
  type ActiveCell,
  type FilterFocus,
  type GridDims,
  type GridPosition,
  type KeyMods,
  RESERVED,
} from './grid-navigation';

/** Where a key moves focus to in the filter row: the index of a shown column. */
export interface FilterPosition {
  readonly filterColumn: number;
}

/**
 * Where a key moves focus when it involves the filter row: Down from a leaf header and Up from the
 * first body row, and the arrows, Home and End from a filter cell. `null` is a key without a rule
 * of its own: the caller asks for it as from the leaf header.
 */
export function nextFilterCell(
  active: ActiveCell,
  key: string,
  mods: KeyMods,
  dims: GridDims,
): FilterPosition | GridPosition | typeof RESERVED | null {
  if (mods.alt || mods.ctrl || mods.meta || mods.shift) {
    return null;
  }
  if (active.kind === 'filter') {
    return keyOnFilter(key, active.column, dims);
  }
  if (active.kind === 'group') {
    return null;
  }
  const isIntoRow =
    (key === 'ArrowDown' && active.row === 0) || (key === 'ArrowUp' && active.row === 1);
  return isIntoRow ? { filterColumn: active.column } : null;
}

function keyOnFilter(
  key: string,
  column: number,
  dims: GridDims,
): FilterPosition | GridPosition | typeof RESERVED | null {
  const lastColumn = dims.columnCount - 1;
  const back = dims.rtl ? 1 : -1;
  switch (key) {
    case 'ArrowUp':
      return { row: 0, column };
    case 'ArrowDown':
      return dims.rowCount > 0 ? { row: 1, column } : RESERVED;
    case 'ArrowLeft':
      return { filterColumn: clamp(column + back, 0, lastColumn) };
    case 'ArrowRight':
      return { filterColumn: clamp(column - back, 0, lastColumn) };
    case 'Home':
      return { filterColumn: 0 };
    case 'End':
      return { filterColumn: lastColumn };
    default:
      return null;
  }
}

/**
 * The filter focus after the shown columns or the row changed: the same column wherever it is now,
 * else the one in its place; `null` when the row is not shown, and focus goes to the leaf header.
 * Unchanged input returns the same object, so an open cell stays open while its filter applies.
 */
export function recoverFilterFocus(
  active: FilterFocus,
  shownIds: readonly string[],
  isRowShown: boolean,
): FilterFocus | null {
  if (!isRowShown || shownIds.length === 0) {
    return null;
  }
  const index = shownIds.indexOf(active.columnId);
  if (index < 0) {
    return filterFocusAt(Math.min(active.column, shownIds.length - 1), shownIds);
  }
  return index === active.column ? active : { ...active, column: index };
}

/** The focus of the filter cell of the shown column `column`, in navigation mode. */
export function filterFocusAt(column: number, shownIds: readonly string[]): FilterFocus {
  return { kind: 'filter', columnId: shownIds[column], column, mode: 'navigation' };
}
