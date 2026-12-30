import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';

/** The ids of the width items. */
export type WidthItemId = 'resize' | 'fit' | 'reset-width' | 'reset-widths' | 'reset-all-widths';

/**
 * The width items of a column's menu: Resize, Fit, Reset width (disabled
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
  return widthItems(
    { id: 'reset-width', label: texts.menuResetWidth, saved: Object.hasOwn(widths, column.id) },
    columns,
    widths,
    texts,
  );
}

/**
 * The width items of a group cell's menu (#449, D3): Resize, Fit, Reset widths (disabled while
 * none of the fragment's resizable columns has an entry) and Reset all widths. None for a
 * fragment without a resizable column.
 *
 * @param spanned the shown columns the fragment spans.
 * @param columns every declared column, hidden ones included.
 */
export function groupWidthMenuItems<T>(
  spanned: readonly WjGridColumn<T>[],
  columns: readonly WjGridColumn<T>[],
  widths: Readonly<Record<string, number>>,
  texts: WjGridTexts,
): MenuItem[] {
  const resizable = spanned.filter((column) => column.resizable);
  if (resizable.length === 0) {
    return [];
  }
  const saved = resizable.some((column) => Object.hasOwn(widths, column.id));
  return widthItems(
    { id: 'reset-widths', label: texts.menuResetWidths, saved },
    columns,
    widths,
    texts,
  );
}

/** Resize, Fit, the reset of the column or the fragment, and Reset all widths. */
function widthItems<T>(
  reset: { readonly id: WidthItemId; readonly label: string; readonly saved: boolean },
  columns: readonly WjGridColumn<T>[],
  widths: Readonly<Record<string, number>>,
  texts: WjGridTexts,
): MenuItem[] {
  const anySaved = columns.some((column) => column.resizable && Object.hasOwn(widths, column.id));
  return [
    { id: 'resize', label: texts.menuResize, kind: 'command', group: 'width', icon: 'width' },
    { id: 'fit', label: texts.menuFit, kind: 'command', group: 'width', icon: 'fit' },
    {
      id: reset.id,
      label: reset.label,
      kind: 'command',
      group: 'width',
      icon: 'undo',
      disabled: !reset.saved,
    },
    {
      id: 'reset-all-widths',
      label: texts.menuResetAllWidths,
      kind: 'command',
      group: 'width',
      icon: 'undo',
      disabled: !anySaved,
    },
  ];
}
