import { RIGHT_TO_LEFT_RANGES } from './pdf-direction';
import type { PdfLine } from './pdf-lines';

/** How a line is drawn that Helvetica cannot write (#893, D5). */
export interface LineGlyphs {
  /** The text of each glyph, from left to right on the sheet. */
  readonly texts: readonly string[];
  /** The direction in which each is drawn. */
  readonly isRtl: boolean;
  /** Whether the line is one glyph, as only the browser knows its order. */
  readonly isWhole: boolean;
}

const LEFT_TO_RIGHT_MARK = '\u200e';

/** Their letters look the same whatever is beside them. */
const LETTERS_THAT_STAND_ALONE = [
  'Latin',
  'Greek',
  'Cyrillic',
  'Armenian',
  'Georgian',
  'Ethiopic',
  'Thai',
  'Lao',
  'Han',
  'Hiragana',
  'Katakana',
  'Hangul',
  // The marks and signs that more alphabets have.
  'Common',
  'Inherited',
].map((script) => String.raw`\p{Script=${script}}`);
/** Asked for this one, and not for all the others, as that takes for ever after many digits. */
const JOINS = new RegExp(String.raw`(?![${LETTERS_THAT_STAND_ALONE.join('')}])[\p{L}\p{M}]`, 'u');

/** Marks of a letter, also those that join or part two of them; and spaces. */
const MARKS_AND_SPACES = String.raw`\u200d\u200c\p{M} \u00a0\u202f\u2007`;
const ONLY_RIGHT_TO_LEFT = new RegExp(
  String.raw`^(?:(?=\p{L})[${RIGHT_TO_LEFT_RANGES}]|[${MARKS_AND_SPACES}])*$`,
  'u',
);
const ONLY_HEBREW = new RegExp(String.raw`^[\p{Script=Hebrew}${MARKS_AND_SPACES}]*$`, 'u');

/** What may turn a part of the line: all from right to left but digits and the signs in them. */
const TURNS = new RegExp(
  String.raw`(?![\u0660-\u066c\u06f0-\u06f9])[${RIGHT_TO_LEFT_RANGES}\u200f\u202a-\u202e\u2066-\u2069]`,
  'u',
);
const ARABIC_DIGIT = /[\u0660-\u0669]/;
/** With any other sign browsers may swap the numbers at its sides. */
const ONE_ARABIC_NUMBER = /^[\u0660-\u0669]+(?:[.,:/\u066b\u066c][\u0660-\u0669]+)*$/;

/** The most characters, in units of UTF-16, that a file may say a glyph stands for. */
export const MOST_UNITS = 256;

/** Cuts a line in glyphs that can be drawn one by one, so that many lines share them. */
export class LineCutter {
  private readonly graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

  glyphsOf(line: PdfLine): LineGlyphs {
    const glyphs = this.cut(line);
    // As in Khmer, which has no spaces. Only a glyph that is the line comes with its whole text.
    return glyphs.texts.some((text) => text.length > MOST_UNITS) ? wholeLine(line) : glyphs;
  }

  private cut(line: PdfLine): LineGlyphs {
    const { text, isRtl } = line;
    if (ONLY_RIGHT_TO_LEFT.test(text)) {
      const texts = ONLY_HEBREW.test(text) ? this.lettersOf(text) : wordsOf(text);
      return { texts: [...texts].reverse(), isRtl: true, isWhole: false };
    }
    if (isRtl || isOrderedByBrowser(text)) {
      return wholeLine(line);
    }
    const shown = withoutLeftToRightMarks(text);
    const texts = JOINS.test(shown) ? wordsOf(shown) : this.lettersOf(shown);
    return { texts, isRtl: false, isWhole: false };
  }

  private lettersOf(text: string): readonly string[] {
    return Array.from(this.graphemes.segment(text), ({ segment }) => segment);
  }
}

function wholeLine({ text, isRtl }: PdfLine): LineGlyphs {
  return { texts: [text], isRtl, isWhole: true };
}

/** Its spaces are glyphs too. */
function wordsOf(text: string): readonly string[] {
  return text.split(/( )/).filter((word) => word !== '');
}

function isOrderedByBrowser(text: string): boolean {
  return TURNS.test(text) || (ARABIC_DIGIT.test(text) && !ONE_ARABIC_NUMBER.test(text));
}

/**
 * The mark has done its work once the direction is known, and no font has a glyph for it. The
 * spaces that are too many once it is not between them go too.
 */
export function withoutLeftToRightMarks(text: string): string {
  if (!text.includes(LEFT_TO_RIGHT_MARK)) {
    return text;
  }
  return text.replaceAll(LEFT_TO_RIGHT_MARK, '').replace(/ {2,}/g, ' ').replace(/^ | $/g, '');
}
