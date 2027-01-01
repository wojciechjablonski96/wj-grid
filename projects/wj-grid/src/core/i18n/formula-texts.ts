import {
  EXPRESSION_EN,
  EXPRESSION_IT,
  type WjGridExpressionTexts,
  withExpressionTexts,
} from './expression-texts';

/**
 * The words of `wj-grid-formulas` (#887, D23), for its input `texts`. They are not among those of
 * the grid, which every app has.
 */
export interface WjGridFormulaTexts extends WjGridExpressionTexts {
  /** What a screen reader says of a cell with a formula, after its value. */
  readonly formula: string;
  /** The item of the menu of a cell that opens the field of formulas. */
  readonly writeFormula: string;
  /** Under the field: what the formula gives, as the cell would show it. */
  readonly result: (value: string) => string;
  /** Under the field: the formula gives nothing. */
  readonly resultBlank: string;
  /** No row has this number. */
  readonly noRow: (address: string) => string;
  /** No row has this key: it was removed, has another one now, or `&` is missing before a text. */
  readonly noRowKey: (key: string) => string;
  /** A formula names another row, and the grid has no `rowId`. */
  readonly noRowIds: string;
  /** A range ends at the row of the formula, which is not among the `rows` of the grid. */
  readonly noAddress: string;
  /** The ranges have more cells than a formula, or all of them together, can read. */
  readonly tooManyCells: string;
  /** The formula of a cell that it reads is wrong; `cell` is written as in a formula. */
  readonly wrongCell: (cell: string) => string;
  /** It names a calculated column. */
  readonly calculatedColumn: (header: string) => string;
}

/** The words of `wj-grid-formulas` in English; its default. */
export const WJ_GRID_FORMULAS_EN: WjGridFormulaTexts = /* @__PURE__ */ withExpressionTexts(
  EXPRESSION_EN,
  {
    emptyExpression: 'The formula is empty',
    tooLong: 'The formula is too long',
    circle: 'This formula reads itself, also through others',
    formula: 'Formula',
    writeFormula: 'Write formula…',
    result: (value) => `Result: ${value}`,
    resultBlank: 'Result: blank',
    noRow: (address) => `There is no row ${address}`,
    noRowKey: (key) => `There is no row “${key}”; texts are joined with &`,
    noRowIds: 'Other rows can be used only in a grid with a “rowId”',
    noAddress: 'This row has no number, so a range cannot end at it',
    tooManyCells: 'The formula reads too many cells',
    wrongCell: (cell) => `${cell} cannot be calculated`,
    calculatedColumn: (header) => `“${header}” is a calculated column, which formulas cannot use`,
  },
);

/** The words of `wj-grid-formulas` in Italian. */
export const WJ_GRID_FORMULAS_IT: WjGridFormulaTexts = /* @__PURE__ */ withExpressionTexts(
  EXPRESSION_IT,
  {
    emptyExpression: 'La formula è vuota',
    tooLong: 'La formula è troppo lunga',
    circle: 'Questa formula legge sé stessa, anche attraverso altre',
    formula: 'Formula',
    writeFormula: 'Scrivi formula…',
    result: (value) => `Risultato: ${value}`,
    resultBlank: 'Risultato: vuoto',
    noRow: (address) => `Non c’è una riga ${address}`,
    noRowKey: (key) => `Non c’è una riga “${key}”; i testi si uniscono con &`,
    noRowIds: 'Le altre righe si possono usare solo in una griglia con un “rowId”',
    noAddress: 'Questa riga non ha un numero, quindi un intervallo non può finire qui',
    tooManyCells: 'La formula legge troppe celle',
    wrongCell: (cell) => `${cell} non si può calcolare`,
    calculatedColumn: (header) =>
      `“${header}” è una colonna calcolata, che le formule non possono usare`,
  },
);
