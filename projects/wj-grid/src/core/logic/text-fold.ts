/** Marks, characters with no shape (a soft hyphen) and the Arabic stroke that widens a word. */
const IGNORABLE = /[\p{M}\p{Default_Ignorable_Code_Point}\u0640]/u;
const MARKS = /\p{M}/gu;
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
  return (text) => {
    let result = '';
    for (const character of text.normalize('NFC')) {
      result += foldOnce(character);
    }
    return result;
  };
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
