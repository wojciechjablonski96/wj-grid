import { TOLERANCE } from './pdf-lines';
import type { LaidRow } from './pdf-rows';

/** Sizes in points; those of the table are before its scale (#893, D10). */
export const LINE_HEIGHT = 11.7;
/** The space above the texts of a row, and below them. */
export const ROW_SPACE = 2;
export const TITLE_LINE_HEIGHT = 18.2;
const TITLE_SPACE = 8;

/** What the sheets have to know of a row. */
type SheetRow = Pick<LaidRow, 'kind' | 'holdsNext' | 'lineCount'>;

/** Some lines of something: from the first one to that before the last one. */
export interface PdfSlice {
  readonly from: number;
  readonly to: number;
}

/** What a sheet after the title has of it. */
export const NO_TITLE: PdfSlice = { from: 0, to: 0 };

/** A row on a sheet, or the lines of it that are there. */
export interface PdfPart<R> extends PdfSlice {
  readonly row: R;
}

/** What a sheet has, in each band of columns. */
export interface PdfSheet<R> {
  /** The lines of the title; none after the first sheets. */
  readonly title: PdfSlice;
  /** From top to bottom, the header too; none where the title is alone. */
  readonly parts: readonly PdfPart<R>[];
}

/** What goes on the sheets, and the space there is. */
export interface PdfContent<R> {
  readonly titleLines: number;
  readonly header: R;
  readonly rows: readonly R[];
  /** What a sheet has between the margins and above the foot. */
  readonly room: number;
  /** That of the table; the title is never smaller. */
  readonly scale: number;
}

/** The line under a row. */
export function ruleOf({ kind }: Pick<LaidRow, 'kind'>): number {
  return kind === 'header' ? 0.8 : 0.5;
}

export function heightOf(row: Pick<LaidRow, 'kind'>, lineCount: number): number {
  return 2 * ROW_SPACE + lineCount * LINE_HEIGHT + ruleOf(row);
}

export function titleHeightOf({ from, to }: PdfSlice): number {
  return to > from ? (to - from) * TITLE_LINE_HEIGHT + TITLE_SPACE : 0;
}

/** Which rows are on which sheet (#893, D4). */
export function sheetsOf<R extends SheetRow>(content: PdfContent<R>): readonly PdfSheet<R>[] {
  const { titleLines, header, rows, room, scale } = content;
  // A high header on every sheet would leave no space for the rows.
  const isRepeated = heightOf(header, header.lineCount) * scale <= room / 2 + TOLERANCE;
  const sheets = new SheetFiller(room, scale, isRepeated ? header : undefined);
  sheets.startWithTitle(titleLines);
  for (const block of blocksOf(isRepeated ? rows : [header, ...rows])) {
    sheets.addBlock(block);
  }
  return sheets.end();
}

/** The labels of groups with the first row after them; any other row alone. */
function* blocksOf<R extends SheetRow>(rows: readonly R[]): Generator<readonly R[]> {
  let block: R[] = [];
  for (const row of rows) {
    block.push(row);
    if (!row.holdsNext) {
      yield block;
      block = [];
    }
  }
}

/** Puts rows on a sheet as long as there is space, and then on the next one. */
class SheetFiller<R extends SheetRow> {
  private readonly sheets: { readonly title: PdfSlice; readonly parts: PdfPart<R>[] }[] = [];
  /** The room and the space left are in the points of the table. */
  private readonly room: number;
  private readonly empty: number;
  private left = 0;

  constructor(
    private readonly height: number,
    private readonly scale: number,
    /** That of every sheet, if it is on all of them. */
    private readonly header: R | undefined,
  ) {
    this.room = height / scale;
    this.empty = this.room - (header ? heightOf(header, header.lineCount) : 0);
  }

  /** Opens the first sheet, also without a title. */
  startWithTitle(lineCount: number): void {
    const most = Math.max(1, Math.floor((this.height + TOLERANCE) / TITLE_LINE_HEIGHT));
    let from = 0;
    do {
      const to = Math.min(lineCount, from + most);
      this.open({ from, to });
      from = to;
    } while (from < lineCount);
  }

  addBlock(rows: readonly R[]): void {
    const height = rows.reduce((sum, row) => sum + heightOf(row, row.lineCount), 0);
    if (this.isEnough(this.empty, height) && !this.isEnough(this.left, height)) {
      this.open();
    }
    rows.forEach((row) => this.addRow(row));
  }

  /** A table without rows still has its header. */
  end(): readonly PdfSheet<R>[] {
    if (this.header && this.sheets.every(({ parts }) => parts.length === 0)) {
      if (!this.isEnough(this.left, 0)) {
        this.open();
      }
      this.sheets.at(-1)!.parts.push(this.wholeOf(this.header));
    }
    return this.sheets;
  }

  private addRow(row: R): void {
    const height = heightOf(row, row.lineCount);
    if (!this.isEnough(this.empty, height)) {
      this.cut(row);
      return;
    }
    if (!this.isEnough(this.left, height)) {
      this.open();
    }
    this.add(this.wholeOf(row));
  }

  /** Between two lines, the same in all cells: the row is higher than a sheet. */
  private cut(row: R): void {
    const { title, parts } = this.sheets.at(-1)!;
    const isEmpty = parts.length === 0 && title.to === title.from;
    const hasRows = parts.some((part) => part.row.kind !== 'header');
    if (hasRows || (!isEmpty && this.linesLeftFor(row) < 1)) {
      this.open();
    }
    for (let from = 0; from < row.lineCount;) {
      if (from > 0) {
        this.open();
      }
      // One at least, so that the end comes on any paper.
      const to = Math.min(row.lineCount, from + Math.max(1, this.linesLeftFor(row)));
      this.add({ row, from, to });
      from = to;
    }
  }

  private linesLeftFor(row: R): number {
    return Math.floor((this.left + TOLERANCE - heightOf(row, 0)) / LINE_HEIGHT);
  }

  private open(title = NO_TITLE): void {
    this.sheets.push({ title, parts: [] });
    this.left = this.empty - titleHeightOf(title) / this.scale;
  }

  private add(part: PdfPart<R>): void {
    const { parts } = this.sheets.at(-1)!;
    if (parts.length === 0 && this.header) {
      parts.push(this.wholeOf(this.header));
    }
    parts.push(part);
    this.left -= heightOf(part.row, part.to - part.from);
  }

  private wholeOf(row: R): PdfPart<R> {
    return { row, from: 0, to: row.lineCount };
  }

  private isEnough(space: number, height: number): boolean {
    return height <= space + TOLERANCE;
  }
}
