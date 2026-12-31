import type { ExpressionValue } from './expression-values';
import { FormulaCell, type FormulaResult } from './formula-cell';
import { FormulaColumn } from './formula-column';
import { FormulaLinks, type OwnRow } from './formula-links';
import type { FormulaNode } from './formula-node';
import { FormulaOrder } from './formula-order';
import type { FormulaReader } from './formula-reader';
import { type FormulaSheet, type TriedCell, triedSheet } from './formula-sheet';

type OutsideRow = ReadonlyMap<string, FormulaCell | ExpressionValue>;

/**
 * The formulas of a sheet as it is after a change, and their results, each calculated when it is
 * first asked for (#887, D22).
 */
export class FormulaRevision<T> {
  private readonly formulaColumns: readonly FormulaColumn<T>[];
  private readonly columns: Map<string, FormulaColumn<T> | null>;
  private readonly links: FormulaLinks<T>;
  private readonly order = new FormulaOrder(finish);
  /** The cells of rows that are not in the sheet, such as pinned ones. */
  private readonly outsideRows = new Map<T, OutsideRow>();

  constructor(
    private readonly sheet: FormulaSheet<T>,
    private readonly reader: FormulaReader,
  ) {
    reader.startRevision();
    this.formulaColumns = sheet.formulaColumns.map((column) => new FormulaColumn(column, reader));
    this.columns = new Map(this.formulaColumns.map((column) => [column.id, column]));
    this.links = new FormulaLinks(sheet.rows, (id) => this.columnOf(id));
    this.linkSheet();
  }

  /** `null` when the cell has a value and no formula. */
  resultOf(row: T, columnId: string): FormulaResult | null {
    const cell = this.cellOf(row, columnId);
    if (!(cell instanceof FormulaCell)) {
      return null;
    }
    this.order.visit(cell);
    return cell;
  }

  /** What the sheet would be with other values in some cells. */
  trying(cells: readonly TriedCell<T>[]): FormulaRevision<T> {
    return new FormulaRevision(triedSheet(this.sheet, cells), this.reader);
  }

  private cellOf(row: T, columnId: string): FormulaCell | ExpressionValue {
    const address = this.sheet.rows.addressOfRow(row);
    if (address === null) {
      return this.outsideRow(row).get(columnId) ?? null;
    }
    return this.columns.get(columnId)?.formulaAt(address - 1) ?? null;
  }

  /** Row by row, and in a row in the order of the columns: so the limit on ranges is counted. */
  private linkSheet(): void {
    const { rows, formulaColumns, tried } = this.sheet;
    const last: (() => void)[] = [];
    for (let index = 0; index < rows.all.length; index++) {
      const own: OwnRow<T> = { index, cellOf: (column) => column.targetAt(index) };
      for (const [at, column] of this.formulaColumns.entries()) {
        const cell = column.formulaAt(index);
        if (cell && tried?.has(formulaColumns[at].cells[index])) {
          last.push(() => this.links.link(cell, own));
        } else if (cell) {
          this.links.link(cell, own);
        }
      }
    }
    last.forEach((link) => link());
  }

  private outsideRow(row: T): OutsideRow {
    let cells = this.outsideRows.get(row);
    if (!cells) {
      cells = new Map(this.formulaColumns.map((column) => [column.id, column.outside(row)]));
      this.outsideRows.set(row, cells);
      this.linkOutside(row, cells);
    }
    return cells;
  }

  private linkOutside(row: T, cells: OutsideRow): void {
    const own: OwnRow<T> = {
      index: null,
      cellOf: (column) => (cells.has(column.id) ? cells.get(column.id)! : column.outside(row)),
    };
    for (const cell of cells.values()) {
      if (cell instanceof FormulaCell) {
        this.links.link(cell, own);
      }
    }
  }

  private columnOf(id: string): FormulaColumn<T> | null {
    let column = this.columns.get(id);
    if (column === undefined) {
      const named = this.sheet.columnOf(id);
      column = named ? new FormulaColumn(named, this.reader) : null;
      this.columns.set(id, column);
    }
    return column;
  }
}

/** What comes from `FormulaOrder`: a formula or a range whose cells are calculated, or a circle. */
function finish(part: readonly FormulaNode[], isCircle: boolean): void {
  if (isCircle) {
    const members = new Set(part);
    part.forEach((node) => node.endCircle(members));
  }
  part.forEach((node) => node.calculate());
}
