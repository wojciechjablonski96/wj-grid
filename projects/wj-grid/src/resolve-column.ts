import { TemplateRef } from '@angular/core';

import { toDate } from './to-date';
import { WjGridAlign, WjGridCellContext, WjGridColumn } from './wj-grid-column';
import { WjGridTexts } from './wj-grid-texts';

export const DEFAULT_MIN_WIDTH = 5;

/** A column with its defaults applied and its formatter built once, ready for rendering. */
export interface WjGridResolvedColumn<T> {
  id: string;
  header: string;
  align: WjGridAlign;
  /** The CSS `flex` shorthand. */
  flex: string;
  /** In rem, or `null` for none. */
  minWidth: number | null;
  maxWidth: number | null;
  cell: TemplateRef<WjGridCellContext<T>> | undefined;
  /** The column's cells are `rowheader`s instead of `gridcell`s. */
  rowHeader: boolean;
  source: WjGridColumn<T>;
  value(row: T): unknown;
  text(row: T): string;
}

/** Applies the defaults of a column; `locale` and `texts` give its default format. */
export function resolveColumn<T>(
  column: WjGridColumn<T>,
  locale: string,
  texts: WjGridTexts,
): WjGridResolvedColumn<T> {
  const type = column.type ?? 'text';
  const value = (row: T): unknown => {
    if (column.value) {
      return column.value(row);
    }
    return column.field ? row[column.field] : undefined;
  };
  const defaultText = defaultFormat(type, locale, texts);
  const fixed = column.width !== undefined;
  return {
    id: column.id,
    header: column.header,
    align: column.align ?? (type === 'number' ? 'end' : 'start'),
    flex: fixed ? `0 0 ${column.width}rem` : `${column.flex ?? 1} 1 0`,
    minWidth: fixed ? null : (column.minWidth ?? DEFAULT_MIN_WIDTH),
    maxWidth: fixed ? null : (column.maxWidth ?? null),
    cell: column.cell,
    rowHeader: column.rowHeader ?? false,
    source: column,
    value,
    text: (row) => {
      const v = value(row);
      return column.format ? column.format(v, row) : defaultText(v);
    },
  };
}

function defaultFormat(
  type: string,
  locale: string,
  texts: WjGridTexts,
): (value: unknown) => string {
  switch (type) {
    case 'number': {
      const numbers = new Intl.NumberFormat(locale);
      return (v) => (typeof v === 'number' || typeof v === 'bigint' ? numbers.format(v) : plain(v));
    }
    case 'date': {
      const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
      return (v) => {
        const date = toDate(v);
        return date ? dates.format(date) : plain(v);
      };
    }
    case 'boolean':
      return (v) => {
        if (v === true) {
          return texts.yes;
        }
        return v === false ? texts.no : plain(v);
      };
    default:
      return plain;
  }
}

function plain(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}
