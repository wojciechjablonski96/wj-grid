import type { WjGridColumnBase, WjGridColumnType } from '../model/wj-grid-column-base';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../model/wj-grid-combined-filter';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import { type FilterColumn, type RowTest, effectiveFilter, filterTest } from './filter-rows';

/** How deep groups can be, the outermost one included (#787, D6). */
export const MAX_COMBINED_LEVELS = 10;

/** Whether an item of a filter across columns is a group of others. */
export function isCombinedGroup(item: WjGridCombinedFilterItem): item is WjGridCombinedFilter {
  return 'items' in item;
}

/** The conditions of an item, at every level, in their order. */
export function combinedConditions(
  item: WjGridCombinedFilterItem,
): readonly WjGridCombinedCondition[] {
  return isCombinedGroup(item) ? item.items.flatMap(combinedConditions) : [item];
}

/** A condition as the filter of its column alone. */
export function columnFilterOf(condition: WjGridCombinedCondition): WjGridColumnFilter {
  return 'values' in condition ? condition : { conditions: [condition] };
}

/**
 * The part of a well-formed filter that takes effect, `null` when none does (#787, D4, D5). What
 * cannot be applied is left out before the join, and a group of one item is that item: a join of
 * one thing says nothing. The outermost item is always a group.
 */
export function effectiveCombinedFilter<T>(
  filter: WjGridCombinedFilter | null,
  columns: readonly WjGridColumnBase<T>[],
  fold: (text: string) => string,
): WjGridCombinedFilter | null {
  const types = new Map(
    columns.filter((column) => column.filterable).map(({ id, type }) => [id, type ?? 'text']),
  );
  const item = filter && effectiveItem(filter, types, fold);
  return item === null || isCombinedGroup(item) ? item : { join: 'and', items: [item] };
}

/** What takes effect of an item, given the types of the columns that filter. */
function effectiveItem(
  item: WjGridCombinedFilterItem,
  types: ReadonlyMap<string, WjGridColumnType>,
  fold: (text: string) => string,
): WjGridCombinedFilterItem | null {
  if (!isCombinedGroup(item)) {
    const type = types.get(item.columnId);
    return type && effectiveFilter(columnFilterOf(item), type, fold) ? item : null;
  }
  const items = item.items
    .map((each) => effectiveItem(each, types, fold))
    .filter((each) => each !== null);
  return items.length > 1 ? { join: item.join, items } : (items[0] ?? null);
}

/** The test of an {@link effectiveCombinedFilter}; `targetOf` finds the column of a condition. */
export function combinedTest<T>(
  item: WjGridCombinedFilterItem,
  targetOf: (columnId: string) => FilterColumn<T>,
): RowTest<T> {
  if (!isCombinedGroup(item)) {
    return filterTest(columnFilterOf(item), targetOf(item.columnId));
  }
  const tests = item.items.map((each) => combinedTest(each, targetOf));
  return item.join === 'or'
    ? (row) => tests.some((test) => test(row))
    : (row) => tests.every((test) => test(row));
}
