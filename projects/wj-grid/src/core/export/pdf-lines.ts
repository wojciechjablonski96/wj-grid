/** A line of a text, or all of it when it is only measured. */
export interface PdfLine {
  readonly text: string;
  /** Whether its paragraph reads from right to left. */
  readonly isRtl: boolean;
}

/** How wide a line is in points, at the size of the texts of the table. */
export type LineWidth = (line: PdfLine, isBold: boolean) => number;

/** In points: 75 pixels for 9 of them, on a canvas of 32 767 in Firefox (#893, D5). */
const WIDEST = 3800;
/** To fit within less than this is to fit: a rounding error must not break a number. */
export const TOLERANCE = 0.01;

const BREAKS = /\r\n|[\r\n\u2028\u2029]/;
/** Soft hyphens, spaces without a width, control characters but white space. */
const INVISIBLE = /[\u00ad\u200b\ufeff]|(?!\s)\p{Cc}/gu;
const HALF_CHARACTERS = /\p{Cs}/gu;
/** All but the no-break ones. */
const SPACES = /[^\S\u00a0\u202f\u2007]+/g;

/** A letter, or a mark of direction. */
const STRONG = /[\p{L}\u200e\u200f\u061c]/u;
/** For a class of a regular expression: the blocks whose letters go from right to left. */
export const RIGHT_TO_LEFT_RANGES = String.raw`\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe\u{10800}-\u{10fff}\u{1e800}-\u{1efff}`;
const RIGHT_TO_LEFT = new RegExp(String.raw`[${RIGHT_TO_LEFT_RANGES}\u200f]`, 'u');
const ISOLATE = /[\u2066-\u2068]/;
const END_OF_ISOLATE = '\u2069';

/** Signs after which a line may end though no space follows, as in Chinese. */
const CLOSING = /^[、。，．：；！？）］｝」』】〕〉》〗]/;
/** What closes a bracket or a quotation. */
const END_OF_QUOTATION = /^[\p{Pe}\p{Pf}]/u;
/** What a line cannot start with: a space, also one that does not break. */
const SPACE = /^[ \u00a0\u202f\u2007]/;

/** The paragraphs of a text, without what cannot be seen: one at least (#893, D5). */
export function paragraphsOf(text: string): readonly PdfLine[] {
  return text.split(BREAKS).map((paragraph) => {
    const clean = paragraph
      .replace(INVISIBLE, '')
      .replace(HALF_CHARACTERS, '\ufffd')
      .replace(SPACES, ' ')
      .replace(/^ | $/g, '');
    return { text: clean, isRtl: isRightToLeft(clean) };
  });
}

/** By the first letter or mark that is not in an isolate, as the browser does. */
function isRightToLeft(text: string): boolean {
  let depth = 0;
  for (const character of text) {
    if (ISOLATE.test(character)) {
      depth++;
    } else if (character === END_OF_ISOLATE) {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && STRONG.test(character)) {
      return RIGHT_TO_LEFT.test(character);
    }
  }
  return false;
}

/** Parts texts in lines that fit their column (#893, D5). */
export class LineBreaker {
  private readonly words: Intl.Segmenter;
  private readonly graphemes: Intl.Segmenter;

  constructor(
    locale: string,
    private readonly widthOf: LineWidth,
  ) {
    this.words = new Intl.Segmenter(locale, { granularity: 'word' });
    this.graphemes = new Intl.Segmenter(locale, { granularity: 'grapheme' });
  }

  /** One line at least, also of an empty text. */
  linesOf(text: string, width: number, isBold: boolean): readonly PdfLine[] {
    const most = Math.min(width, WIDEST) + TOLERANCE;
    return paragraphsOf(text).flatMap(({ text: paragraph, isRtl }) => {
      const fits = (part: string): boolean => this.widthOf({ text: part, isRtl }, isBold) <= most;
      return this.wrap(paragraph, fits).map((line) => ({ text: line, isRtl }));
    });
  }

  private wrap(text: string, fits: (part: string) => boolean): readonly string[] {
    if (fits(text)) {
      return [text];
    }
    const lines: string[] = [];
    let line = '';
    for (const piece of this.piecesOf(text)) {
      if (fits(withoutSpace(line + piece))) {
        line += piece;
        continue;
      }
      if (line !== '') {
        lines.push(line);
      }
      const parts = this.cut(piece, fits);
      // One by one: a call takes only so many arguments.
      parts.slice(0, -1).forEach((part) => lines.push(part));
      line = parts.at(-1)!;
    }
    return [...lines, line].map(withoutSpace);
  }

  /** What stays on one line if it can: words, with the signs and the space after them. */
  private *piecesOf(text: string): Generator<string> {
    let piece = '';
    let isAfterWord = false;
    let isAfterClosing = false;
    for (const { segment, isWordLike = false } of this.words.segment(text)) {
      const isClosing: boolean =
        CLOSING.test(segment) || (isAfterClosing && END_OF_QUOTATION.test(segment));
      const isNewWord = isWordLike && isAfterWord;
      const isNewPhrase = isAfterClosing && !isClosing && !SPACE.test(segment);
      if (piece.endsWith(' ') || isNewWord || isNewPhrase) {
        yield piece;
        piece = '';
      }
      piece += segment;
      isAfterWord = isWordLike;
      isAfterClosing = isClosing;
    }
    yield piece;
  }

  /** A word that is longer than a line, between its graphemes; any other stays whole. */
  private cut(piece: string, fits: (part: string) => boolean): readonly string[] {
    if (fits(withoutSpace(piece))) {
      return [piece];
    }
    const parts = [''];
    for (const { segment } of this.graphemes.segment(piece)) {
      const longer = parts.at(-1)! + segment;
      if (longer === segment || segment === ' ' || fits(longer)) {
        parts[parts.length - 1] = longer;
      } else {
        parts.push(segment);
      }
    }
    return parts;
  }
}

function withoutSpace(line: string): string {
  return line.endsWith(' ') ? line.slice(0, -1) : line;
}
