import type { WjGridColumnType } from '../model/wj-grid-column-base';
import type { WjGridTableCell } from '../model/wj-grid-table';
import { toDate } from './to-date';

/** What is behind the text of a cell. */
export interface ShownValue {
  readonly value: unknown;
  readonly type: WjGridColumnType | undefined;
  /** The app wrote the text: a day may have its time in it. */
  readonly isFormatted: boolean;
}

/** A cell of a table, with the number or the day a spreadsheet gets in place of the text (#290, D5). */
export function tableCell(text: string, { value, type, isFormatted }: ShownValue): WjGridTableCell {
  if (type === 'number' && (typeof value === 'bigint' || Number.isFinite(value))) {
    return { text, value: value as number | bigint };
  }
  const day = type === 'date' && !isFormatted ? toDate(value) : undefined;
  return day ? { text, value: day } : { text };
}
