import type { WjGridTable, WjGridTableRow } from '../model/wj-grid-table';
import { DEEPEST_INDENT, holdsNext, isOutermostGroup, isSummary, Outline } from './outline';
import type { PdfLine } from './pdf-lines';
import { isNumber, numberColumns } from './usable-value';

/** A row of the table in a PDF, the header too (#893, D2). */
export interface PdfRow {
  /** `label`: that of an outermost group, a header of its row. */
  readonly kind: 'header' | 'label' | 'row';
  readonly isBold: boolean;
  /** How many steps its first cell is further in. */
  readonly level: number;
  /** The label of a group: it stays with the row after it. */
  readonly holdsNext: boolean;
  /** One for each column. */
  readonly cells: readonly PdfCell[];
}

export interface PdfCell {
  readonly text: string;
  /** In the header, whether its column is of numbers. */
  readonly isNumber: boolean;
}

/** A row whose texts are in lines, so that it has a height. */
export interface LaidRow extends PdfRow {
  /** Of each cell; at least one. */
  readonly lines: readonly (readonly PdfLine[])[];
  /** That of the cell with most. */
  readonly lineCount: number;
}

export function headerOf(table: WjGridTable): PdfRow {
  const isOfNumbers = numberColumns(table);
  const cells = table.columns.map(({ header }, column) => ({
    text: header,
    isNumber: isOfNumbers[column],
  }));
  return { kind: 'header', isBold: true, level: 0, holdsNext: false, cells };
}

/** Those that are not in a closed group. */
export function rowsOf({ columns, rows }: WjGridTable): readonly PdfRow[] {
  const outline = new Outline();
  const shown = rows.filter((row) => !outline.placeOf(row).isHidden);
  return shown.map((row, index) => pdfRowOf(row, shown[index + 1], columns.length));
}

function pdfRowOf(
  row: WjGridTableRow,
  next: WjGridTableRow | undefined,
  columnCount: number,
): PdfRow {
  return {
    kind: isOutermostGroup(row) ? 'label' : 'row',
    isBold: isSummary(row),
    level: Math.min(row.level, DEEPEST_INDENT),
    holdsNext: holdsNext(row, next),
    cells: Array.from({ length: columnCount }, (_, column) => ({
      text: row.cells[column]?.text ?? '',
      isNumber: isNumber(row.cells[column]),
    })),
  };
}
