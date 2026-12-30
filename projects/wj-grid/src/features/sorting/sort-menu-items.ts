import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridSortDirection } from '../../core/model/wj-grid-sort';

/** The ids of the sort items. */
export type SortItemId = 'sort-caption' | 'sort-asc' | 'sort-desc' | 'sort-add' | 'sort-remove';

/**
 * The sort items of a column's menu: the whole sort in words as a caption, the
 * two direction radios, then Remove from sort for a key, or Add to sort while another column is
 * one. None for a column that does not sort.
 *
 * @param sort the effective keys by column id, hidden columns included.
 * @param most how many keys a sort may have.
 * @param sentence the whole sort in words, as a sort from the header announces it.
 */
export function sortMenuItems<T>(
  column: WjGridColumn<T>,
  sort: ReadonlyMap<string, { direction: WjGridSortDirection }>,
  most: number,
  sentence: string,
  texts: WjGridTexts,
): MenuItem[] {
  if (!column.sortable) {
    return [];
  }
  const key = sort.get(column.id);
  const items: MenuItem[] = [
    { id: 'sort-caption', label: sentence, kind: 'caption', group: 'sort' },
    {
      id: 'sort-asc',
      label: texts.menuSortAscending,
      kind: 'radio',
      checked: key?.direction === 'asc',
      group: 'sort',
      icon: 'arrow-up',
    },
    {
      id: 'sort-desc',
      label: texts.menuSortDescending,
      kind: 'radio',
      checked: key?.direction === 'desc',
      group: 'sort',
      icon: 'arrow-down',
    },
  ];
  if (key) {
    items.push({
      id: 'sort-remove',
      label: texts.menuRemoveFromSort,
      kind: 'command',
      group: 'sort',
      icon: 'unsorted',
    });
  } else if (sort.size > 0 && sort.size < most) {
    items.push({
      id: 'sort-add',
      label: texts.menuAddToSort,
      kind: 'command',
      group: 'sort',
      icon: 'plus',
    });
  }
  return items;
}
