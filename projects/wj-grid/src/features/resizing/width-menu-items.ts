import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/model/wj-grid-column';

/** The ids of the width items. */
export type WidthItemId = 'resize' | 'fit' | 'reset-width' | 'reset-all-widths';

/**
 * The width items of a column's menu (#265, § 2, D7): Resize, Fit, Reset width (disabled
 * without the column's own entry) and Reset all widths (disabled without an entry of any
 * declared resizable column). None for a column that does not resize.
 *
 * @param columns every declared column, hidden ones included.
 */
export function widthMenuItems<T>(
  column: WjGridColumn<T>,
  columns: readonly WjGridColumn<T>[],
  widths: Readonly<Record<string, number>>,
  texts: WjGridTexts,
): MenuItem[] {
  if (!column.resizable) {
    return [];
  }
  const anySaved = columns.some((c) => c.resizable && Object.hasOwn(widths, c.id));
  return [
    { id: 'resize', label: texts.menuResize, kind: 'command', group: 'width' },
    { id: 'fit', label: texts.menuFit, kind: 'command', group: 'width' },
    {
      id: 'reset-width',
      label: texts.menuResetWidth,
      kind: 'command',
      group: 'width',
      disabled: !Object.hasOwn(widths, column.id),
    },
    {
      id: 'reset-all-widths',
      label: texts.menuResetAllWidths,
      kind: 'command',
      group: 'width',
      disabled: !anySaved,
    },
  ];
}
