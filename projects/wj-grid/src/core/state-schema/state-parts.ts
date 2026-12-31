import { isSameFilter } from '../logic/same-filter';
import { isHiddenByUser } from '../logic/shown-columns';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { WjGridState } from '../model/wj-grid-state';
import type { WjGridStatePart } from '../model/wj-grid-state-schema';
import { itemOfFilter } from './answer-filter';
import type { StateOffer } from './state-offer';

/** The parts of an answer with the ids of the grid; one that is not there stays as it is. */
export interface StateParts {
  readonly sort?: readonly WjGridSortKey[];
  readonly filters?: ReadonlyMap<string, WjGridColumnFilter>;
  readonly groupBy?: readonly string[];
  /** Without the column that is always shown. */
  readonly shownColumns?: readonly string[];
}

/** What of a state an answer can say exactly; the other parts are not there (#894, D10). */
export function partsOfState(
  state: WjGridState,
  offer: StateOffer,
  fold: (text: string) => string,
): StateParts {
  const { ids, columns } = offer;
  const { sort = [], groupBy = [], visibility = {} } = state;
  const sortIds = sort.map(({ columnId }) => columnId);
  const shown = columns.filter(
    (column) => ids.shownColumns?.includes(column.id) && !isHiddenByUser(column, visibility),
  );
  return {
    ...(canSay(sortIds, ids.sort) && sort.length <= offer.maxSortKeys && { sort }),
    ...(ids.filters && { filters: sayableFilters(state, ids.filters, offer, fold) }),
    ...(canSay(groupBy, ids.groupBy) && { groupBy }),
    ...(ids.shownColumns && { shownColumns: shown.map(({ id }) => id) }),
  };
}

/** Whether two values of a part ask the same (#894, D9). */
export const SAME_PART: {
  readonly [P in WjGridStatePart]: (
    a: NonNullable<StateParts[P]>,
    b: NonNullable<StateParts[P]>,
  ) => boolean;
} = {
  sort: (a, b) =>
    a.length === b.length &&
    a.every(
      ({ columnId, direction }, index) =>
        columnId === b[index].columnId && direction === b[index].direction,
    ),
  filters: (a, b) =>
    a.size === b.size && [...a].every(([id, filter]) => asksTheSame(filter, b.get(id))),
  groupBy: (a, b) => a.length === b.length && a.every((id, index) => id === b[index]),
  shownColumns: hasTheSame,
};

/** Whether two filters ask the same, with the keys of a set in any order. */
export function asksTheSame(a: WjGridColumnFilter, b: WjGridColumnFilter | undefined): boolean {
  if (a.values && b?.values) {
    return hasTheSame(a.values, b.values);
  }
  return isSameFilter(a, b ?? null);
}

/** Whether all are offered, each once. */
function canSay(columnIds: readonly string[], offered: readonly string[] | undefined): boolean {
  return (
    offered !== undefined &&
    new Set(columnIds).size === columnIds.length &&
    columnIds.every((id) => offered.includes(id))
  );
}

/** The filters that an item says exactly; not there when there are filters and none is. */
function sayableFilters(
  state: WjGridState,
  offered: readonly string[],
  { branches }: StateOffer,
  fold: (text: string) => string,
): ReadonlyMap<string, WjGridColumnFilter> | undefined {
  const filters = new Map(Object.entries(state.filters ?? {}));
  const sayable = new Map<string, WjGridColumnFilter>();
  for (const id of offered) {
    const filter = filters.get(id);
    if (filter && itemOfFilter(id, filter, { branches, fold })) {
      sayable.set(id, filter);
    }
  }
  const hasFilters = filters.size > 0 || !!state.combinedFilter || !!state.quickFilter;
  return hasFilters && sayable.size === 0 ? undefined : sayable;
}

function hasTheSame<V>(a: readonly V[], b: readonly V[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}
