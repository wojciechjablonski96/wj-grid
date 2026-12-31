import type { ExpressionValue } from './expression-values';
import { FormulaCell } from './formula-cell';
import { FormulaRange } from './formula-range';
import type { FormulaReader } from './formula-reader';
import { type SheetCell, type SheetColumn, isSheetFormula } from './formula-sheet';

/** A column in a revision: its formulas, and the ranges over it that formulas name. */
export class FormulaColumn<T> {
  /** One for each row, or none in a column without formulas. */
  private readonly formulas: readonly (FormulaCell | null)[];
  private readonly ranges = new Map<number, FormulaRange>();

  constructor(
    private readonly column: SheetColumn<T>,
    private readonly reader: FormulaReader,
  ) {
    const { cells } = column;
    this.formulas = cells.some(isSheetFormula)
      ? cells.map((cell, index) => this.formulaOf(cell, index + 1))
      : [];
  }

  get id(): string {
    return this.column.id;
  }

  get hasFormulas(): boolean {
    return this.formulas.length > 0;
  }

  formulaAt(index: number): FormulaCell | null {
    return this.formulas[index] ?? null;
  }

  /** Of a cell without a formula. */
  valueAt(index: number): ExpressionValue {
    return this.column.cells[index] as ExpressionValue;
  }

  targetAt(index: number): FormulaCell | ExpressionValue {
    return this.formulaAt(index) ?? this.valueAt(index);
  }

  /** The cell of a row that is not in the sheet. */
  outside(row: T): FormulaCell | ExpressionValue {
    const cell = this.column.cell(row);
    return this.formulaOf(cell, null) ?? (cell as ExpressionValue);
  }

  /** The cells between two, in either order; the same range each time. */
  rangeBetween(one: number, other: number): FormulaRange {
    const from = Math.min(one, other);
    const to = Math.max(one, other);
    const key = from * this.column.cells.length + to;
    let range = this.ranges.get(key);
    if (!range) {
      range = new FormulaRange(this, from, to);
      this.ranges.set(key, range);
    }
    return range;
  }

  private formulaOf(cell: SheetCell, address: number | null): FormulaCell | null {
    return isSheetFormula(cell)
      ? new FormulaCell(this.reader.read(cell.formula, this.column.kind), this.id, address)
      : null;
  }
}
