import type { WjGridTexts } from './wj-grid-texts';

/* The texts of row selection (#275) and of cell selection (#276), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type SelectionTexts = Pick<
  WjGridTexts,
  'rowsSelected' | 'selectRow' | 'selectAllRows' | 'cellsSelected' | 'cellsCleared' | 'cellsFilled'
>;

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

function enCellsSelected(rows: number, columns: number): string {
  const rowWord = EN_PLURAL.select(rows) === 'one' ? 'row' : 'rows';
  const columnWord = EN_PLURAL.select(columns) === 'one' ? 'column' : 'columns';
  return `${EN_NUMBER.format(rows)} ${rowWord}, ${EN_NUMBER.format(columns)} ${columnWord} selected`;
}

function itCellsSelected(rows: number, columns: number): string {
  const rowWord = IT_PLURAL.select(rows) === 'one' ? 'riga' : 'righe';
  const columnWord = IT_PLURAL.select(columns) === 'one' ? 'colonna' : 'colonne';
  return `Selezione: ${IT_NUMBER.format(rows)} ${rowWord}, ${IT_NUMBER.format(columns)} ${columnWord}`;
}

function enCellsFilled(count: number): string {
  if (count === 0) {
    return 'Nothing to fill';
  }
  return `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'cell' : 'cells'} filled`;
}

function itCellsFilled(count: number): string {
  if (count === 0) {
    return 'Niente da riempire';
  }
  const cells = IT_PLURAL.select(count) === 'one' ? 'cella riempita' : 'celle riempite';
  return `${IT_NUMBER.format(count)} ${cells}`;
}

export const EN_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: enRowsSelected,
  selectRow: (name) => (name === '' ? 'Select row' : `Select ${name}`),
  selectAllRows: 'Select all rows',
  cellsSelected: enCellsSelected,
  cellsCleared: 'Selection cleared',
  cellsFilled: enCellsFilled,
};

export const IT_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: itRowsSelected,
  selectRow: (name) => (name === '' ? 'Seleziona riga' : `Seleziona ${name}`),
  selectAllRows: 'Seleziona tutte le righe',
  cellsSelected: itCellsSelected,
  cellsCleared: 'Selezione annullata',
  cellsFilled: itCellsFilled,
};
