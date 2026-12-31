import { isHiddenByUser } from '../logic/shown-columns';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { WjGridState } from '../model/wj-grid-state';
import type { StateOffer } from './state-offer';
import { asksTheSame, SAME_PART, type StateParts } from './state-parts';

/** The state with the parts of an answer that ask for something else (#894, D9). */
export function stateWith(
  parts: StateParts,
  state: WjGridState,
  now: StateParts,
  offer: StateOffer,
): WjGridState {
  const { sort, filters, groupBy, shownColumns } = parts;
  return {
    ...state,
    ...(sort && !(now.sort && SAME_PART.sort(sort, now.sort)) && { sort }),
    ...(filters &&
      !(now.filters && SAME_PART.filters(filters, now.filters)) &&
      filtersWith(filters, state, now.filters)),
    ...(groupBy && !(now.groupBy && SAME_PART.groupBy(groupBy, now.groupBy)) && { groupBy }),
    ...(shownColumns &&
      !(now.shownColumns && SAME_PART.shownColumns(shownColumns, now.shownColumns)) && {
        visibility: visibilityWith(shownColumns, state, offer),
      }),
  };
}

/** No filter at all for an empty list; else those of the answer, beside those it cannot say. */
function filtersWith(
  asked: ReadonlyMap<string, WjGridColumnFilter>,
  { filters = {} }: WjGridState,
  now: StateParts['filters'],
): Pick<WjGridState, 'filters' | 'combinedFilter' | 'quickFilter'> {
  if (asked.size === 0) {
    return { filters: {}, combinedFilter: null, quickFilter: '' };
  }
  const kept = Object.entries(filters).filter(([id]) => !now?.has(id) && !asked.has(id));
  const wanted = [...asked].map(([id, filter]): [string, WjGridColumnFilter] => {
    const old = now?.get(id);
    return [id, old && asksTheSame(filter, old) ? old : filter];
  });
  return { filters: Object.fromEntries([...kept, ...wanted]) };
}

/** Writes only the columns that change, so that the others follow the app as before. */
function visibilityWith(
  shown: readonly string[],
  { visibility = {} }: WjGridState,
  { columns, ids }: StateOffer,
): NonNullable<WjGridState['visibility']> {
  const changed = columns
    .filter(({ id }) => ids.shownColumns?.includes(id))
    .filter((column) => isHiddenByUser(column, visibility) === shown.includes(column.id));
  return {
    ...visibility,
    ...Object.fromEntries(changed.map(({ id }) => [id, shown.includes(id)])),
  };
}
