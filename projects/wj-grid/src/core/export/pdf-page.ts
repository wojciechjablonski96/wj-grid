import { SIDE_SPACE } from './outline';
import { indentOf, type PdfColumns } from './pdf-columns';
import { type PdfFonts, TEXT_SIZE } from './pdf-fonts';
import type { PdfLine } from './pdf-lines';
import type { PdfPaper } from './pdf-paper';
import type { LaidRow } from './pdf-rows';
import {
  heightOf,
  LINE_HEIGHT,
  type PdfPart,
  type PdfSheet,
  type PdfSlice,
  ROW_SPACE,
  ruleOf,
  TITLE_LINE_HEIGHT,
  titleHeightOf,
} from './pdf-sheets';
import { ARTIFACT, END_OF_MARK, type PdfTags } from './pdf-tags';

export const TITLE_SIZE = 14;
/** What the number of the sheet takes at the end of it, inside the margin. */
export const FOOT_HEIGHT = 16;
/** Its text is a little over the margin, so that no line of it is in there. */
const FOOT_RISE = 2;
/** Where the letters stand in a line, from its top. */
const BASELINE = 0.77;

/** Red, green and blue: `#f0f2f5`, `#999` and `#d0d0d0`. */
const HEADER_COLOR = '.941 .949 .961';
const HEADER_RULE = '.6 .6 .6';
const ROW_RULE = '.816 .816 .816';

/** What is the same on all sheets. */
interface SheetLook {
  readonly paper: PdfPaper;
  readonly columns: PdfColumns;
  /** All lines of the title. */
  readonly title: readonly PdfLine[];
  /** Whether the first column is at the right (#893, D11). */
  readonly isRtl: boolean;
}

/** A place on the sheet, in the points of the table. */
interface Box {
  readonly x: number;
  readonly width: number;
  /** Down from the top of the table. */
  readonly top: number;
}

/** Draws the sheets: a PDF counts from the lower left corner (#893, D10). */
export class PdfPainter {
  constructor(
    private readonly look: SheetLook,
    private readonly fonts: PdfFonts,
    private readonly tags: PdfTags,
  ) {}

  /** The commands for the rows of a sheet in one band of columns, with the title and the foot. */
  draw({ title, parts }: PdfSheet<LaidRow>, band: readonly number[], foot: PdfLine): string {
    const { height, margin } = this.look.paper;
    const top = height - margin;
    return (
      this.titleOf(title, top) +
      this.tableOf(parts, band, top - titleHeightOf(title)) +
      this.footOf(foot)
    );
  }

  private titleOf({ from, to }: PdfSlice, top: number): string {
    if (from === to) {
      return '';
    }
    const { paper, title, isRtl } = this.look;
    const end = paper.width - paper.margin;
    const lines = title.slice(from, to).map((line, index) => {
      const x = isRtl ? end - this.widthOfTitle(line) : paper.margin;
      const y = top - (index + BASELINE) * TITLE_LINE_HEIGHT;
      return this.textAt(x, y, line, true, TITLE_SIZE);
    });
    return this.tags.startTitle() + lines.join('') + END_OF_MARK;
  }

  private widthOfTitle(line: PdfLine): number {
    return (this.fonts.widthOf(line, true) * TITLE_SIZE) / TEXT_SIZE;
  }

  /** Drawn from its own upper left corner, at its own scale. */
  private tableOf(parts: readonly PdfPart<LaidRow>[], band: readonly number[], y: number): string {
    if (parts.length === 0) {
      return '';
    }
    const { paper, columns, isRtl } = this.look;
    const x = isRtl
      ? paper.width - paper.margin - this.widthOfBand(band) * columns.scale
      : paper.margin;
    const scale = columns.scale.toFixed(5);
    const shapes: string[] = [];
    const texts: string[] = [];
    let top = 0;
    for (const part of parts) {
      const height = heightOf(part.row, part.to - part.from);
      shapes.push(this.shapesOf(part.row, band, top, height));
      texts.push(this.rowOf(part, band, top));
      top += height;
    }
    const start = `q ${scale} 0 0 ${scale} ${point(x)} ${point(y)} cm\n`;
    return `${start}${ARTIFACT}${shapes.join('')}0 g\n${END_OF_MARK}${texts.join('')}Q\n`;
  }

  private widthOfBand(band: readonly number[]): number {
    return band.reduce((sum, column) => sum + this.look.columns.widths[column], 0);
  }

  /** The grey under the header, and the line under each row. */
  private shapesOf(row: LaidRow, band: readonly number[], top: number, height: number): string {
    const width = this.widthOfBand(band);
    const rule = ruleOf(row);
    const isHeader = row.kind === 'header';
    const line = fill(isHeader ? HEADER_RULE : ROW_RULE, width, -top - height, rule);
    return isHeader ? fill(HEADER_COLOR, width, -top - height, height) + line : line;
  }

  private rowOf(part: PdfPart<LaidRow>, band: readonly number[], top: number): string {
    const startCell = this.tags.startRow(part.row.kind);
    const { columns, isRtl } = this.look;
    let x = isRtl ? this.widthOfBand(band) : 0;
    const cells = band.map((column) => {
      const width = columns.widths[column];
      x -= isRtl ? width : 0;
      const text = this.cellOf(part, column, { x, width, top: top + ROW_SPACE });
      x += isRtl ? 0 : width;
      const mark = startCell(text === '');
      return text && mark + text + END_OF_MARK;
    });
    return cells.join('');
  }

  private cellOf({ row, from, to }: PdfPart<LaidRow>, column: number, box: Box): string {
    const { isRtl } = this.look;
    const indent = column === 0 ? indentOf(row.level, box.width) : 0;
    const left = box.x + SIDE_SPACE + (isRtl ? 0 : indent);
    const right = box.x + box.width - SIDE_SPACE - (isRtl ? indent : 0);
    const isAtRight = row.cells[column].isNumber !== isRtl;
    const lines = row.lines[column].slice(from, to).map((line, index) => {
      if (line.text === '') {
        return '';
      }
      const x = isAtRight ? right - this.fonts.widthOf(line, row.isBold) : left;
      const y = -box.top - (index + BASELINE) * LINE_HEIGHT;
      return this.textAt(x, y, line, row.isBold, TEXT_SIZE);
    });
    return lines.join('');
  }

  private footOf(line: PdfLine): string {
    const { width, margin } = this.look.paper;
    const x = (width - this.fonts.widthOf(line, false)) / 2;
    const text = this.textAt(x, margin + FOOT_RISE, line, false, TEXT_SIZE);
    return ARTIFACT + text + END_OF_MARK;
  }

  private textAt(x: number, y: number, line: PdfLine, isBold: boolean, size: number): string {
    return `BT ${point(x)} ${point(y)} Td ${this.fonts.show(line, isBold, size)} ET\n`;
  }
}

/** A rectangle from the left of the table. */
function fill(color: string, width: number, y: number, height: number): string {
  return `${color} rg 0 ${point(y)} ${point(width)} ${point(height)} re f\n`;
}

/** A hundredth of a point is less than any printer shows. */
function point(length: number): string {
  return `${Math.round(length * 100) / 100}`;
}
