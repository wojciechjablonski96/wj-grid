/** Marks, characters with no shape (a soft hyphen) and the Arabic stroke that widens a word. */
const IGNORABLE = /[\p{M}\p{Default_Ignorable_Code_Point}\u0640]/u;
const MARKS = /\p{M}/gu;
const ASCII = Array.from({ length: 128 }, (_, code) => String.fromCharCode(code));
const NOT_ASCII = /[^\0-\x7f]/;
const NOT_ASCII_RUNS = /[^\0-\x7f]+/g;
const ASCII_CAPITALS = /[A-Z]+/g;
const LATIN = /\p{Script=Latin}/u;
const LATIN_LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

/** Whether a locale's collator calls two texts equal, whatever their case and accents. */
type IsSame = (a: string, b: string) => boolean;

/**
 * Turns texts into a form where the letters a locale treats as the same are the same characters,
 * so one text can be searched inside another: `Intl.Collator` only compares whole texts (#272, D5).
 * "Città" folds to "citta"; "å" folds to "a" in English and stays "å" in Swedish.
 *
 * Characters fold one at a time: letters that are equal only as a group stay different.
 */
export function textFold(locale: string): (text: string) => string {
  const { compare } = new Intl.Collator(locale, { sensitivity: 'base' });
  const isSame: IsSame = (a, b) => compare(a, b) === 0;
  const folded = new Map<string, string>();
  const foldOnce = (character: string): string => {
    let result = folded.get(character);
    if (result === undefined) {
      result = foldCharacter(character, locale, isSame);
      folded.set(character, result);
    }
    return result;
  };
  const foldEach = (text: string): string => {
    let result = '';
    for (const character of text) {
      result += foldOnce(character);
    }
    return result;
  };
  const isAsciiOnlyLowered = ASCII.every((letter) => foldOnce(letter) === letter.toLowerCase());
  return isAsciiOnlyLowered
    ? (text) => foldMostlyAscii(text, foldEach)
    : (text) => foldEach(text.normalize('NFC'));
}

/** A folded text that knows where each of its characters came from. */
export interface PlacedText {
  readonly folded: string;
  /** Where in the text the letter behind each folded character starts, and where it ends. */
  readonly starts: readonly number[];
  readonly ends: readonly number[];
}

/**
 * Folds as `fold`, the `textFold` of the same locale, and notes the places (#882, D9). It goes by
 * grapheme, as a letter and its marks fold together, so only for the short texts that are drawn.
 */
export function foldWithPlaces(
  locale: string,
  fold: (text: string) => string,
): (text: string) => PlacedText {
  const graphemes = new Intl.Segmenter(locale, { granularity: 'grapheme' });
  return (text) => {
    let folded = '';
    const starts: number[] = [];
    const ends: number[] = [];
    for (const { segment, index } of graphemes.segment(text)) {
      const letter = fold(segment);
      folded += letter;
      starts.push(...Array<number>(letter.length).fill(index));
      ends.push(...Array<number>(letter.length).fill(index + segment.length));
    }
    return { folded, starts, ends };
  };
}

/**
 * Lowers the ASCII of a text at once, many times faster than one character at a time, and folds
 * only the rest (#294). Not for a locale with its own rule for an ASCII letter, as Turkish for "I".
 */
function foldMostlyAscii(text: string, foldEach: (text: string) => string): string {
  if (!NOT_ASCII.test(text)) {
    return text.toLowerCase();
  }
  return text
    .normalize('NFC')
    .replace(NOT_ASCII_RUNS, foldEach)
    .replace(ASCII_CAPITALS, (capitals) => capitals.toLowerCase());
}

function foldCharacter(character: string, locale: string, isSame: IsSame): string {
  if (IGNORABLE.test(character)) {
    return isSame(character, '') ? '' : character;
  }
  const plain = plainForm(character, locale);
  const form = plain !== '' && isSame(character, plain) ? plain : lowerCase(character, locale);
  return LATIN.test(form) ? (latinLetter(form, isSame) ?? form) : form;
}

/** In lower case and without marks; upper case first, which writes "ß" as "SS". */
function plainForm(character: string, locale: string): string {
  const upper = character.toLocaleUpperCase(locale);
  return lowerCase(upper.normalize('NFKD').replace(MARKS, ''), locale);
}

/** Some locales lower a letter to one with a mark apart ("İ"): composed again. */
function lowerCase(text: string, locale: string): string {
  return text.toLocaleLowerCase(locale).normalize('NFC');
}

/** The letter of a to z a letter equals, for those that do not decompose, such as "ł". */
function latinLetter(letter: string, isSame: IsSame): string | undefined {
  return LATIN_LETTERS.find((latin) => isSame(latin, letter));
}
