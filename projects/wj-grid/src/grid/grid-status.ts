import { type Signal, computed } from '@angular/core';
import type { MarkedCells, StatusPort } from '../core/contracts/status-port';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import { type MarkedCell, markedTotals } from '../core/logic/marked-totals';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { WjGridCellRange } from '../core/model/wj-grid-cell-range';
import type { RowModel } from './row-model';

/** What {@link GridStatus} reads of the grid. */
export interface GridStatusInputs<T> {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly rowModel: Pick<RowModel<T>, 'rowCount' | 'totalCount' | 'viewRows'>;
  /** Whether the number of rows is known: not on the first load, nor after a failure. */
  readonly isKnown: Signal<boolean>;
  /** A server did not say how many rows there are (#283). */
  readonly isCountUnknown: Signal<boolean>;
  readonly selectedRows: Signal<string | null>;
  readonly markedRange: Signal<WjGridCellRange<T> | null>;
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** The columns whose cells others cover in a row (#288). */
  coveredIn(row: T): ReadonlySet<string>;
}

/** The grid's side of `wj-grid-status-bar` (#292). */
export class GridStatus<T> implements StatusPort {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly selectedRows: Signal<string | null>;
  readonly rows = computed(() => (this.inputs.isKnown() ? this.rowsText() : null));

  readonly markedCells = computed<MarkedCells | null>(() => {
    const range = this.inputs.markedRange();
    return range && { totals: computed(() => markedTotals(this.cellsIn(range))) };
  });

  private boundBars = 0;

  constructor(private readonly inputs: GridStatusInputs<T>) {
    this.intl = inputs.intl;
    this.selectedRows = inputs.selectedRows;
  }

  bind(): () => void {
    this.boundBars++;
    let isBound = true;
    return () => {
      if (isBound) {
        isBound = false;
        this.boundBars--;
      }
    };
  }

  /** The sum of the marked cells, to say with their number; `null` when no bar shows it (D5). */
  sumText(): string | null {
    const numbers = this.boundBars > 0 ? this.markedCells()?.totals()?.numbers : null;
    const { texts, locale } = this.intl;
    return numbers ? texts().statusSum(new Intl.NumberFormat(locale()).format(numbers.sum)) : null;
  }

  private rowsText(): string {
    const { rowModel, isCountUnknown } = this.inputs;
    const texts = this.intl.texts();
    return isCountUnknown()
      ? texts.rowsLoaded(rowModel.viewRows().length, null)
      : texts.filteredRows(rowModel.rowCount(), rowModel.totalCount());
  }

  /** The cells that are there, as a copy takes them (#277). */
  private cellsIn({ rows, columnIds }: WjGridCellRange<T>): readonly MarkedCell[] {
    const marked = new Set(columnIds);
    const columns = this.inputs.resolved().filter(({ id }) => marked.has(id));
    return rows.flatMap((row) => {
      const covered = this.inputs.coveredIn(row);
      return columns
        .filter(({ id }) => !covered.has(id))
        .map((column) => ({ value: column.value(row), isWrong: column.isWrong(row) }));
    });
  }
}
