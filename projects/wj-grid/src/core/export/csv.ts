import { dayOf } from '../logic/value-key';
import type { WjGridTable, WjGridTableCell } from '../model/wj-grid-table';
import { usableValue } from './usable-value';

/** How {@link wjGridCsv} writes. */
export interface WjGridCsvOptions {
  /** By default `;` where the locale writes decimals with a comma, else `,`. */
  readonly separator?: string;
}

/** Excel reads UTF-8 only after it. */
const BYTE_ORDER_MARK = '\uFEFF';
const LINE_END = '\r\n';

/** Where a text can start a cell in a program that splits at another separator than ours. */
const PIECE_END = /([,;\t\r\n])/;
/** What a spreadsheet may skip, then a sign that starts a formula, also as a full-width one. */
const FORMULA = /^([\s\p{Cc}\p{Cf}"]*)([=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/u;
/** One number, or a phone number: nothing to run. */
const HARMLESS = /^\s*(?:[+-]\d+(?:\.\d+)?|\+[\d ]+)$/;

/**
 * The rows of a table as a CSV file for a spreadsheet in the grid's locale (#290):
 *
 * ```ts
 * wjGridDownload(wjGridCsv(gridApi.getTable()), 'visits.csv');
 * ```
 *
 * It has a line of headers and one for each row of kind `row`: to write totals too, give them that
 * kind. Numbers have all their digits, days are as `2026-12-26`. Where a spreadsheet could run a text
 * as a formula it gets an apostrophe: at its start, and after a `,`, a `;`, a tab or a line break.
 */
export function wjGridCsv(table: WjGridTable, options: WjGridCsvOptions = {}): Blob {
  const hasDecimalComma = decimalSignOf(table.locale) === ',';
  const separator = options.separator ?? (hasDecimalComma ? ';' : ',');
  const lineOf = (texts: readonly string[]): string =>
    texts.map((text) => quoted(text, separator)).join(separator) + LINE_END;

  const headers = lineOf(table.columns.map(({ header }) => escaped(header)));
  const lines = table.rows
    .filter(({ kind }) => kind === 'row')
    .map(({ cells }) => lineOf(cells.map((cell) => textOf(cell, hasDecimalComma))));
  return new Blob([BYTE_ORDER_MARK, headers, ...lines], { type: 'text/csv;charset=utf-8' });
}

function decimalSignOf(locale: string): string | undefined {
  const parts = new Intl.NumberFormat(locale).formatToParts(1.5);
  return parts.find(({ type }) => type === 'decimal')?.value;
}

function textOf(cell: WjGridTableCell, hasDecimalComma: boolean): string {
  const { text } = cell;
  const value = usableValue(cell);
  if (value === undefined) {
    return escaped(text);
  }
  if (value instanceof Date) {
    return dayOf(value);
  }
  return hasDecimalComma ? String(value).replace('.', ',') : String(value);
}

function escaped(text: string): string {
  return text.split(PIECE_END).map(escapedPiece).join('');
}

function escapedPiece(piece: string): string {
  return HARMLESS.test(piece) ? piece : piece.replace(FORMULA, "$1'$2");
}

function quoted(text: string, separator: string): string {
  const needsQuotes = text.includes(separator) || /["\r\n]|^\s|\s$/.test(text);
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}
