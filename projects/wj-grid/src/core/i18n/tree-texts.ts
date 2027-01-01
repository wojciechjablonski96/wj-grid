import { EN_NUMBER, EN_PLURAL, IT_NUMBER, IT_PLURAL } from './locale-formats';
import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows in a tree (#286), spread into the sets of wj-grid-texts.ts. */

const enRows = (count: number): string =>
  `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`;
const itRows = (count: number): string =>
  `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`;

/** "Rossi: riga", "Riga" without a name. */
const itRow = (name: string): string => (name ? `${name}: riga` : 'Riga');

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
  rowTreeOpened: (name, count) => `${name || 'Row'} open, ${enRows(count)}`,
  rowTreeClosed: (name) => `${name || 'Row'} closed`,
  rowTreeNoMatch: 'not a match',
  rowTreeLoad: (name) => (name ? `Load the rows of ${name}` : 'Load the rows'),
  rowTreeLoading: (name) => (name ? `Loading the rows of ${name}` : 'Loading the rows'),
  rowTreeFailed: (name) =>
    name ? `Could not load the rows of ${name}` : 'Could not load the rows',
  rowTreeEmpty: (name) => (name ? `${name} has no rows` : 'No rows'),
  rowTreeNoneMatch: (name, count) =>
    `${name ? `${name} has ` : ''}${enRows(count)}, none matches the filters`,
  rowTreeNotLoaded: 'Not all the rows under this one are loaded',
};

export const IT_TREE_TEXTS: TreeTexts = {
  rowTreeOpen: (name) => `Apri ${name}`.trim(),
  rowTreeClose: (name) => `Chiudi ${name}`.trim(),
  rowTreeOpened: (name, count) => `${itRow(name)} aperta, ${itRows(count)}`,
  rowTreeClosed: (name) => `${itRow(name)} chiusa`,
  rowTreeNoMatch: 'non corrisponde',
  rowTreeLoad: (name) => (name ? `Carica le righe di ${name}` : 'Carica le righe'),
  rowTreeLoading: (name) =>
    name ? `Caricamento delle righe di ${name}` : 'Caricamento delle righe',
  rowTreeFailed: (name) =>
    name ? `Impossibile caricare le righe di ${name}` : 'Impossibile caricare le righe',
  rowTreeEmpty: (name) => (name ? `${name}: nessuna riga` : 'Nessuna riga'),
  rowTreeNoneMatch: (name, count) =>
    `${name ? `${name}: ` : ''}${itRows(count)}, nessuna corrisponde ai filtri`,
  rowTreeNotLoaded: 'Non tutte le righe sotto questa sono caricate',
};
