import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { IconName } from '../../core/logic/icon-paths';

/** The ids of the filter items. */
export type FilterItemId = 'filter-open' | 'filter-remove' | 'filter-clear';

/**
 * The filter items of a column's menu (#273, D5): Filter… with the filter in words, and Remove
 * filter, on a `filterable` column; Clear all filters while another column is filtered, hidden or
 * not, so rows never go missing with no way back.
 *
 * @param filterWords the filters that take effect, in words, by column id.
 */
export function filterMenuItems<T>(
  column: WjGridColumn<T>,
  filterWords: ReadonlyMap<string, string>,
  texts: WjGridTexts,
): MenuItem[] {
  const items: MenuItem[] = [];
  const words = filterWords.get(column.id);
  if (column.filterable) {
    const hint = words === undefined ? undefined : texts.filtered(words);
    items.push(command('filter-open', texts.menuFilter, 'filter', hint));
  }
  if (words !== undefined) {
    items.push(command('filter-remove', texts.menuRemoveFilter, 'filter-off'));
  }
  if ([...filterWords.keys()].some((id) => id !== column.id)) {
    items.push(command('filter-clear', texts.menuClearFilters, 'filter-off'));
  }
  return items;
}

function command(id: FilterItemId, label: string, icon: IconName, hint?: string): MenuItem {
  return { id, label, kind: 'command', group: 'filter', icon, hint };
}
