import type { WjGridTexts } from './wj-grid-texts';

/* The texts of row selection (#275), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type SelectionTexts = Pick<WjGridTexts, 'rowsSelected' | 'selectRow' | 'selectAllRows'>;

function enRowsSelected(count: number, hidden: number): string {
  if (count === 0) {
    return 'No row selected';
  }
  const rows = EN_PLURAL.select(count) === 'one' ? 'row' : 'rows';
  const selected = `${EN_NUMBER.format(count)} ${rows} selected`;
  return hidden > 0 ? `${selected}, ${EN_NUMBER.format(hidden)} hidden by the filters` : selected;
}

function itRowsSelected(count: number, hidden: number): string {
  if (count === 0) {
    return 'Nessuna riga selezionata';
  }
  const isOne = IT_PLURAL.select(count) === 'one';
  const rows = isOne ? 'riga selezionata' : 'righe selezionate';
  const selected = `${IT_NUMBER.format(count)} ${rows}`;
  const hiddenRows = IT_PLURAL.select(hidden) === 'one' ? 'nascosta' : 'nascoste';
  return hidden > 0
    ? `${selected}, ${IT_NUMBER.format(hidden)} ${hiddenRows} dai filtri`
    : selected;
}

export const EN_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: enRowsSelected,
  selectRow: (name) => (name === '' ? 'Select row' : `Select ${name}`),
  selectAllRows: 'Select all rows',
};

export const IT_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: itRowsSelected,
  selectRow: (name) => (name === '' ? 'Seleziona riga' : `Seleziona ${name}`),
  selectAllRows: 'Seleziona tutte le righe',
};
