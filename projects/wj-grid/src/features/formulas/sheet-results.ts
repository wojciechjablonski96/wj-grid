import { computed } from '@angular/core';
import { decimalSignOf } from '../../core/logic/decimal-sign';
import type { FormulaResult } from '../../core/logic/formula-cell';
import type { FormulaRevision } from '../../core/logic/formula-revision';
import type { TriedCell } from '../../core/logic/formula-sheet';
import { SheetRows } from '../../core/logic/sheet-rows';
import type { WritingSheet } from '../../core/logic/written-formula';
import { SheetReading } from './sheet-reading';
import { type SheetSide, sheetSource } from './sheet-source';

/** The results of the formulas in the rows of the app, as signals (#887, D22). */
export class SheetResults {
  readonly source = computed(() => sheetSource(this.grid));
  readonly rows = computed(() => new SheetRows(this.grid.rows(), this.grid.rowId()));
  /** How a formula is written for people. */
  readonly writing = computed<WritingSheet<unknown>>(() => ({
    notation: {
      decimal: decimalSignOf(this.grid.intl.locale()),
      columns: [...this.source().columns.values()],
      rows: this.rows(),
    },
    rows: this.rows(),
    calculated: this.grid.calculated(),
  }));
  /** It reads the cells of the columns with formulas, and of those that the formulas name. */
  private readonly reading = computed(() => this.read());
  /** For the rows outside the sheet, when a column that only they name has changed since. */
  private later: { readonly than: SheetReading; readonly reading: SheetReading } | null = null;

  constructor(private readonly grid: SheetSide) {}

  addressOf(row: unknown): number | null {
    return this.rows().addressOfRow(row);
  }

  /** `null` when the cell has no formula. */
  resultOf(row: unknown, columnId: string): FormulaResult | null {
    const reading = this.addressOf(row) === null ? this.currentReading() : this.reading();
    return reading.resultOf(row, columnId);
  }

  /** What the sheet would be with other values in some cells (D22). */
  trying(cells: readonly TriedCell<unknown>[]): FormulaRevision<unknown> {
    return this.currentReading().trying(cells);
  }

  private read(): SheetReading {
    const { columns, reader } = this.source();
    return new SheetReading(this.rows(), columns, reader());
  }

  /** Not for the rows of the sheet: a sort would run again for a value that no cell of it reads. */
  private currentReading(): SheetReading {
    const first = this.reading();
    const last = this.later?.than === first ? this.later.reading : first;
    if (last.isCurrent()) {
      return last;
    }
    const reading = this.read();
    this.later = { than: first, reading };
    return reading;
  }
}
