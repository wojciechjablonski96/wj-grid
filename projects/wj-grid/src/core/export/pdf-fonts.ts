import type { Pause } from './pause';
import { DrawnFont } from './pdf-drawn-font';
import { hexText, type PdfFile, ref } from './pdf-file';
import { LineCutter, withoutLeftToRightMarks } from './pdf-line-kinds';
import type { PdfLine } from './pdf-lines';

/** The size of the texts of the table, in points; the title is larger. */
export const TEXT_SIZE = 9;

/** The first character whose width is below: the space. */
const FIRST = 32;
/** A code that WinAnsi has free, for a character that it has not and that all readers draw. */
const MINUS_CODE = 129;

/** How wide the characters of Helvetica are, in thousandths of the size, by their codes. */
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 0,
  556, 584, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333,
  333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260,
  556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333,
  365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278,
  278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 0,
  556, 584, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500,
  500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280,
  556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333,
  365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278,
  278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611,
  611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];

/** Which font a line gets, how wide it is there, and what shows it (#893, D5). */
export class PdfFonts {
  private readonly codes = codesOfHelvetica();
  private readonly cutter = new LineCutter();
  private readonly drawnRegular = new DrawnFont('R', false);
  private readonly drawnBold = new DrawnFont('B', true);

  /** In points, at the size of the table. */
  widthOf(line: PdfLine, isBold: boolean): number {
    const codes = this.codesOf(line);
    if (!codes) {
      const { texts, isRtl } = this.cutter.glyphsOf(line);
      return this.drawn(isBold).widthOf(texts, isRtl) * TEXT_SIZE;
    }
    const widths = isBold ? BOLD : REGULAR;
    const total = codes.reduce((sum, code) => sum + widths[code - FIRST], 0);
    return (total * TEXT_SIZE) / 1000;
  }

  /** The commands that show a line from a place on the sheet. */
  show(line: PdfLine, isBold: boolean, size: number): string {
    const codes = this.codesOf(line)?.map((code) => code.toString(16));
    return codes
      ? `/${isBold ? 'F1' : 'F0'} ${size} Tf <${codes.join('')}> Tj`
      : this.showDrawn(line, isBold, size);
  }

  /** The dictionary with which the sheets find the fonts. */
  async write(file: PdfFile, resources: number, pause: Pause): Promise<void> {
    const fonts = ['Helvetica', 'Helvetica-Bold'].map((name, index) => {
      const encoding = `<</BaseEncoding/WinAnsiEncoding/Differences[${MINUS_CODE}/minus]>>`;
      const font = file.add(`<</Type/Font/Subtype/Type1/BaseFont/${name}/Encoding${encoding}>>`);
      return `/F${index} ${ref(font)}`;
    });
    const drawnFonts =
      (await this.drawnRegular.write(file, pause)) + (await this.drawnBold.write(file, pause));
    file.set(resources, `<</Font<<${fonts.join('')}${drawnFonts}>>>>`);
  }

  private drawn(isBold: boolean): DrawnFont {
    return isBold ? this.drawnBold : this.drawnRegular;
  }

  private showDrawn(line: PdfLine, isBold: boolean, size: number): string {
    const { texts, isRtl, isWhole } = this.cutter.glyphsOf(line);
    const commands = this.drawn(isBold).show(texts, isRtl, size);
    // Its glyph says its characters in the order of the screen, and not all of a long line.
    return isWhole ? `/Span<</ActualText${hexText(line.text)}>>BDC ${commands} EMC` : commands;
  }

  /** None if Helvetica cannot write the line, or not in its order. */
  private codesOf({ text, isRtl }: PdfLine): readonly number[] | undefined {
    if (isRtl) {
      return undefined;
    }
    const codes: number[] = [];
    for (const character of withoutLeftToRightMarks(text)) {
      const code = this.codes.get(character);
      if (code === undefined) {
        return undefined;
      }
      codes.push(code);
    }
    return codes;
  }
}

/** The code of each character: WinAnsi is what the browser calls `windows-1252`. */
function codesOfHelvetica(): ReadonlyMap<string, number> {
  const bytes = Uint8Array.from({ length: 256 - FIRST }, (_, index) => index + FIRST);
  const characters = [...new TextDecoder('windows-1252').decode(bytes)];
  const codes = new Map(characters.map((character, index) => [character, index + FIRST]));
  // French numbers have a narrower no-break space, Swedish ones a real minus sign.
  return codes.set('\u202f', codes.get('\u00a0')!).set('\u2212', MINUS_CODE);
}
