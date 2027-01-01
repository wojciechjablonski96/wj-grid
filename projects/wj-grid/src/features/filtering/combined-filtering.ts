import { type Signal, type WritableSignal, signal } from '@angular/core';
import type {
  CombinedFilterColumn,
  CombinedFilterPort,
  CombinedFilteringPort,
} from '../../core/contracts/combined-filter-port';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridIntl } from '../../core/angular/wj-grid-intl';
import { isPlainObject } from '../../core/logic/plain-object';
import type { WjGridCombinedFilter } from '../../core/model/wj-grid-combined-filter';

/**
 * The filter across columns written by the user: the only writer of the `combinedFilter` model
 * after a user action, and what `wj-grid-combined-filter` reads of the grid (#787, D13).
 */
export class CombinedFiltering implements CombinedFilterPort {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly columns: Signal<readonly CombinedFilterColumn[]>;
  readonly filter: Signal<WjGridCombinedFilter | null>;
  readonly effective: Signal<WjGridCombinedFilter | null>;
  readonly fold: Signal<(text: string) => string>;
  /** More than one control may be bound to the grid. */
  private readonly openDialogs = signal(0);

  constructor(
    private readonly combinedFilter: WritableSignal<WjGridCombinedFilter | null>,
    private readonly port: CombinedFilteringPort,
  ) {
    this.intl = port.intl;
    this.columns = port.columns;
    this.filter = port.filter;
    this.effective = port.effective;
    this.fold = port.fold;
  }

  /** The dialog of a control is open. */
  isOpen(): boolean {
    return this.openDialogs() > 0;
  }

  dialogOpens(): () => void {
    this.openDialogs.update((count) => count + 1);
    return () => this.openDialogs.update((count) => count - 1);
  }

  /** Only what changes the rows changes the page and is read out; the rest is stored. */
  apply(filter: WjGridCombinedFilter | null): void {
    this.port.act(() => {
      // The model as it is bound: "Remove" clears also one of which nothing is left.
      if (!isSameTree(filter, this.combinedFilter())) {
        this.write(filter);
      }
    });
  }

  private write(filter: WjGridCombinedFilter | null): void {
    const before = this.effective();
    this.combinedFilter.set(filter);
    this.port.stateWritten();
    // By identity: the signal keeps its value while the same takes effect.
    if (this.effective() !== before) {
      this.port.rowsChanged();
      this.port.announcer.announceLater(() => this.result());
    }
  }

  private result(): string {
    const texts = this.port.intl.texts();
    const what = this.effective() ? texts.combinedFilterSet : texts.combinedFilterRemoved;
    return `${what}. ${texts.filteredRows(this.port.rowCount(), this.port.totalCount())}`;
  }
}

/** What the filter across columns needs of a column. */
export function combinedFilterColumn<T>(column: WjGridColumn<T>): CombinedFilterColumn {
  const { id, header, type = 'text', filterable = false } = column;
  return { id, header, type, isFilterable: filterable };
}

/**
 * Whether what is bound is the same data as `own`. It goes only as deep as `own`: what the app
 * bound may be too deep to walk or to write as text.
 */
function isSameTree(own: unknown, bound: unknown): boolean {
  if (Array.isArray(own)) {
    return (
      Array.isArray(bound) &&
      own.length === bound.length &&
      own.every((item, index) => isSameTree(item, bound[index]))
    );
  }
  if (isPlainObject(own) && isPlainObject(bound)) {
    const keys = Object.keys(own);
    return (
      keys.length === Object.keys(bound).length &&
      keys.every((key) => Object.hasOwn(bound, key) && isSameTree(own[key], bound[key]))
    );
  }
  return Object.is(own, bound);
}
