import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import { EXPRESSION_EN, EXPRESSION_IT, type WjGridExpressionTexts } from './expression-texts';

/** The functions that an expression can call. */
export type WjGridCalculatedFunctionName =
  | 'IF'
  | 'AND'
  | 'OR'
  | 'NOT'
  | 'ISBLANK'
  | 'ROUND'
  | 'ABS'
  | 'SUM'
  | 'AVERAGE'
  | 'COUNT'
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
 * those of the grid, which every app has.
 */
export interface WjGridCalculatedTexts extends WjGridExpressionTexts {
  /** The description of the header of a column that is wrong; `reason` says why. */
  readonly cannotCalculate: (reason: string) => string;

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

/** The words of calculated columns in English. */
export const WJ_GRID_CALCULATED_EN: WjGridCalculatedTexts = /* @__PURE__ */ withFaults(
  EXPRESSION_EN,
  {
    cannotCalculate: (reason) => `Cannot be calculated: ${startingSmall(reason)}`,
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
        gives:
          'the first value when the condition is met, else the other one, or a blank without it',
      },
      AND: {
        values: ['condition', 'condition', '…'],
        gives: 'yes when all the conditions are met',
      },
      OR: {
        values: ['condition', 'condition', '…'],
        gives: 'yes when at least one condition is met',
      },
      NOT: { values: ['condition'], gives: 'yes when the condition is not met' },
      ISBLANK: { values: ['value'], gives: 'yes when there is no value' },
      ROUND: {
        values: ['number', 'decimals'],
        gives: 'the number rounded, whole without decimals',
      },
      ABS: { values: ['number'], gives: 'the number without its sign' },
      SUM: {
        values: ['number', 'number', '…'],
        gives: 'the numbers added up, where a blank is left out',
      },
      AVERAGE: { values: ['number', 'number', '…'], gives: 'the average, without the blanks' },
      COUNT: { values: ['value', 'value', '…'], gives: 'how many of the values are not blank' },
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
  },
);

/** The words of calculated columns in Italian. */
export const WJ_GRID_CALCULATED_IT: WjGridCalculatedTexts = /* @__PURE__ */ withFaults(
  EXPRESSION_IT,
  {
    cannotCalculate: (reason) => `Non si può calcolare: ${startingSmall(reason)}`,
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
      OR: {
        values: ['condizione', 'condizione', '…'],
        gives: 'sì se almeno una condizione è vera',
      },
      NOT: { values: ['condizione'], gives: 'sì se la condizione non è vera' },
      ISBLANK: { values: ['valore'], gives: 'sì se non c’è un valore' },
      ROUND: {
        values: ['numero', 'decimali'],
        gives: 'il numero arrotondato, intero se mancano i decimali',
      },
      ABS: { values: ['numero'], gives: 'il numero senza segno' },
      SUM: {
        values: ['numero', 'numero', '…'],
        gives: 'la somma dei numeri, senza contare i valori vuoti',
      },
      AVERAGE: { values: ['numero', 'numero', '…'], gives: 'la media, senza i valori vuoti' },
      COUNT: { values: ['valore', 'valore', '…'], gives: 'quanti valori non sono vuoti' },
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
  },
);

/** Not a spread in the constants: it would keep them in the bundle of every app. */
function withFaults(
  faults: WjGridExpressionTexts,
  own: Omit<WjGridCalculatedTexts, keyof WjGridExpressionTexts>,
): WjGridCalculatedTexts {
  return { ...faults, ...own };
}

/** Made when it is asked: a format made with the file would be in the bundle of every app. */
function allOf(locale: string, names: readonly string[]): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
}

/** A sentence, after a colon. */
function startingSmall(sentence: string): string {
  return sentence.charAt(0).toLowerCase() + sentence.slice(1);
}
