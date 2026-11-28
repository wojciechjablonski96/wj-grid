import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';

/** The ids of the chooser's items. */
export type ColumnItemId = 'hide' | 'columns';

/**
 * Hide column, when the user can hide the column, and Columns…, when the chooser is available
 * (#262 D10). Columns… is the last item of the menu.
 *
 * @param hideable the column is `hideable` and not the always-shown column.
 * @param chooser the chooser is available.
 */
export function columnMenuItems(
  hideable: boolean,
  chooser: boolean,
  texts: WjGridTexts,
): MenuItem[] {
  const items: MenuItem[] = [];
  if (hideable) {
    items.push({ id: 'hide', label: texts.menuHide, kind: 'command', group: 'column' });
  }
  if (chooser) {
    items.push({ id: 'columns', label: texts.menuColumns, kind: 'command', group: 'column' });
  }
  return items;
}
