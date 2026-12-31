import { PIVOT_ROWS_ID } from '../../core/contracts/pivot-port';
import type { PivotQuestion } from '../../core/contracts/remote-port';
import { readPivotColumnId } from '../../core/logic/pivot-ids';
import type { WjGridPivotSort } from '../../core/model/wj-grid-remote-pivot';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';
import type { PivotContent } from './pivot-layout';
import { type PivotPlan, nameOf } from './pivot-plan';

/** A key of the sort, with the cells of the pivot that it means. */
interface EffectiveSort {
  readonly key: WjGridSortKey;
  /** `null` for the values of the groups. */
  readonly by: WjGridPivotSort['by'];
}

/** What a server is asked for a pivot (#889, D5). */
export function pivotQuestion(
  { columnFields, values }: PivotPlan,
  { maxColumns, sort }: { maxColumns: number; sort: readonly WjGridSortKey[] },
): PivotQuestion {
  const columns = columnFields.map(({ id }) => id);
  return {
    columns,
    values: values.map(({ columnId, aggregate, column }) => ({
      columnId,
      aggregate: columnId === null ? 'count' : (nameOf(column.source.aggregate!) ?? 'custom'),
      chosen: aggregate,
    })),
    sort: sortOf(effectiveSort({ columnIds: columns, values }, sort)),
    // The totals of the rows take a place of each value.
    maxPaths: Math.max(0, Math.floor(maxColumns / values.length) - 1),
  };
}

/**
 * The first key that means something in the pivot, known by its id alone: whether there is such a
 * column is not known before the answer (D4).
 */
export function effectiveSort(
  content: PivotContent,
  keys: readonly WjGridSortKey[],
): EffectiveSort | null {
  for (const key of keys) {
    const by = cellsOf(content, key.columnId);
    if (by !== undefined) {
      return { key, by };
    }
  }
  return null;
}

/** The cells under a made column; `undefined` when the pivot has no such column. */
function cellsOf({ columnIds, values }: PivotContent, id: string): EffectiveSort['by'] | undefined {
  if (id === PIVOT_ROWS_ID) {
    return null;
  }
  const parts = readPivotColumnId(id);
  // "2025" of the year is not "2025" of the field that took its place.
  if (!parts?.steps.every(({ columnId }, index) => columnId === columnIds[index])) {
    return undefined;
  }
  const value = values.findIndex(
    ({ columnId, aggregate, column }) =>
      columnId === parts.columnId && aggregate === parts.aggregate && column.source.sortable,
  );
  return value < 0 ? undefined : { path: parts.steps.map(({ key }) => key), value };
}

/** Ascending by the values of the groups is the order without a sort. */
function sortOf(sort: EffectiveSort | null): WjGridPivotSort | null {
  return sort && (sort.by !== null || sort.key.direction === 'desc')
    ? { direction: sort.key.direction, by: sort.by }
    : null;
}
