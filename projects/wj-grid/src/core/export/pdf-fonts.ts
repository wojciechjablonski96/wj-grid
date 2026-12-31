import type { PdfFile } from './pdf-file';
import { ref } from './pdf-file';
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

/** It has done its work once the direction is known; no font has a glyph for it. */
const LEFT_TO_RIGHT_MARK = '\u200e';

/** Which font a line gets, how wide it is there, and what shows it (#893, D5). */
export class PdfFonts {
  private readonly codes = codesOfHelvetica();

  /** In points, at the size of the table. */
  widthOf({ text, isRtl }: PdfLine, isBold: boolean): number {
    const widths = isBold ? BOLD : REGULAR;
    const total = this.codesOf(text, isRtl).reduce((sum, code) => sum + widths[code - FIRST], 0);
    return (total * TEXT_SIZE) / 1000;
  }

  /** The commands that show a line from a place on the sheet. */
  show({ text, isRtl }: PdfLine, isBold: boolean, size: number): string {
    const codes = this.codesOf(text, isRtl).map((code) => code.toString(16));
    return `/${isBold ? 'F1' : 'F0'} ${size} Tf <${codes.join('')}> Tj`;
  }

  /** The dictionary with which the sheets find the fonts. */
  write(file: PdfFile, resources: number): void {
    const fonts = ['Helvetica', 'Helvetica-Bold'].map((name, index) => {
      const encoding = `<</BaseEncoding/WinAnsiEncoding/Differences[${MINUS_CODE}/minus]>>`;
      const font = file.add(`<</Type/Font/Subtype/Type1/BaseFont/${name}/Encoding${encoding}>>`);
      return `/F${index} ${ref(font)}`;
    });
    file.set(resources, `<</Font<<${fonts.join('')}>>>>`);
  }

  private codesOf(text: string, isRtl: boolean): readonly number[] {
    const codes = Array.from(withoutMarks(text), (character) => this.codes.get(character) ?? 0);
    if (isRtl || codes.includes(0)) {
      throw new Error('wj-grid: a PDF cannot have this text yet.');
    }
    return codes;
  }
}

/** Also without the spaces that are too many once a mark is not between them. */
function withoutMarks(text: string): string {
  if (!text.includes(LEFT_TO_RIGHT_MARK)) {
    return text;
  }
  return text.replaceAll(LEFT_TO_RIGHT_MARK, '').replace(/ {2,}/g, ' ').replace(/^ | $/g, '');
}

/** The code of each character: WinAnsi is what the browser calls `windows-1252`. */
function codesOfHelvetica(): ReadonlyMap<string, number> {
  const bytes = Uint8Array.from({ length: 256 - FIRST }, (_, index) => index + FIRST);
  const characters = [...new TextDecoder('windows-1252').decode(bytes)];
  const codes = new Map(characters.map((character, index) => [character, index + FIRST]));
  // French numbers have a narrower no-break space, Swedish ones a real minus sign.
  return codes.set('\u202f', codes.get('\u00a0')!).set('\u2212', MINUS_CODE);
}
