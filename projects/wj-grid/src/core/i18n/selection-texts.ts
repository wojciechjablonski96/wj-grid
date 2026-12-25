import type { WjGridTexts } from './wj-grid-texts';

/* The texts of row selection (#275) and of cell selection (#276, #277), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type SelectionTexts = Pick<
  WjGridTexts,
  | 'rowsSelected'
  | 'selectRow'
  | 'selectAllRows'
  | 'cellsSelected'
  | 'cellsCleared'
  | 'cellsFilled'
  | 'cellsNotValid'
  | 'cellsCopied'
  | 'cellsPasted'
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
  return `${enSize(rows, columns)} selected`;
}

function enCellsCopied(rows: number, columns: number): string {
  return rows * columns === 1 ? 'Cell copied' : `${enSize(rows, columns)} copied`;
}

/** "3 rows, 2 columns". */
function enSize(rows: number, columns: number): string {
  const rowWord = EN_PLURAL.select(rows) === 'one' ? 'row' : 'rows';
  const columnWord = EN_PLURAL.select(columns) === 'one' ? 'column' : 'columns';
  return `${EN_NUMBER.format(rows)} ${rowWord}, ${EN_NUMBER.format(columns)} ${columnWord}`;
}

function itCellsSelected(rows: number, columns: number): string {
  return `Selezione: ${itSize(rows, columns)}`;
}

function itCellsCopied(rows: number, columns: number): string {
  return rows * columns === 1 ? 'Cella copiata' : `Copiato: ${itSize(rows, columns)}`;
}

/** "3 righe, 2 colonne". */
function itSize(rows: number, columns: number): string {
  const rowWord = IT_PLURAL.select(rows) === 'one' ? 'riga' : 'righe';
  const columnWord = IT_PLURAL.select(columns) === 'one' ? 'colonna' : 'colonne';
  return `${IT_NUMBER.format(rows)} ${rowWord}, ${IT_NUMBER.format(columns)} ${columnWord}`;
}

function enCellsFilled(filled: number, refused: number): string {
  const notValid = refused === 0 ? '' : `, ${EN_NUMBER.format(refused)} not valid`;
  if (filled === 0) {
    return refused === 0 ? 'Nothing to fill' : `Nothing filled${notValid}`;
  }
  const cells = EN_PLURAL.select(filled) === 'one' ? 'cell' : 'cells';
  return `${EN_NUMBER.format(filled)} ${cells} filled${notValid}`;
}

function enCellsNotValid(count: number): string {
  return `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'cell is' : 'cells are'} not valid`;
}

function itCellsFilled(filled: number, refused: number): string {
  const kind = IT_PLURAL.select(refused) === 'one' ? 'non valida' : 'non valide';
  const notValid = refused === 0 ? '' : `, ${IT_NUMBER.format(refused)} ${kind}`;
  if (filled === 0) {
    return refused === 0 ? 'Niente da riempire' : `Nessuna cella riempita${notValid}`;
  }
  const cells = IT_PLURAL.select(filled) === 'one' ? 'cella riempita' : 'celle riempite';
  return `${IT_NUMBER.format(filled)} ${cells}${notValid}`;
}

function itCellsNotValid(count: number): string {
  const cells = IT_PLURAL.select(count) === 'one' ? 'cella non valida' : 'celle non valide';
  return `${IT_NUMBER.format(count)} ${cells}`;
}

function enCellsPasted(pasted: number, refused: number): string {
  if (pasted === 0) {
    return 'Nothing pasted';
  }
  const cells = EN_PLURAL.select(pasted) === 'one' ? 'cell' : 'cells';
  const text = `${EN_NUMBER.format(pasted)} ${cells} pasted`;
  return refused > 0 ? `${text}, ${EN_NUMBER.format(refused)} not` : text;
}

function itCellsPasted(pasted: number, refused: number): string {
  if (pasted === 0) {
    return 'Niente incollato';
  }
  const cells = IT_PLURAL.select(pasted) === 'one' ? 'cella incollata' : 'celle incollate';
  const text = `${IT_NUMBER.format(pasted)} ${cells}`;
  return refused > 0 ? `${text}, ${IT_NUMBER.format(refused)} no` : text;
}

export const EN_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: enRowsSelected,
  selectRow: (name) => (name === '' ? 'Select row' : `Select ${name}`),
  selectAllRows: 'Select all rows',
  cellsSelected: enCellsSelected,
  cellsCleared: 'Selection cleared',
  cellsFilled: enCellsFilled,
  cellsNotValid: enCellsNotValid,
  cellsCopied: enCellsCopied,
  cellsPasted: enCellsPasted,
};

export const IT_SELECTION_TEXTS: SelectionTexts = {
  rowsSelected: itRowsSelected,
  selectRow: (name) => (name === '' ? 'Seleziona riga' : `Seleziona ${name}`),
  selectAllRows: 'Seleziona tutte le righe',
  cellsSelected: itCellsSelected,
  cellsCleared: 'Selezione annullata',
  cellsFilled: itCellsFilled,
  cellsNotValid: itCellsNotValid,
  cellsCopied: itCellsCopied,
  cellsPasted: itCellsPasted,
};
