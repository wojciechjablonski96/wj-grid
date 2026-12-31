import { type LineWidth, paragraphsOf, TOLERANCE } from './pdf-lines';
import type { PdfRow } from './pdf-rows';

/** How the columns lie on the sheets. */
export interface PdfColumns {
  /** In points, before the scale. */
  readonly widths: readonly number[];
  /** How large the table is drawn: 1, or less so that all columns fit. */
  readonly scale: number;
  /** The columns that a sheet has, in order: when not all fit, more sheets have the same rows. */
  readonly bands: readonly (readonly number[])[];
}

/** The space at each side of a text. */
export const SIDE_SPACE = 4;

const POINTS_IN_REM = 10;
const LEVEL_SPACE = 8;
/** What the indent leaves for the text at least. */
const LEAST_TEXT = 22;
/** A text of 9 points becomes one of 6. */
const SMALLEST_SCALE = 2 / 3;

/** How wide the columns would like to be (#893, D3): it reads one row at a time. */
export class NaturalWidths {
  /** The longest number of each column, or the least text. */
  private readonly texts: number[];
  private deepest = 0;

  /** The widths of the columns are those of the grid, in rem. */
  constructor(
    private readonly columns: readonly number[],
    private readonly widthOf: LineWidth,
  ) {
    this.texts = columns.map(() => LEAST_TEXT);
  }

  add({ cells, level, isBold }: PdfRow): void {
    this.deepest = Math.max(this.deepest, level);
    cells.forEach(({ text, isNumber }, column) => {
      if (isNumber) {
        const lines = paragraphsOf(text).map((line) => this.widthOf(line, isBold));
        this.texts[column] = Math.max(this.texts[column], ...lines);
      }
    });
  }

  values(): readonly number[] {
    return this.columns.map((width, column) => {
      const indent = column === 0 ? this.deepest * LEVEL_SPACE : 0;
      const least = this.texts[column] + 2 * SIDE_SPACE + indent;
      return width > 0 ? Math.max(width * POINTS_IN_REM, least) : least;
    });
  }
}

/** The columns between the margins, `room` points wide (#893, D3). */
export function columnsIn(room: number, natural: readonly number[]): PdfColumns {
  const limited = limitedTo(room, natural);
  return (
    inOneBand(room, natural) ??
    inOneBand(room, limited) ?? { widths: limited, scale: 1, bands: bandsOf(room, limited) }
  );
}

/** How far in the first text of a row starts, in a first column of this width. */
export function indentOf(level: number, width: number): number {
  const most = Math.max(0, width - 2 * SIDE_SPACE - LEAST_TEXT);
  return Math.min(level * LEVEL_SPACE, most);
}

/** What a column leaves for the text of a row between its spaces. */
export function textWidthOf({ widths }: PdfColumns, column: number, level: number): number {
  const indent = column === 0 ? indentOf(level, widths[0]) : 0;
  return widths[column] - 2 * SIDE_SPACE - indent;
}

/** All of them side by side, larger or a little smaller; none if they are too wide. */
function inOneBand(room: number, widths: readonly number[]): PdfColumns | undefined {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const bands = [widths.map((_, column) => column)];
  if (total <= room + TOLERANCE) {
    return { widths: widths.map((width) => (width * room) / total), scale: 1, bands };
  }
  const isReadable = total * SMALLEST_SCALE <= room + TOLERANCE;
  return isReadable ? { widths, scale: room / total, bands } : undefined;
}

/** The first column is on every sheet, so it leaves half of it to the others. */
function limitedTo(room: number, [first, ...others]: readonly number[]): readonly number[] {
  const names = Math.min(first, others.length > 0 ? room / 2 : room);
  return [names, ...others.map((width) => Math.min(width, room - names))];
}

/** As many columns as fit after the first one, and one at least. */
function bandsOf(room: number, widths: readonly number[]): readonly (readonly number[])[] {
  const bands: number[][] = [];
  let left = 0;
  for (let column = 1; column < widths.length; column++) {
    if (bands.length === 0 || widths[column] > left + TOLERANCE) {
      bands.push([0]);
      left = room - widths[0];
    }
    bands.at(-1)!.push(column);
    left -= widths[column];
  }
  return bands;
}
