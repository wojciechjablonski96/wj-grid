import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import { EN_NUMBER, IT_NUMBER } from './locale-formats';

/** The words of a pivot (#888). */
export interface WjGridPivotTexts {
  /** The last row, and the columns with the total of a row. */
  readonly total: string;
  /** What the cells count when no value is chosen. */
  readonly rows: string;
  /** A value with a total of its own, such as "Sum of Hours". */
  readonly valueOf: (aggregate: WjGridAggregateName, header: string) => string;
  /** There are more columns than `most`: only the totals are shown. */
  readonly tooManyColumns: (count: number, most: number) => string;

  /** The title of the panel and of its switch. */
  readonly pivot: string;
  /** The titles of the lists: what each field becomes. */
  readonly listNames: Readonly<Record<'rows' | 'columns' | 'values', string>>;
  /** What a list without fields says. */
  readonly emptyLists: Readonly<Record<'rows' | 'columns' | 'values', string>>;
  /** The label of the fields that a list can have more of. */
  readonly fieldsFor: (list: string) => string;
  /** In place of those fields when there are none. */
  readonly noFields: string;
  /** The button that adds the field. */
  readonly add: string;
  /** The name of that button. */
  readonly addTo: (list: string) => string;
  /** The button that moves a field before the one above it. */
  readonly moveUp: (field: string) => string;
  /** The button that moves a field after the one below it. */
  readonly moveDown: (field: string) => string;
  /** The button that takes a field out of its list. */
  readonly remove: (field: string) => string;
  /** The label of the totals of a value. */
  readonly totalOf: (header: string) => string;
  /** The totals, in that list. */
  readonly totals: Readonly<Record<WjGridAggregateName, string>>;
  /** The total that the app calculates, in that list. */
  readonly customTotal: string;

  /** Announced after a field was added. */
  readonly added: (field: string, list: string) => string;
  /** Announced after a field was removed. */
  readonly removed: (field: string, list: string) => string;
  /** Announced after a field was moved. */
  readonly moved: (field: string, position: number, count: number) => string;
  /** Announced after a change: how many columns the pivot has. */
  readonly columnCount: (count: number) => string;
}

const EN_TOTALS = {
  sum: 'Sum',
  average: 'Average',
  min: 'Minimum',
  max: 'Maximum',
  count: 'Count',
} as const;

/** The English words of a pivot. */
export const WJ_GRID_PIVOT_EN: WjGridPivotTexts = {
  total: 'Total',
  rows: 'Rows',
  valueOf: (aggregate, header) => `${EN_TOTALS[aggregate]} of ${header}`,
  tooManyColumns: (count, most) =>
    `${EN_NUMBER.format(count)} columns are too many: at most ${EN_NUMBER.format(most)} are shown. ` +
    'Choose another field, or filter the rows.',

  pivot: 'Pivot',
  listNames: { rows: 'Rows', columns: 'Columns', values: 'Values' },
  emptyLists: {
    rows: 'No field: one row with the totals',
    columns: 'No field: only the totals',
    values: 'No value: how many rows there are',
  },
  fieldsFor: (list) => `Field to add to ${list}`,
  noFields: 'No field to add',
  add: 'Add',
  addTo: (list) => `Add to ${list}`,
  moveUp: (field) => `Move ${field} up`,
  moveDown: (field) => `Move ${field} down`,
  remove: (field) => `Remove ${field}`,
  totalOf: (header) => `Total of ${header}`,
  totals: EN_TOTALS,
  customTotal: 'Custom',

  added: (field, list) => `${field} added to ${list}`,
  removed: (field, list) => `${field} removed from ${list}`,
  moved: (field, position, count) => `${field} moved, ${position} of ${count}`,
  columnCount: (count) => (count === 1 ? '1 column' : `${EN_NUMBER.format(count)} columns`),
};

const IT_TOTALS = {
  sum: 'Somma',
  average: 'Media',
  min: 'Minimo',
  max: 'Massimo',
  count: 'Conteggio',
} as const;

/** The Italian words of a pivot. */
export const WJ_GRID_PIVOT_IT: WjGridPivotTexts = {
  total: 'Totale',
  rows: 'Righe',
  valueOf: (aggregate, header) => `${IT_TOTALS[aggregate]} di ${header}`,
  tooManyColumns: (count, most) =>
    `${IT_NUMBER.format(count)} colonne sono troppe: se ne mostrano al massimo ${IT_NUMBER.format(most)}. ` +
    'Scegli un altro campo, o filtra le righe.',

  pivot: 'Pivot',
  listNames: { rows: 'Righe', columns: 'Colonne', values: 'Valori' },
  emptyLists: {
    rows: 'Nessun campo: una riga con i totali',
    columns: 'Nessun campo: solo i totali',
    values: 'Nessun valore: quante righe ci sono',
  },
  fieldsFor: (list) => `Campo da aggiungere a ${list}`,
  noFields: 'Nessun campo da aggiungere',
  add: 'Aggiungi',
  addTo: (list) => `Aggiungi a ${list}`,
  moveUp: (field) => `Sposta ${field} su`,
  moveDown: (field) => `Sposta ${field} giù`,
  remove: (field) => `Rimuovi ${field}`,
  totalOf: (header) => `Totale di ${header}`,
  totals: IT_TOTALS,
  customTotal: 'Personalizzato',

  added: (field, list) => `${field} aggiunto a ${list}`,
  removed: (field, list) => `${field} rimosso da ${list}`,
  moved: (field, position, count) => `${field} spostato, ${position} di ${count}`,
  columnCount: (count) => (count === 1 ? '1 colonna' : `${IT_NUMBER.format(count)} colonne`),
};
