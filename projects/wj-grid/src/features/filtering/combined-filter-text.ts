import type { CombinedFilterColumn } from '../../core/contracts/combined-filter-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { columnFilterOf, isCombinedGroup } from '../../core/logic/combined-filter';
import { filterText, joinedText } from '../../core/logic/filter-text';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../../core/model/wj-grid-combined-filter';

/**
 * A filter across columns that takes effect, in words (#787, D8). The outermost group is joined as
 * the conditions of one column are; a group in it says its join before its parts.
 */
export function combinedFilterText(
  filter: WjGridCombinedFilter,
  columns: readonly CombinedFilterColumn[],
  locale: string,
  texts: WjGridTexts,
): string {
  const itemText = (item: WjGridCombinedFilterItem): string =>
    isCombinedGroup(item)
      ? texts.combinedFilterGroup(item.items.map(itemText), item.join)
      : combinedConditionText(item, columns, locale, texts);
  return joinedText(filter.items.map(itemText), filter.join, texts);
}

/** A condition with its column; one that is not there is called by its id, and read as text. */
export function combinedConditionText(
  condition: WjGridCombinedCondition,
  columns: readonly CombinedFilterColumn[],
  locale: string,
  texts: WjGridTexts,
): string {
  const { columnId } = condition;
  const column = columns.find(({ id }) => id === columnId);
  const words = filterText(columnFilterOf(condition), column?.type ?? 'text', locale, texts);
  return texts.filterSet(column?.header ?? columnId, words);
}
