import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';

/** The ids of the chooser's items. */
export type ColumnItemId = 'hide' | 'hide-group' | 'columns';

/**
 * Hide column, when the user can hide the column, and Columns…, when the chooser is available.
 * Columns… is the last item of the menu.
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
    items.push({
      id: 'hide',
      label: texts.menuHide,
      kind: 'command',
      group: 'column',
      icon: 'hide',
    });
  }
  if (chooser) {
    items.push({
      id: 'columns',
      label: texts.menuColumns,
      kind: 'command',
      group: 'column',
      icon: 'columns',
    });
  }
  return items;
}

/**
 * A group cell's items (#450, D7): Hide group, when the group has a shown column the user can
 * hide, then Columns…, when the chooser is available.
 *
 * @param hideGroup the group's header when Hide group is offered, else null.
 */
export function groupColumnMenuItems(
  hideGroup: string | null,
  chooser: boolean,
  texts: WjGridTexts,
): MenuItem[] {
  const items: MenuItem[] = [];
  if (hideGroup !== null) {
    items.push({
      id: 'hide-group',
      label: texts.menuHideGroup(hideGroup),
      kind: 'command',
      group: 'column',
      icon: 'hide',
    });
  }
  return [...items, ...columnMenuItems(false, chooser, texts)];
}
