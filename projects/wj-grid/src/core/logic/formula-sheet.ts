import type { ExpressionKind, ExpressionValue } from './expression-values';
import type { SheetRows } from './sheet-rows';

/** What a cell has: a value, or a formula as it is stored. */
export type SheetCell = ExpressionValue | SheetFormula;

export interface SheetFormula {
  readonly formula: string;
}

/** A column that formulas can name. */
export interface SheetColumn<T> {
  readonly id: string;
  readonly kind: ExpressionKind;
  /** One for each row of the sheet. */
  readonly cells: readonly SheetCell[];
  /** The cell of a row that is not in the sheet, such as a pinned one. */
  readonly cell: (row: T) => SheetCell;
}

/** The values that formulas read, as they are after a change (#887, D22). */
export interface FormulaSheet<T> {
  readonly rows: SheetRows<T>;
  /** The columns that can have formulas, in the order of the app. */
  readonly formulaColumns: readonly SheetColumn<T>[];
  /** Any column, by its id; it is asked only for those that a formula names. */
  readonly columnOf: (id: string) => SheetColumn<T> | undefined;
  /** The cells of a try: the limit on ranges counts them after the others. */
  readonly tried?: ReadonlySet<SheetCell>;
}

/** A cell that a try has in place of the one of the sheet. */
export interface TriedCell<T> {
  readonly row: T;
  readonly columnId: string;
  readonly cell: SheetCell;
}

export function isSheetFormula(cell: SheetCell): cell is SheetFormula {
  return typeof cell === 'object' && cell !== null;
}

/** The sheet with some cells replaced. */
export function triedSheet<T>(
  sheet: FormulaSheet<T>,
  tried: readonly TriedCell<T>[],
): FormulaSheet<T> {
  const columns = new Map<string, SheetColumn<T>>();
  for (const id of new Set(tried.map(({ columnId }) => columnId))) {
    const column = sheet.columnOf(id);
    if (column) {
      const cells = tried.filter(({ columnId }) => columnId === id);
      columns.set(id, triedColumn(column, cells, sheet.rows));
    }
  }
  return {
    rows: sheet.rows,
    formulaColumns: sheet.formulaColumns.map((column) => columns.get(column.id) ?? column),
    columnOf: (id) => columns.get(id) ?? sheet.columnOf(id),
    tried: new Set([
      ...(sheet.tried ?? []),
      ...tried.map(({ cell }) => cell).filter(isSheetFormula),
    ]),
  };
}

function triedColumn<T>(
  column: SheetColumn<T>,
  tried: readonly TriedCell<T>[],
  rows: SheetRows<T>,
): SheetColumn<T> {
  const byRow = new Map(tried.map(({ row, cell }) => [row, cell]));
  const cells = [...column.cells];
  for (const [row, cell] of byRow) {
    const address = rows.addressOfRow(row);
    if (address !== null) {
      cells[address - 1] = cell;
    }
  }
  return {
    ...column,
    cells,
    cell: (row) => (byRow.has(row) ? byRow.get(row)! : column.cell(row)),
  };
}
