import { dayOf } from '../logic/value-key';
import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';
import { usableValue } from './usable-value';
import { cellText } from './xlsx-text';

/** What a sheet can hold. */
export const MAX_LINES = 1_048_576;
export const MAX_COLUMNS = 16_384;

/** The deepest an outline goes. */
const MAX_LEVEL = 7;
/** Excel keeps 15 digits of a number. */
const FIRST_ROUNDED = 1e15;
/** How many characters are as wide as a rem, and the most a column has. */
const CHARACTERS_IN_REM = 2;
const WIDEST = 255;

const DAY_IN_MS = 86_400_000;
/** The number of 1 January 1970, and of 1 March 1900: Excel has a 29 February before it. */
const FIRST_OF_1970 = 25_569;
const FIRST_COUNTED_WELL = 61;
const LAST_YEAR = 9999;

/** One string for a large sheet could pass the longest there is. */
const LONG_TEXT = 1_000_000;

/** Where an app took a cell away. */
const NO_CELL: WjGridTableCell = { text: '' };

/** The places of the styles in `STYLES`. */
type CellStyle = 'plain' | 'bold';
const TEXT_STYLES: Readonly<Record<CellStyle, number>> = { plain: 0, bold: 1 };
const DAY_STYLES: Readonly<Record<CellStyle, number>> = { plain: 2, bold: 3 };

/** The XML of the sheet, about a million characters at a time (#290, D9 and D10). */
export function* sheetTexts(table: WjGridTable, namespace: string): Iterable<string> {
  const names = table.columns.map((_, index) => columnName(index));
  yield `<worksheet xmlns="${namespace}">` +
    '<sheetPr><outlinePr summaryBelow="0"/></sheetPr>' +
    `<sheetViews><sheetView workbookViewId="0"${table.isRtl ? ' rightToLeft="1"' : ''}>` +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    `</sheetView></sheetViews>${rowFormat(table)}${columnWidths(table)}<sheetData>`;
  yield rowXml(
    1,
    '',
    table.columns.map(({ header }, column) =>
      cellXml(`${names[column]}1`, { text: header }, 'bold'),
    ),
  );
  const outline = new Outline();
  let text = '';
  for (const [index, row] of table.rows.entries()) {
    const line = index + 2;
    const style = isSummary(row) ? 'bold' : 'plain';
    const cells = names.map((name, column) =>
      cellXml(`${name}${line}`, row.cells[column] ?? NO_CELL, style),
    );
    text += rowXml(line, outline.attributesOf(row), cells);
    if (text.length > LONG_TEXT) {
      yield text;
      text = '';
    }
  }
  yield text;
  yield '</sheetData></worksheet>';
}

function isSummary({ kind }: WjGridTableRow): boolean {
  return kind === 'group' || kind === 'footer' || kind === 'pinned';
}

/** Which rows are in others, and hidden as one around them is closed. */
class Outline {
  /** The level of the outermost closed row around the next ones. */
  private closed = Infinity;

  attributesOf(row: WjGridTableRow): string {
    const { isOpen } = row;
    // The totals of a closed group are in its footer alone: it is beside the group, not in it.
    const level = row.kind === 'footer' ? row.level - 1 : row.level;
    if (level <= this.closed) {
      this.closed = Infinity;
    }
    const isHidden = this.closed !== Infinity;
    // Deeper rows are on the last level too: nothing there could open them.
    const isClosed = !isOpen && level < MAX_LEVEL;
    if (isClosed && !isHidden) {
      this.closed = level;
    }
    return [
      level > 0 ? ` outlineLevel="${levelInSheet(level)}"` : '',
      isHidden ? ' hidden="1"' : '',
      isClosed ? ' collapsed="1"' : '',
    ].join('');
  }
}

function levelInSheet(level: number): number {
  return Math.min(level, MAX_LEVEL);
}

function rowFormat({ rows }: WjGridTable): string {
  const deepest = rows.reduce((most, { level }) => Math.max(most, level), 0);
  const levels = deepest > 0 ? ` outlineLevelRow="${levelInSheet(deepest)}"` : '';
  return `<sheetFormatPr defaultRowHeight="15"${levels}/>`;
}

function columnWidths({ columns, rows }: WjGridTable): string {
  if (columns.length === 0) {
    return '';
  }
  const widths = columns.map(({ width }) => width * CHARACTERS_IN_REM);
  for (const { cells } of rows) {
    widths.forEach((width, column) => {
      widths[column] = Math.max(width, lengthOfValue(cells[column] ?? NO_CELL));
    });
  }
  const cols = widths.map(
    (width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${Math.min(width, WIDEST)}" customWidth="1"/>`,
  );
  return `<cols>${cols.join('')}</cols>`;
}

/** A number or a day that does not fit is shown as "####"; a text runs on. */
function lengthOfValue(cell: WjGridTableCell): number {
  const value = usableValue(cell);
  if (value === undefined) {
    return 0;
  }
  // One more for the space at the sides.
  return (value instanceof Date ? dayOf(value) : String(value)).length + 1;
}

function rowXml(line: number, attributes: string, cells: readonly string[]): string {
  return `<row r="${line}"${attributes}>${cells.join('')}</row>`;
}

function cellXml(place: string, cell: WjGridTableCell, style: CellStyle): string {
  const value = usableValue(cell);
  if (value instanceof Date) {
    const day = dayNumber(value);
    return day === null
      ? textXml(place, dayOf(value), style)
      : `<c r="${place}" s="${DAY_STYLES[style]}"><v>${day}</v></c>`;
  }
  if (value === undefined) {
    return textXml(place, cell.text, style);
  }
  return isRounded(value)
    ? textXml(place, BigInt(value).toString(), style)
    : `<c r="${place}" s="${TEXT_STYLES[style]}"><v>${value}</v></c>`;
}

function textXml(place: string, text: string, style: CellStyle): string {
  const kept = cellText(text);
  return kept === ''
    ? ''
    : `<c r="${place}" s="${TEXT_STYLES[style]}" t="inlineStr">` +
        `<is><t xml:space="preserve">${kept}</t></is></c>`;
}

/** Whether Excel would change the last digits. */
function isRounded(value: number | bigint): boolean {
  const isWhole = typeof value === 'bigint' || Number.isInteger(value);
  return isWhole && (value >= FIRST_ROUNDED || value <= -FIRST_ROUNDED);
}

/** The day as Excel counts it; `null` for one it has not, or counts wrong. */
function dayNumber(date: Date): number | null {
  const year = date.getFullYear();
  if (year < 1900 || year > LAST_YEAR) {
    return null;
  }
  // The day here: in UTC it may be the one before.
  const day = Date.UTC(year, date.getMonth(), date.getDate()) / DAY_IN_MS + FIRST_OF_1970;
  return day < FIRST_COUNTED_WELL ? null : day;
}

/** A, B, … Z, AA, AB, … */
function columnName(index: number): string {
  let name = '';
  for (let left = index + 1; left > 0; left = Math.floor((left - 1) / 26)) {
    name = String.fromCharCode(65 + ((left - 1) % 26)) + name;
  }
  return name;
}
