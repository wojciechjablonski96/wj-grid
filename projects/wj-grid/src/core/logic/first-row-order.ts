import type { GroupRow } from './group-rows';
import type { SortColumn } from './sort-rows';

/** Orders groups as their first rows would be: the rows of a group share the value. */
export function ofFirstRow<T>(order: SortColumn<T>): SortColumn<GroupRow<T>> {
  return {
    keyOf: ({ rows }) => order.keyOf(rows[0]),
    compare: (a, b, groupA, groupB) => order.compare(a, b, groupA.rows[0], groupB.rows[0]),
  };
}
