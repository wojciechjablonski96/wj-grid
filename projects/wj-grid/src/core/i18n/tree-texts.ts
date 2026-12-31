import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows in a tree (#286), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

const enRows = (count: number): string =>
  `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`;
const itRows = (count: number): string =>
  `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`;

type TreeTexts = Pick<
  WjGridTexts,
  | 'rowTreeOpen'
  | 'rowTreeClose'
  | 'rowTreeOpened'
  | 'rowTreeClosed'
  | 'rowTreeNoMatch'
  | 'rowTreeLoad'
  | 'rowTreeLoading'
  | 'rowTreeFailed'
  | 'rowTreeEmpty'
  | 'rowTreeNoneMatch'
  | 'rowTreeNotLoaded'
>;

export const EN_TREE_TEXTS: TreeTexts = {
  rowTreeOpen: (name) => `Open ${name}`.trim(),
  rowTreeClose: (name) => `Close ${name}`.trim(),
  rowTreeOpened: (name, count) => `${name} open, ${enRows(count)}`.trim(),
  rowTreeClosed: (name) => `${name} closed`.trim(),
  rowTreeNoMatch: 'not a match',
  rowTreeLoad: (name) => `Load the rows of ${name}`,
  rowTreeLoading: (name) => `Loading the rows of ${name}`,
  rowTreeFailed: (name) => `Could not load the rows of ${name}`,
  rowTreeEmpty: (name) => `${name} has no rows`,
  rowTreeNoneMatch: (name, count) => `${name} has ${enRows(count)}, none matches the filters`,
  rowTreeNotLoaded: 'Not all the rows under this one are loaded',
};

export const IT_TREE_TEXTS: TreeTexts = {
  rowTreeOpen: (name) => `Apri ${name}`.trim(),
  rowTreeClose: (name) => `Chiudi ${name}`.trim(),
  rowTreeOpened: (name, count) => `${name}: riga aperta, ${itRows(count)}`,
  rowTreeClosed: (name) => `${name}: riga chiusa`,
  rowTreeNoMatch: 'non corrisponde',
  rowTreeLoad: (name) => `Carica le righe di ${name}`,
  rowTreeLoading: (name) => `Caricamento delle righe di ${name}`,
  rowTreeFailed: (name) => `Impossibile caricare le righe di ${name}`,
  rowTreeEmpty: (name) => `${name}: nessuna riga`,
  rowTreeNoneMatch: (name, count) => `${name}: ${itRows(count)}, nessuna corrisponde ai filtri`,
  rowTreeNotLoaded: 'Non tutte le righe sotto questa sono caricate',
};
