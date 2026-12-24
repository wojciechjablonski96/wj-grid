import { Signal, computed } from '@angular/core';
import type { SortControlPort } from '../core/contracts/sort-control-port';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridLayout } from '../core/model/wj-grid-card';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';
import type { GridFocus } from '../features/focus/grid-focus';
import type { GridSorting } from '../features/sorting/grid-sorting';
import type { ColumnModel } from './column-model';

/** What {@link GridSortControl} reads of the grid and calls. */
export interface GridSortControlInputs<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly layout: Signal<WjGridLayout>;
  readonly columnModel: Pick<ColumnModel<T>, 'cardColumns'>;
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly sorting: Pick<GridSorting<unknown>, 'sortBy' | 'sortSentence'>;
  readonly focus: Pick<GridFocus<unknown>, 'focusActiveCell'>;
}

/** The grid's side of `wj-grid-sort-control` (#606): cards have no header to sort from. */
export class GridSortControl<T> implements SortControlPort {
  readonly columns = computed(() =>
    this.inputs.columnModel
      .cardColumns()
      .filter((column) => column.source.sortable)
      .map(({ id, source }) => ({ id, header: source.header })),
  );
  readonly isShown = computed(() => this.inputs.layout() === 'cards' && this.columns().length > 0);
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly intl: Pick<WjGridIntl, 'texts'>;

  constructor(private readonly inputs: GridSortControlInputs<T>) {
    this.sortKeys = inputs.sortKeys;
    this.intl = inputs.intl;
  }

  sortSentence(): string {
    return this.inputs.sorting.sortSentence();
  }

  sortBy(key: WjGridSortKey | null): void {
    this.inputs.sorting.sortBy(key);
  }

  focusGrid(): void {
    this.inputs.focus.focusActiveCell();
  }
}
