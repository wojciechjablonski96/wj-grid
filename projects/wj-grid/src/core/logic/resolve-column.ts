import { ISO_DAY_LENGTH, toDate } from './to-date';
import type { WjGridAlign, WjGridColumnBase } from '../model/wj-grid-column-base';
import { WjGridTexts } from '../i18n/wj-grid-texts';

export const DEFAULT_MIN_WIDTH = 5;
/** The widest a resizable column gets without a `maxWidth`, in rem. */
export const MAX_RESIZE_WIDTH = 100;

/** The narrowest and widest a column can be resized to, in rem, on the 1/16 rem grid. */
export interface WjGridBounds {
  readonly min: number;
  readonly max: number;
}

/**
 * A column with its defaults applied and its formatter built once, ready for rendering. `Column` is
 * the column of the framework, which says what its templates are (#797).
 */
export interface ResolvedColumn<T, Column extends WjGridColumnBase<T> = WjGridColumnBase<T>> {
  readonly id: string;
  readonly header: string;
  readonly align: WjGridAlign;
  /** The CSS `flex` shorthand, used until the grid's width is measured. */
  readonly flex: string;
  /** Its share of the free space; 0 for a fixed `width`. */
  readonly grow: number;
  /** Its width before the free space is shared, in rem: its `width`, else 0. */
  readonly basis: number;
  /** In rem, or `null` for none. */
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
  /** The bounds of a resize, whether or not the column is resizable. */
  readonly bounds: WjGridBounds;
  readonly cell: Column['cell'];
  /** The column's cells are `rowheader`s instead of `gridcell`s. */
  readonly rowHeader: boolean;
  readonly source: Column;
  value(row: T): unknown;
  text(row: T): string;
  /** The text the row would have with this value. */
  textOf(value: unknown, row: T): string;
}

/**
 * Applies the defaults of a column; `locale` and `texts` give its default format. The parameter has
 * both types so that TypeScript finds `T` too, which it does not look for in a constraint.
 */
export function resolveColumn<T, Column extends WjGridColumnBase<T> = WjGridColumnBase<T>>(
  column: Column & WjGridColumnBase<T>,
  locale: string,
  texts: WjGridTexts,
): ResolvedColumn<T, Column> {
  const type = column.type ?? 'text';
  const value = (row: T): unknown => {
    if (column.value) {
      return column.value(row);
    }
    return column.field ? row[column.field] : undefined;
  };
  const defaultText = defaultFormat(type, locale, texts);
  const textOf = (cellValue: unknown, row: T): string =>
    column.format ? column.format(cellValue, row) : defaultText(cellValue);
  const fixed = column.width !== undefined;
  return {
    id: column.id,
    header: column.header,
    align: column.align ?? (type === 'number' || column.rowNumber ? 'end' : 'start'),
    flex: fixed ? `0 0 ${column.width}rem` : `${column.flex ?? 1} 1 0`,
    grow: fixed ? 0 : (column.flex ?? 1),
    basis: column.width ?? 0,
    minWidth: fixed ? null : (column.minWidth ?? DEFAULT_MIN_WIDTH),
    maxWidth: fixed ? null : (column.maxWidth ?? null),
    bounds: resizeBounds(column),
    cell: column.cell,
    rowHeader: column.rowHeader ?? false,
    source: column,
    value,
    text: (row) => textOf(value(row), row),
    textOf,
  };
}

/** The bounds of a resize: `min` rounded up and `max` down to 1/16 rem, `max` at least `min`. */
function resizeBounds<T>(column: WjGridColumnBase<T>): WjGridBounds {
  const min =
    Math.ceil(
      (column.minWidth ?? Math.min(DEFAULT_MIN_WIDTH, column.width ?? DEFAULT_MIN_WIDTH)) * 16,
    ) / 16;
  const max = Math.floor((column.maxWidth ?? MAX_RESIZE_WIDTH) * 16) / 16;
  return { min, max: Math.max(min, max) };
}

function defaultFormat(
  type: string,
  locale: string,
  texts: WjGridTexts,
): (value: unknown) => string {
  switch (type) {
    case 'number': {
      const numbers = new Intl.NumberFormat(locale);
      return (value) =>
        typeof value === 'number' || typeof value === 'bigint'
          ? numbers.format(value)
          : plain(value);
    }
    case 'date': {
      const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
      const dayText = (value: unknown): string => {
        const date = toDate(value);
        return date ? dates.format(date) : plain(value);
      };
      return rememberDays(dayText);
    }
    case 'boolean':
      return (value) => {
        if (value === true) {
          return texts.yes;
        }
        return value === false ? texts.no : plain(value);
      };
    default:
      return plain;
  }
}

/** The days a column remembers: more than 27 years of them. */
const MOST_DAYS = 10_000;

/**
 * Remembers the text of the values as long as a day, `yyyy-mm-dd`: rows share their days, and to
 * write one costs far more than to find it again (#294).
 */
function rememberDays(textOf: (value: unknown) => string): (value: unknown) => string {
  const days = new Map<string, string>();
  return (value) => {
    if (typeof value !== 'string' || value.length !== ISO_DAY_LENGTH) {
      return textOf(value);
    }
    const known = days.get(value);
    if (known !== undefined) {
      return known;
    }
    const text = textOf(value);
    if (days.size < MOST_DAYS) {
      days.set(value, text);
    }
    return text;
  };
}

function plain(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}
