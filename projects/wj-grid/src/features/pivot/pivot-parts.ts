import type { PivotCellSource, PivotPath } from './pivot-layout';

/** The columns that the one with this id is the total of, other totals too (#891, D5). */
export function partsOf(
  cells: ReadonlyMap<string, PivotCellSource>,
  columnId: string,
): ReadonlySet<string> {
  const total = cells.get(columnId);
  if (!total) {
    return new Set();
  }
  const parts = [...cells].filter(
    ([, { path, value }]) => value === total.value && isInside(path, total.path),
  );
  return new Set(parts.map(([id]) => id));
}

/** Whether a path goes on from `outer`; every path but itself does from `null`, all the rows. */
function isInside(path: PivotPath | null, outer: PivotPath | null): boolean {
  let around = path;
  while (around !== null) {
    around = around.parent;
    if (around === outer) {
      return true;
    }
  }
  return false;
}
