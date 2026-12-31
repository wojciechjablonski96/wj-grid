import { hasRightToLeft, STRONG } from './pdf-direction';

const LEFT_TO_RIGHT_MARK = '\u200e';
const RIGHT_TO_LEFT_MARK = '\u200f';
const ARABIC_LETTER_MARK = '\u061c';

/** What is inside one of these does not count for what follows. */
const EMBEDDING_OR_ISOLATE = /[\u202a-\u202e\u2066-\u2069]/;
const EVERY_LETTER = new RegExp(`[${STRONG}]`, 'gu');
const EVERY_LETTER_OR_DIGIT = new RegExp(String.raw`[${STRONG}\p{Nd}]`, 'gu');
const LETTER_OR_DIGIT = new RegExp(String.raw`[${STRONG}\p{Nd}]`, 'u');
/** A digit or a sign before the first letter. */
const STARTS_WITHOUT_LETTER = new RegExp(String.raw`^\s*[^\s${STRONG}]`, 'u');
/** Digits with the direction of the letter before them: all but the Arabic ones. */
const GOES_ON = /(?![\u0660-\u0669])\p{Nd}/u;
const ENDS_WITH_SIGN = new RegExp(String.raw`[^\s\p{M}\p{Nd}${STRONG}]\p{M}*\s*$`, 'u');
/** After these letters digits have an order of their own. */
const ARABIC = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\u061c]/u;

/**
 * The lines of a paragraph, each to be drawn alone. A browser orders digits and signs also by the
 * letters of the lines around them: where these count, a mark says which they are (#893, D5).
 */
export function inTheirParagraph(lines: readonly string[], isRtl: boolean): readonly string[] {
  const own = isRtl ? RIGHT_TO_LEFT_MARK : LEFT_TO_RIGHT_MARK;
  if (!hasTwoDirections(lines, isRtl)) {
    return lines;
  }
  const last = lastLetters(lines, own);
  const sides = sidesBefore(lines, last);
  const next = nextLetters(lines, last);
  return lines.map((line, index) => {
    const before = STARTS_WITHOUT_LETTER.test(line) && last[index] !== own ? last[index] : '';
    // A sign has the direction of the letters at its sides only if it is the same for both.
    const side = sides[index + 1];
    const isBetween = side !== own && next[index] === side;
    const after = isBetween && ENDS_WITH_SIGN.test(line) ? side : '';
    return before + line + after;
  });
}

/** Whether some of its lines may need a mark. */
function hasTwoDirections(lines: readonly string[], isRtl: boolean): boolean {
  return (
    lines.length > 1 &&
    (isRtl || lines.some(hasRightToLeft)) &&
    !lines.some((line) => EMBEDDING_OR_ISOLATE.test(line))
  );
}

/** The mark of the last letter before each line, and before the end. */
function lastLetters(lines: readonly string[], own: string): readonly string[] {
  const marks = [own];
  for (const line of lines) {
    const letter = line.match(EVERY_LETTER)?.at(-1);
    marks.push(letter ? markOf(letter) : marks.at(-1)!);
  }
  return marks;
}

/** The direction of the last letter or digit before each line, and before the end. */
function sidesBefore(lines: readonly string[], last: readonly string[]): readonly string[] {
  const directions = [last[0]];
  lines.forEach((line, index) => {
    const character = line.match(EVERY_LETTER_OR_DIGIT)?.at(-1);
    directions.push(character ? directionAfter(character, last[index + 1]) : directions[index]);
  });
  return directions;
}

/** The direction of the first letter or digit after each line; none after the last ones. */
function nextLetters(lines: readonly string[], last: readonly string[]): readonly string[] {
  const directions = lines.map(() => '');
  for (let index = lines.length - 1; index > 0; index--) {
    const first = LETTER_OR_DIGIT.exec(lines[index])?.[0];
    directions[index - 1] = first ? directionAfter(first, last[index]) : directions[index];
  }
  return directions;
}

function directionAfter(character: string, last: string): string {
  return directionOf(GOES_ON.test(character) ? last : markOf(character));
}

function directionOf(mark: string): string {
  return mark === ARABIC_LETTER_MARK ? RIGHT_TO_LEFT_MARK : mark;
}

function markOf(letter: string): string {
  if (ARABIC.test(letter)) {
    return ARABIC_LETTER_MARK;
  }
  return hasRightToLeft(letter) ? RIGHT_TO_LEFT_MARK : LEFT_TO_RIGHT_MARK;
}
