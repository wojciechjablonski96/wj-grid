import type { WjGridTexts } from './wj-grid-texts';

/* The texts of `wj-grid-find` (#882), spread into the sets of wj-grid-texts.ts. */

type FindTexts = Pick<
  WjGridTexts,
  | 'find'
  | 'findClear'
  | 'findPrevious'
  | 'findNext'
  | 'findCount'
  | 'findPlace'
  | 'findInLoadedRows'
>;

const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

export const EN_FIND_TEXTS: FindTexts = {
  find: 'Find',
  findClear: 'Clear the text to find',
  findPrevious: 'Previous match',
  findNext: 'Next match',
  findCount: enFindCount,
  findPlace: (place, count) => `${EN_NUMBER.format(place)} of ${EN_NUMBER.format(count)}`,
  findInLoadedRows: (text) => `${text} in the loaded rows`,
};

export const IT_FIND_TEXTS: FindTexts = {
  find: 'Trova',
  findClear: 'Cancella il testo da trovare',
  findPrevious: 'Risultato precedente',
  findNext: 'Risultato successivo',
  findCount: itFindCount,
  findPlace: (place, count) => `${IT_NUMBER.format(place)} di ${IT_NUMBER.format(count)}`,
  findInLoadedRows: (text) => `${text} nelle righe caricate`,
};

/** "No matches", "1 match", "12 matches". */
function enFindCount(count: number): string {
  if (count === 0) return 'No matches';
  return count === 1 ? '1 match' : `${EN_NUMBER.format(count)} matches`;
}

/** "Nessun risultato", "1 risultato", "12 risultati". */
function itFindCount(count: number): string {
  if (count === 0) return 'Nessun risultato';
  return count === 1 ? '1 risultato' : `${IT_NUMBER.format(count)} risultati`;
}
