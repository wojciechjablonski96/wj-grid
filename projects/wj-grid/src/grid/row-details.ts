import { Signal, computed } from '@angular/core';
import { type DataItem, isAppRow } from '../core/logic/group-rows';

/** What {@link RowDetails} reads. */
export interface RowDetailsInputs<T> {
  /** The app gives a template and `rowId`, and the rows are no tree (#287, D1). */
  readonly isOn: Signal<boolean>;
  /** The rows of the page, in displayed order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly keys: Signal<readonly unknown[]>;
  readonly openRowDetails: Signal<Readonly<Record<string, boolean>>>;
  readonly hasRowDetail: Signal<((row: T) => boolean) | undefined>;
  readonly rowKey: (row: T) => unknown;
}

const NONE: readonly number[] = [];

/**
 * Which rows have a detail, and which of those shown have it open (#287, D2). A detail is a part of
 * its row: the rows, their indexes and their counts do not know of it.
 */
export class RowDetails<T> {
  readonly isOn: Signal<boolean>;

  /** The indexes of the rows with an open detail, from the first. */
  private readonly openIndexes = computed(() => {
    const open = this.inputs.openRowDetails();
    if (!this.isOn() || !Object.values(open).includes(true)) {
      return NONE;
    }
    return this.inputs
      .items()
      .flatMap((item, index) => (isAppRow(item) && this.isOpen(item) ? [index] : []));
  });

  /** The keys of those rows; the same set while the same rows are open. */
  readonly openKeys = computed<ReadonlySet<unknown>>(
    () => {
      const keys = this.inputs.keys();
      return new Set(this.openIndexes().map((index) => keys[index]));
    },
    { equal: isSameSet },
  );

  private readonly openSet = computed(() => new Set(this.openIndexes()));

  /** How many details are open on the page. */
  readonly count = computed(() => this.openIndexes().length);

  constructor(private readonly inputs: RowDetailsInputs<T>) {
    this.isOn = inputs.isOn;
  }

  /** Whether a row of the app has a detail, open or not. */
  hasDetail(row: T): boolean {
    return this.isOn() && (this.inputs.hasRowDetail()?.(row) ?? true);
  }

  isOpen(row: T): boolean {
    const key = String(this.inputs.rowKey(row));
    return this.inputs.openRowDetails()[key] === true && this.hasDetail(row);
  }

  /** Whether the row at an index has its detail open. */
  isOpenAt(index: number): boolean {
    return this.openSet().has(index);
  }

  /** How many details are open above a row (D6): asked for each drawn row, so by halves. */
  countAbove(index: number): number {
    const open = this.openIndexes();
    let low = 0;
    let high = open.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (open[middle] < index) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    return low;
  }
}

function isSameSet(a: ReadonlySet<unknown>, b: ReadonlySet<unknown>): boolean {
  return a.size === b.size && [...a].every((key) => b.has(key));
}
