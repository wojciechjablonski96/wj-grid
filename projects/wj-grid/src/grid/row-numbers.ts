import { type Signal, computed } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { RemotePort } from '../core/contracts/remote-port';
import { type NumberedTree, numberWidth, rowNumbers } from '../core/logic/row-numbers';
import type { FormulaPlaces } from './formula-places';
import type { RowModel } from './row-model';

/** What {@link RowNumbers} reads of the grid. */
export interface RowNumbersInputs<T> {
  readonly rowModel: Pick<
    RowModel<T>,
    'firstIndex' | 'hasLevels' | 'hasTopEntries' | 'items' | 'rowCount' | 'shownItems' | 'treeRows'
  >;
  readonly rowKey: (row: T) => unknown;
  readonly remote: Signal<Pick<RemotePort, 'answered'> | null>;
  /** Where formulas name the rows by their numbers (#887, D5). */
  readonly sheet: Pick<FormulaPlaces, 'addressOf' | 'hasAddresses' | 'lastAddress'>;
  readonly intl: Pick<WjGridIntl, 'locale'>;
}

/** Rows in groups only: none is there for another one, or hides one. */
const NO_TREE: NumberedTree<unknown> = { isContext: () => false, countUnder: () => 0 };

/**
 * The numbers of the rows (#883), for the columns with `rowNumber`: without one nothing here is
 * read, so nothing is computed. With formulas they are the addresses of the sheet, which stay with
 * their rows; written as in a formula, without a sign for thousands.
 */
export class RowNumbers<T> {
  /** The width of a column of numbers, in rem: that of the largest, whatever page is shown. */
  readonly width = computed(() =>
    numberWidth(
      this.inputs.sheet.hasAddresses()
        ? String(this.inputs.sheet.lastAddress())
        : this.format().format(Math.max(this.inputs.rowModel.rowCount(), this.last())),
    ),
  );

  private readonly format = computed(() => new Intl.NumberFormat(this.inputs.intl.locale()));

  /** The numbers of rows in groups or in a tree, on all the pages; the others have their place. */
  private readonly inLevels = computed(() => {
    const { hasLevels, shownItems, treeRows } = this.inputs.rowModel;
    if (!hasLevels()) {
      return null;
    }
    const { rowKey } = this.inputs;
    if (!treeRows.isOn()) {
      return rowNumbers(shownItems(), NO_TREE);
    }
    const under = treeRows.countsUnder();
    return rowNumbers(shownItems(), {
      isContext: (row) => treeRows.isContext(rowKey(row)),
      countUnder: (row) => {
        const key = rowKey(row);
        return treeRows.isOpen(key) ? 0 : (under.get(key) ?? 0);
      },
    });
  });

  /** How many rows are before the first one shown: of a server, on the pages before its answer. */
  private readonly before = computed(() => {
    const remote = this.inputs.remote();
    if (remote === null) {
      return this.inputs.rowModel.firstIndex();
    }
    const answered = remote.answered();
    return answered ? answered.page * answered.size : 0;
  });

  /** The largest number known here. */
  private readonly last = computed(
    () => this.inLevels()?.last ?? this.before() + this.inputs.rowModel.items().length,
  );

  constructor(private readonly inputs: RowNumbersInputs<T>) {}

  /**
   * The number of a row, as the grid's language writes it; `''` without one. `index` is its place
   * among the data rows, `null` for a pinned one, which has only an address.
   */
  textOf(row: T, index: number | null): string {
    if (this.inputs.sheet.hasAddresses()) {
      return String(this.inputs.sheet.addressOf(row) ?? '');
    }
    const number = index === null ? null : this.numberAt(index);
    return number === null ? '' : this.format().format(number);
  }

  private numberAt(index: number): number | null {
    const { rowModel } = this.inputs;
    const inLevels = this.inLevels();
    if (inLevels === null) {
      return this.before() + index + 1;
    }
    // How many rows are in the groups, or under the rows, of the pages before a server does not say.
    const isUnknown = rowModel.hasTopEntries() && this.before() > 0;
    return isUnknown ? null : (inLevels.numbers[rowModel.firstIndex() + index] ?? null);
  }
}
