import type { WjGridColumnType } from '../model/wj-grid-column-base';
import { EN_NUMBER, EN_PLURAL, IT_NUMBER, IT_PLURAL } from './locale-formats';

/**
 * The words of `wj-grid-calculated-columns` (#886, D17), for its input `texts`. They are not among
 * those of the grid, which every app has. `part` is a piece of the expression, as people read it.
 */
export interface WjGridCalculatedTexts {
  /** The description of the header of a column that is wrong; `reason` is one of the texts below. */
  readonly cannotCalculate: (reason: string) => string;
  /** Nothing is written. */
  readonly emptyExpression: string;
  /** Something that cannot be where it is. */
  readonly notExpected: (part: string) => string;
  /** A word that is no function, as a column without its brackets. */
  readonly wordAlone: (word: string) => string;
  /** The second `"` of a text is missing. */
  readonly openText: string;
  /** The `]` after the name of a column is missing. */
  readonly openColumn: string;
  /** The `)` after the values of a function, or of a part in brackets, is missing. */
  readonly missingBracket: string;
  /** A number with the decimal sign of another language. */
  readonly wrongDecimalSign: (part: string) => string;
  /** `after` is empty at the start of the expression. */
  readonly missingValue: (after: string) => string;
  /** Two comparisons in a row, such as `1 < [Price] < 5`. */
  readonly chainedComparison: string;
  /** Something with a `(` after it that is no function. */
  readonly noFunction: (name: string) => string;
  /** No column has this header, or none that an expression can use. */
  readonly noColumn: (name: string) => string;
  /** Several columns have this header; `choices` are the ways to write each. */
  readonly severalColumns: (name: string, choices: readonly string[]) => string;
  /** The expression of another calculated column is wrong. */
  readonly wrongColumn: (header: string) => string;
  /** The expression uses its own column, itself or through others. */
  readonly circle: string;
  /** How many values a function takes; `atMost` can be `Infinity`. */
  readonly wrongCount: (name: string, atLeast: number, atMost: number) => string;
  /** A value of another kind than the place takes, such as a text in a sum. */
  readonly wrongKind: (
    part: string,
    found: WjGridColumnType,
    expected: readonly WjGridColumnType[],
  ) => string;
  /** It has more characters than an expression can have. */
  readonly tooLong: string;
  /** There are more calculated columns than a grid can have. */
  readonly tooMany: (most: number) => string;
}

const EN_KINDS: Readonly<Record<WjGridColumnType, string>> = {
  text: 'text',
  number: 'a number',
  date: 'a date',
  boolean: 'yes or no',
};

/** The words of calculated columns in English. */
export const WJ_GRID_CALCULATED_EN: WjGridCalculatedTexts = {
  cannotCalculate: (reason) => `Cannot be calculated: ${startingSmall(reason)}`,
  emptyExpression: 'The expression is empty',
  notExpected: (part) => `“${part}” cannot be here`,
  wordAlone: (word) => `“${word}” is not a function; a column is written as [${word}]`,
  openText: 'A text has no closing quotation mark',
  openColumn: 'The name of a column has no closing “]”',
  missingBracket: 'A closing “)” is missing',
  wrongDecimalSign: (part) => `“${part}” has the wrong decimal sign`,
  missingValue: (after) =>
    after ? `A value is missing after “${after}”` : 'A value is missing at the start',
  chainedComparison: 'Two comparisons are written as AND(…, …)',
  noFunction: (name) => `There is no function “${name}”`,
  noColumn: (name) => `There is no column “${name}”`,
  severalColumns: (name, choices) =>
    `There are several columns “${name}”: write ${anyOf('en', choices)}`,
  wrongColumn: (header) => `“${header}” cannot be calculated`,
  circle: 'The column would be calculated from itself',
  wrongCount: (name, atLeast, atMost) => {
    const values = EN_PLURAL.select(atLeast) === 'one' ? 'value' : 'values';
    if (atLeast === atMost) {
      return `${name} takes ${atLeast} ${values}`;
    }
    return atMost === Infinity
      ? `${name} takes at least ${atLeast} ${values}`
      : `${name} takes ${atLeast} to ${atMost} values`;
  },
  wrongKind: (part, found, expected) =>
    `“${part}” is ${EN_KINDS[found]}, not ${anyOf(
      'en',
      expected.map((kind) => EN_KINDS[kind]),
    )}`,
  tooLong: 'The expression is too long',
  tooMany: (most) => `There can be ${EN_NUMBER.format(most)} calculated columns at most`,
};

const IT_KINDS: Readonly<Record<WjGridColumnType, string>> = {
  text: 'un testo',
  number: 'un numero',
  date: 'una data',
  boolean: 'sì o no',
};

/** The words of calculated columns in Italian. */
export const WJ_GRID_CALCULATED_IT: WjGridCalculatedTexts = {
  cannotCalculate: (reason) => `Non si può calcolare: ${startingSmall(reason)}`,
  emptyExpression: 'L’espressione è vuota',
  notExpected: (part) => `“${part}” non può stare qui`,
  wordAlone: (word) => `“${word}” non è una funzione; una colonna si scrive [${word}]`,
  openText: 'A un testo mancano le virgolette di chiusura',
  openColumn: 'Al nome di una colonna manca la “]” di chiusura',
  missingBracket: 'Manca una “)” di chiusura',
  wrongDecimalSign: (part) => `“${part}” ha il segno decimale sbagliato`,
  missingValue: (after) =>
    after ? `Manca un valore dopo “${after}”` : 'Manca un valore all’inizio',
  chainedComparison: 'Due confronti si scrivono AND(…; …)',
  noFunction: (name) => `Non c’è una funzione “${name}”`,
  noColumn: (name) => `Non c’è una colonna “${name}”`,
  severalColumns: (name, choices) =>
    `Ci sono più colonne “${name}”: scrivi ${anyOf('it', choices)}`,
  wrongColumn: (header) => `“${header}” non si può calcolare`,
  circle: 'La colonna sarebbe calcolata da sé stessa',
  wrongCount: (name, atLeast, atMost) => {
    const values = IT_PLURAL.select(atLeast) === 'one' ? 'valore' : 'valori';
    if (atLeast === atMost) {
      return `${name} vuole ${atLeast} ${values}`;
    }
    return atMost === Infinity
      ? `${name} vuole almeno ${atLeast} ${values}`
      : `${name} vuole da ${atLeast} a ${atMost} valori`;
  },
  wrongKind: (part, found, expected) =>
    `“${part}” è ${IT_KINDS[found]}, non ${anyOf(
      'it',
      expected.map((kind) => IT_KINDS[kind]),
    )}`,
  tooLong: 'L’espressione è troppo lunga',
  tooMany: (most) => `Le colonne calcolate possono essere al massimo ${IT_NUMBER.format(most)}`,
};

/** Made when it is asked: a format made with the file would be in the bundle of every app. */
function anyOf(locale: string, choices: readonly string[]): string {
  return new Intl.ListFormat(locale, { type: 'disjunction' }).format(choices);
}

/** A sentence, after a colon. */
function startingSmall(sentence: string): string {
  return sentence.charAt(0).toLowerCase() + sentence.slice(1);
}
