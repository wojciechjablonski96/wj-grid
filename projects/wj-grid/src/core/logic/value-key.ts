import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { isBlank } from './blank';
import { toDate } from './to-date';

/**
 * The text that stands for a row's value in a set of values, `null` for a blank one (#272, D6).
 * It must not depend on the language, as sets are saved: the column's `valueKey`, else the day of
 * a date, else a plain value as a string. Only an object without a `valueKey` gives its text.
 */
export function valueKeyOf<T>(
  column: WjGridColumnBase<T>,
  value: (row: T) => unknown,
  text: (row: T) => string,
): (row: T) => string | null {
  return (row) => {
    const rowValue = value(row);
    if (isBlank(rowValue)) {
      return null;
    }
    if (column.valueKey) {
      return column.valueKey(rowValue, row);
    }
    const day = column.type === 'date' ? toDate(rowValue) : undefined;
    if (day) {
      return dayOf(day);
    }
    return typeof rowValue === 'object' ? text(row) : String(rowValue);
  };
}

/** The local day of a date, as `YYYY-MM-DD`; such texts order as their days do. */
export function dayOf(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
