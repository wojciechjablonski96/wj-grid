import type { Placement } from '../../core/logic/column-moves';
import type { WjGridPin } from '../../core/model/wj-grid-column-base';

/** What the first measures of a column drag depend on (#857, D2): they hold while it is the same. */
export interface DragConditions {
  /** The width inside the grid, in px. */
  readonly innerWidth: number;
  readonly rootFontSize: number;
  /** The legal places of the unit, which the preview does not change. */
  readonly placements: readonly Placement[];
  /** The shown columns by id: the preview changes their order and nothing else. */
  readonly columns: ReadonlyMap<string, ColumnCondition>;
}

export interface ColumnCondition {
  readonly side: WjGridPin;
  /** In rem. */
  readonly width: number;
}

/**
 * How much a width may differ, in rem. Widths are rounded to 1/64 rem and the rest goes to the next
 * column, so another order gives a flexible column 1/64 more or less.
 */
const WIDTH_TOLERANCE = 1.5 / 64;

/** Whether what was measured under `start` still holds under `now`. */
export function hasSameConditions(start: DragConditions, now: DragConditions): boolean {
  return (
    start.innerWidth === now.innerWidth &&
    start.rootFontSize === now.rootFontSize &&
    hasSamePlacements(start.placements, now.placements) &&
    hasSameColumns(start.columns, now.columns)
  );
}

function hasSamePlacements(start: readonly Placement[], now: readonly Placement[]): boolean {
  return (
    start === now ||
    (start.length === now.length &&
      start.every((placement, index) => isSamePlacement(placement, now[index])))
  );
}

function isSamePlacement(a: Placement, b: Placement): boolean {
  return (
    a.previous === b.previous &&
    a.next === b.next &&
    a.target?.anchorId === b.target?.anchorId &&
    a.target?.side === b.target?.side
  );
}

function hasSameColumns(
  start: ReadonlyMap<string, ColumnCondition>,
  now: ReadonlyMap<string, ColumnCondition>,
): boolean {
  return (
    start.size === now.size &&
    [...start].every(([id, column]) => {
      const current = now.get(id);
      return (
        current?.side === column.side && Math.abs(current.width - column.width) < WIDTH_TOLERANCE
      );
    })
  );
}
