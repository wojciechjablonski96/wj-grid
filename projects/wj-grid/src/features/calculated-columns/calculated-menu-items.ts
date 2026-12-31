import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridCalculatedTexts } from '../../core/i18n/calculated-texts';
import { storedTokens } from '../../core/logic/expression-notation';
import { MOST_EXPRESSIONS } from '../../core/logic/expression-set';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';

/** The ids of the items for calculated columns. */
export type CalculatedItemId = 'add-calculated' | 'edit-calculated' | 'remove-calculated';

/**
 * Add calculated column…, for each column, then Edit calculation… and Remove column for a
 * calculated one (#886, D11). `count` is all that the app has, also those whose id it has given to
 * a column of its own.
 */
export function calculatedMenuItems(
  columnId: string,
  list: readonly WjGridCalculatedColumn[],
  count: number,
  texts: WjGridCalculatedTexts,
): readonly MenuItem[] {
  const isFull = count >= MOST_EXPRESSIONS;
  const add = command('add-calculated', texts.menuAdd, 'calculate');
  const items = [isFull ? stopped(add, texts.tooMany(MOST_EXPRESSIONS)) : add];
  if (!list.some(({ id }) => id === columnId)) {
    return items;
  }
  const remove = command('remove-calculated', texts.menuRemove, 'close');
  const users = headersUsing(columnId, list);
  return [
    ...items,
    command('edit-calculated', texts.menuEdit, 'edit'),
    users.length > 0 ? stopped(remove, texts.usedBy(users)) : remove,
  ];
}

/** The headers of the other columns whose expression names a column, right or wrong. */
export function headersUsing(
  columnId: string,
  list: readonly WjGridCalculatedColumn[],
): readonly string[] {
  return list
    .filter(({ id, expression }) => id !== columnId && names(expression, columnId))
    .map(({ header }) => header);
}

function names(expression: string, columnId: string): boolean {
  return storedTokens(expression).some(
    ({ kind, value, problem }) => kind === 'column' && !problem && value === columnId,
  );
}

function command(id: CalculatedItemId, label: string, icon: MenuItem['icon']): MenuItem {
  return { id, label, kind: 'command', group: 'column', icon };
}

function stopped(item: MenuItem, hint: string): MenuItem {
  return { ...item, disabled: true, hint };
}
