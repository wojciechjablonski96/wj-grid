import type { CellPage } from '../../core/contracts/cell-selection-port';
import type { CellPlace } from '../../core/logic/cell-range';
import { areSameKeys } from '../../core/logic/row-selection';

/** Two corners, and the page their places belong to (#276, D2). */
export interface HeldCorners {
  readonly anchor: CellPlace;
  /** The other corner, which is the active cell for as long as the corners hold. */
  readonly end: CellPlace;
  readonly page: CellPage;
}

/**
 * The corners on `page`, moved with their rows; `null` when the columns are others, or a row
 * between the corners came, went or moved (#282, D5).
 */
export function cornersOn(held: HeldCorners, page: CellPage): HeldCorners | null {
  if (held.page === page) {
    return held;
  }
  if (!areSameKeys(held.page.columnIds, page.columnIds)) {
    return null;
  }
  const { anchor, end } = held;
  const first = Math.min(anchor.row, end.row);
  const keys = held.page.keys.slice(first, Math.max(anchor.row, end.row) + 1);
  const firstNow = page.keys.indexOf(keys[0]);
  if (firstNow < 0 || !areSameKeys(keys, page.keys.slice(firstNow, firstNow + keys.length))) {
    return null;
  }
  const moved = ({ row, column }: CellPlace): CellPlace => ({
    row: row - first + firstNow,
    column,
  });
  return { anchor: moved(anchor), end: moved(end), page };
}
