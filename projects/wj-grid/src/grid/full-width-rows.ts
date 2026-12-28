import { type Signal, computed } from '@angular/core';
import { type DataItem, isAppRow } from '../core/logic/group-rows';

/** What {@link FullWidthRows} reads. */
export interface FullWidthRowsInputs<T> {
  /** The `isFullWidthRow` input. */
  readonly isFullWidthRow: Signal<((row: T) => boolean) | undefined>;
  /** The app gives a `wjGridFullWidthRow` template. */
  readonly hasTemplate: Signal<boolean>;
  readonly isTree: Signal<boolean>;
  /** Every row of the app, whatever the filters. */
  readonly source: Signal<readonly T[]>;
  readonly rowKey: (row: T) => unknown;
}

const NO_KEYS: ReadonlySet<unknown> = new Set();

/**
 * The data rows that are one cell as wide as the grid (#288, D9, D10). They are rows of the app, but
 * they have no cells to read or write and are never selected. Pinned rows are not asked for.
 */
export class FullWidthRows<T> {
  /** Why the input does nothing, for the dev warning; `null` when it works or is not used. */
  readonly problem = computed<'template' | 'tree' | null>(() => {
    if (!this.inputs.isFullWidthRow()) {
      return null;
    }
    if (!this.inputs.hasTemplate()) {
      return 'template';
    }
    return this.inputs.isTree() ? 'tree' : null;
  });

  private readonly test = computed(() =>
    this.problem() === null ? this.inputs.isFullWidthRow() : undefined,
  );

  /** The keys of those rows, on every page; read only on demand. */
  private readonly keys = computed<ReadonlySet<unknown>>(() => {
    const test = this.test();
    return test ? new Set(this.inputs.source().filter(test).map(this.inputs.rowKey)) : NO_KEYS;
  });

  constructor(private readonly inputs: FullWidthRowsInputs<T>) {}

  isFullWidth(row: T): boolean {
    return this.test()?.(row) ?? false;
  }

  hasKey(key: unknown): boolean {
    return this.keys().has(key);
  }

  /** The keys of rows that can be selected. */
  withoutThem(keys: readonly unknown[]): readonly unknown[] {
    return this.keys().size === 0 ? keys : keys.filter((key) => !this.hasKey(key));
  }

  /** The displayed rows that are rows of the app with a cell for each column. */
  rowsWithCells(items: readonly DataItem<T>[]): readonly T[] {
    return items.filter((item) => this.hasCells(item));
  }

  /** Whether a displayed row is a row of the app with a cell for each column. */
  hasCells(item: DataItem<T>): item is T {
    return isAppRow(item) && !this.isFullWidth(item);
  }
}
