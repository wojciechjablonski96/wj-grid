import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';

/** The ids of the grouping items. */
export type GroupItemId = 'group-by' | 'group-stop' | 'group-stop-all';

/**
 * The items of a column's menu that group the rows (#285, D8): by it or no longer by it, and no
 * longer at all when that is not the same.
 *
 * @param grouped the columns the rows are grouped by.
 */
export function groupMenuItems<T>(
  column: WjGridColumn<T>,
  grouped: readonly string[],
  texts: WjGridTexts,
): readonly MenuItem[] {
  const isGrouped = grouped.includes(column.id);
  const items: MenuItem[] = [];
  if (isGrouped) {
    const label = texts.menuStopGroupingBy(column.header);
    items.push({ id: 'group-stop', label, kind: 'command', group: 'rows', icon: 'group-off' });
  } else if (column.groupable) {
    const label = texts.menuGroupBy(column.header);
    items.push({ id: 'group-by', label, kind: 'command', group: 'rows', icon: 'group' });
  }
  if (grouped.some((id) => id !== column.id)) {
    const label = texts.menuStopGrouping;
    items.push({ id: 'group-stop-all', label, kind: 'command', group: 'rows', icon: 'group-off' });
  }
  return items;
}
