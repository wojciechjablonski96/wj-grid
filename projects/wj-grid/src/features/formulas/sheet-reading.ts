import type { FormulaResult } from '../../core/logic/formula-cell';
import type { FormulaReader } from '../../core/logic/formula-reader';
import { FormulaRevision } from '../../core/logic/formula-revision';
import type { SheetCell, SheetColumn, TriedCell } from '../../core/logic/formula-sheet';
import type { SheetRows } from '../../core/logic/sheet-rows';
import type { SourceColumn } from './sheet-source';

/** A revision of the sheet, and which cells it was made from. */
export class SheetReading {
  private readonly read = new Map<SourceColumn, readonly SheetCell[]>();
  private readonly revision: FormulaRevision<unknown>;

  constructor(rows: SheetRows<unknown>, columns: SheetColumns, reader: FormulaReader) {
    this.revision = new FormulaRevision(
      {
        rows,
        formulaColumns: [...columns.values()]
          .filter((column) => column.hasFormulas)
          .map((column) => this.sheetColumn(column)),
        columnOf: (id) => {
          const column = columns.get(id);
          return column && this.sheetColumn(column);
        },
      },
      reader,
    );
  }

  resultOf(row: unknown, columnId: string): FormulaResult | null {
    return this.revision.resultOf(row, columnId);
  }

  /** The sheet with other values in some cells. */
  trying(cells: readonly TriedCell<unknown>[]): FormulaRevision<unknown> {
    return this.revision.trying(cells);
  }

  /**
   * Whether the cells are still those. The formula of a row outside the sheet can name one more
   * column, once the revision is there: who asks for a result sees its signals here.
   */
  isCurrent(): boolean {
    return [...this.read].every(([column, cells]) => column.cells() === cells);
  }

  private sheetColumn(column: SourceColumn): SheetColumn<unknown> {
    const cells = column.cells();
    this.read.set(column, cells);
    return { id: column.id, kind: column.kind, cells, cell: column.cell };
  }
}

type SheetColumns = ReadonlyMap<string, SourceColumn>;
