import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import type { WjGridColumnType } from '../model/wj-grid-column-base';
import { EN_NUMBER, EN_PLURAL, IT_NUMBER, IT_PLURAL } from './locale-formats';

/** The functions that an expression can call. */
export type WjGridCalculatedFunctionName =
  | 'IF'
  | 'AND'
  | 'OR'
  | 'NOT'
  | 'ISBLANK'
  | 'ROUND'
  | 'ABS'
  | 'MIN'
  | 'MAX'
  | 'TODAY'
  | 'DATE'
  | 'YEAR'
  | 'MONTH'
  | 'DAY';

/** A function, as the dialog explains it. */
export interface WjGridCalculatedFunctionText {
  /** What it takes, in one or two words each. */
  readonly values: readonly string[];
  /** What it gives. */
  readonly gives: string;
}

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

  /** In the menu of a header, for a new column. */
  readonly menuAdd: string;
  /** In the menu of a calculated column. */
  readonly menuEdit: string;
  /** In the menu of a calculated column. */
  readonly menuRemove: string;
  /** Why a column cannot be removed: the headers of those calculated from it. */
  readonly usedBy: (headers: readonly string[]) => string;

  /** The title of the dialog for a new column. */
  readonly addTitle: string;
  /** The title of the dialog for a column that is there. */
  readonly editTitle: string;
  /** The label of the field with the header. */
  readonly name: string;
  /** The label of the field with the expression. */
  readonly expression: string;
  /** The label of the list of what can be put in the expression. */
  readonly insertList: string;
  /** The columns, in that list. */
  readonly insertColumns: string;
  /** The functions, in that list. */
  readonly insertFunctions: string;
  /** The button that puts the chosen one in the expression. */
  readonly insert: string;
  /** What each function takes and gives; its name stays in English. */
  readonly functions: Readonly<Record<WjGridCalculatedFunctionName, WjGridCalculatedFunctionText>>;
  /** The label of the list of totals. */
  readonly total: string;
  /** No total. */
  readonly noTotal: string;
  /** The totals, in that list. */
  readonly totals: Readonly<Record<WjGridAggregateName, string>>;
  /** The button that saves the column. */
  readonly save: string;
  /** The button that closes the dialog and changes nothing. */
  readonly cancel: string;
  /** After Escape on what is not saved. */
  readonly notSaved: string;

  /** The column has no name. */
  readonly nameMissing: string;
  /** Another column has the name. */
  readonly nameTaken: (name: string) => string;
  /** What the expression gives for the first row in view, as its cell would show it. */
  readonly firstRow: (value: string) => string;
  /** The expression gives nothing for that row. */
  readonly firstRowBlank: string;

  /** Announced after a new column. */
  readonly added: (header: string) => string;
  /** Announced after a change of a column. */
  readonly changed: (header: string) => string;
  /** Announced after a column was removed. */
  readonly removed: (header: string) => string;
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
  menuAdd: 'Add calculated column…',
  menuEdit: 'Edit calculation…',
  menuRemove: 'Remove column',
  usedBy: (headers) => `Used by ${allOf('en', headers)}`,
  addTitle: 'Add calculated column',
  editTitle: 'Edit calculation',
  name: 'Name',
  expression: 'Expression',
  insertList: 'Column or function',
  insertColumns: 'Columns',
  insertFunctions: 'Functions',
  insert: 'Insert',
  functions: {
    IF: {
      values: ['condition', 'value', 'other value'],
      gives: 'the first value when the condition is met, else the other one, or a blank without it',
    },
    AND: { values: ['condition', 'condition', '…'], gives: 'yes when all the conditions are met' },
    OR: {
      values: ['condition', 'condition', '…'],
      gives: 'yes when at least one condition is met',
    },
    NOT: { values: ['condition'], gives: 'yes when the condition is not met' },
    ISBLANK: { values: ['value'], gives: 'yes when there is no value' },
    ROUND: { values: ['number', 'decimals'], gives: 'the number rounded, whole without decimals' },
    ABS: { values: ['number'], gives: 'the number without its sign' },
    MIN: { values: ['value', 'value', '…'], gives: 'the smallest number, or the first date' },
    MAX: { values: ['value', 'value', '…'], gives: 'the largest number, or the last date' },
    TODAY: { values: [], gives: 'the date of today' },
    DATE: { values: ['year', 'month', 'day'], gives: 'a date' },
    YEAR: { values: ['date'], gives: 'the year of the date' },
    MONTH: { values: ['date'], gives: 'the month of the date, from 1 to 12' },
    DAY: { values: ['date'], gives: 'the day of the month' },
  },
  total: 'Total in groups',
  noTotal: 'None',
  totals: { sum: 'Sum', average: 'Average', min: 'Minimum', max: 'Maximum', count: 'Count' },
  save: 'Save',
  cancel: 'Cancel',
  notSaved: 'The column is not saved. Press Escape again to discard the changes.',
  nameMissing: 'Write a name',
  nameTaken: (name) => `There is already a column “${name}”`,
  firstRow: (value) => `First row: ${value}`,
  firstRowBlank: 'First row: blank',
  added: (header) => `Column ${header} added`,
  changed: (header) => `Column ${header} changed`,
  removed: (header) => `Column ${header} removed`,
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
  menuAdd: 'Aggiungi colonna calcolata…',
  menuEdit: 'Modifica calcolo…',
  menuRemove: 'Rimuovi colonna',
  usedBy: (headers) => `Usata da ${allOf('it', headers)}`,
  addTitle: 'Aggiungi colonna calcolata',
  editTitle: 'Modifica calcolo',
  name: 'Nome',
  expression: 'Espressione',
  insertList: 'Colonna o funzione',
  insertColumns: 'Colonne',
  insertFunctions: 'Funzioni',
  insert: 'Inserisci',
  functions: {
    IF: {
      values: ['condizione', 'valore', 'altro valore'],
      gives: 'il primo valore se la condizione è vera, altrimenti l’altro, o niente se manca',
    },
    AND: {
      values: ['condizione', 'condizione', '…'],
      gives: 'sì se tutte le condizioni sono vere',
    },
    OR: { values: ['condizione', 'condizione', '…'], gives: 'sì se almeno una condizione è vera' },
    NOT: { values: ['condizione'], gives: 'sì se la condizione non è vera' },
    ISBLANK: { values: ['valore'], gives: 'sì se non c’è un valore' },
    ROUND: {
      values: ['numero', 'decimali'],
      gives: 'il numero arrotondato, intero se mancano i decimali',
    },
    ABS: { values: ['numero'], gives: 'il numero senza segno' },
    MIN: { values: ['valore', 'valore', '…'], gives: 'il numero più piccolo, o la prima data' },
    MAX: { values: ['valore', 'valore', '…'], gives: 'il numero più grande, o l’ultima data' },
    TODAY: { values: [], gives: 'la data di oggi' },
    DATE: { values: ['anno', 'mese', 'giorno'], gives: 'una data' },
    YEAR: { values: ['data'], gives: 'l’anno della data' },
    MONTH: { values: ['data'], gives: 'il mese della data, da 1 a 12' },
    DAY: { values: ['data'], gives: 'il giorno del mese' },
  },
  total: 'Totale nei gruppi',
  noTotal: 'Nessuno',
  totals: { sum: 'Somma', average: 'Media', min: 'Minimo', max: 'Massimo', count: 'Conteggio' },
  save: 'Salva',
  cancel: 'Annulla',
  notSaved: 'La colonna non è salvata. Premi di nuovo Esc per scartare le modifiche.',
  nameMissing: 'Scrivi un nome',
  nameTaken: (name) => `C’è già una colonna “${name}”`,
  firstRow: (value) => `Prima riga: ${value}`,
  firstRowBlank: 'Prima riga: vuota',
  added: (header) => `Colonna ${header} aggiunta`,
  changed: (header) => `Colonna ${header} modificata`,
  removed: (header) => `Colonna ${header} rimossa`,
};

/** Made when it is asked: a format made with the file would be in the bundle of every app. */
function anyOf(locale: string, choices: readonly string[]): string {
  return new Intl.ListFormat(locale, { type: 'disjunction' }).format(choices);
}

function allOf(locale: string, names: readonly string[]): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
}

/** A sentence, after a colon. */
function startingSmall(sentence: string): string {
  return sentence.charAt(0).toLowerCase() + sentence.slice(1);
}
