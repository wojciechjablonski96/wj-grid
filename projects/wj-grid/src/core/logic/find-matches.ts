import type { PlacedText } from './text-fold';

/** Turns a text into one where equal letters are equal characters (`textFold`). */
type Fold = (text: string) => string;

/** Between the texts of two columns: no needle holds it, as its white space is made one space. */
const LINE_END = '\n';

/** The text to find: one phrase, folded, with one space for each run of white space (#882, D2). */
export function needleOf(text: string, fold: Fold): string {
  return withOneSpace(fold(text)).trim();
}

/** The text of a row to look in: a line for each column, blank ones too (#882, D18). */
export function findText(texts: readonly string[]): string {
  return texts.map(withOneSpace).join(LINE_END);
}

/** Folds the text of a row; a character that folds to nothing may leave two spaces. */
export function findFold(fold: Fold): Fold {
  return (text) => fold(text).replace(/ {2,}/g, ' ');
}

function withOneSpace(text: string): string {
  return text.replace(/\s+/gu, ' ');
}

/** The texts to look in. */
export interface FindTexts {
  /** The folded text of each row, in the order the user goes through them. */
  readonly texts: readonly string[];
  /** The place as shown of the column of each line. */
  readonly places: readonly number[];
  /** A row is one match, whichever of its columns has the needle (#882, D4). */
  readonly isRowWhole: boolean;
  /** Which cells of a row are not there; asked once for each row with the needle. */
  coverOf(row: number): (place: number) => boolean;
}

/**
 * The cells with the needle, each as one number, `row × columns + place`, in order (#882, D18). A
 * whole row has the number of its first place.
 */
export function matchesOf(needle: string, input: FindTexts): readonly number[] {
  if (needle === '') {
    return [];
  }
  const columns = input.places.length;
  return input.texts.flatMap((text, row) =>
    text.includes(needle)
      ? placesIn(text, row, needle, input).map((place) => row * columns + place)
      : [],
  );
}

function placesIn(text: string, row: number, needle: string, input: FindTexts): readonly number[] {
  const { places, isRowWhole } = input;
  const isCovered = input.coverOf(row);
  const found = text
    .split(LINE_END)
    .flatMap((line, index) => (line.includes(needle) ? [places[index]] : []))
    .filter((place) => !isCovered(place))
    .sort((a, b) => a - b);
  return isRowWhole ? found.slice(0, 1).map(() => 0) : found;
}

/** Which match is the first at or after a number, else the first of all; -1 without matches. */
export function nextMatch(matches: readonly number[], from: number): number {
  const place = firstFrom(matches, from);
  return place < matches.length ? place : Math.min(0, matches.length - 1);
}

/** Which match is the last before a number, else the last of all; -1 without matches. */
export function previousMatch(matches: readonly number[], before: number): number {
  const place = firstFrom(matches, before) - 1;
  return place >= 0 ? place : matches.length - 1;
}

/** How many matches are before a number. */
function firstFrom(matches: readonly number[], from: number): number {
  let low = 0;
  let high = matches.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (matches[middle] < from) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/** A part of a text, `[start, end)`. */
export interface TextPart {
  readonly start: number;
  readonly end: number;
}

/** Where a needle is in a text as it is drawn (#882, D9). */
export function occurrencesOf(needle: string, text: PlacedText): readonly TextPart[] {
  if (needle === '') {
    return [];
  }
  const { folded, starts, ends } = withPlacedSpaces(text);
  const parts: TextPart[] = [];
  let found = folded.indexOf(needle);
  while (found >= 0) {
    const next = found + needle.length;
    const part = { start: starts[found], end: ends[next - 1] };
    // Two may come from one letter: "s" in "ß".
    if (part.start >= (parts.at(-1)?.end ?? 0)) {
      parts.push(part);
    }
    found = folded.indexOf(needle, next);
  }
  return parts;
}

/** The same text with one space for each run of white space. */
function withPlacedSpaces({ folded, starts, ends }: PlacedText): PlacedText {
  const isSpace = Array.from({ length: folded.length }, (_, at) => /\s/u.test(folded[at]));
  const isKept = (at: number): boolean => !isSpace[at] || !isSpace[at - 1];
  return {
    folded: withOneSpace(folded),
    starts: starts.filter((_, at) => isKept(at)),
    ends: ends.filter((_, at) => isKept(at)),
  };
}
