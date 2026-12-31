import { type WritableSignal, computed, signal } from '@angular/core';
import type { FilteringPort } from '../../core/contracts/filtering-port';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { filterText } from '../../core/logic/filter-text';
import { isPlainObject } from '../../core/logic/plain-object';
import { isSameFilter } from '../../core/logic/same-filter';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridColumnFilter, WjGridFilters } from '../../core/model/wj-grid-filter';
import { type FilterItemId, filterMenuItems } from './filter-menu-items';

/**
 * Filtering by the user: the only writer of the `filters` model after a user action, what it
 * announces, the filters in words, and the filter items of the header menu (#273). `RowModel` only
 * reads the model.
 */
export class GridFiltering<T> implements MenuContributor<T> {
  /** The filters that take effect, in words, by column id, in the order of the columns. */
  readonly words = computed<ReadonlyMap<string, string>>(() => {
    const { texts, locale } = this.port.intl;
    const words = new Map<string, string>();
    const filters = this.port.effectiveFilters();
    for (const { id, type } of this.port.columns()) {
      const filter = filters.get(id);
      if (filter) {
        words.set(id, filterText(filter, type ?? 'text', locale(), texts()));
      }
    }
    return words;
  });

  /** The filters in one sentence, for cards, which have no header; '' without any. */
  readonly sentence = computed(() => {
    const texts = this.port.intl.texts();
    const filters = [...this.words()].map(([id, words]) =>
      texts.filterSet(this.headerOf(id), words),
    );
    return filters.length > 0 ? texts.filteredBy(filters) : '';
  });

  private readonly clearCount = signal(0);
  /**
   * How many times the user cleared every filter: a field of the filter row that shows a value it
   * cannot read has no filter to change, and empties on this (#273, D13).
   */
  readonly clears = this.clearCount.asReadonly();

  constructor(
    private readonly filters: WritableSignal<WjGridFilters>,
    private readonly port: FilteringPort<T>,
  ) {}

  /**
   * Sets or removes (`null`) the filter of one column, leaving the others as they are, and
   * announces it with the rows left. A filter that would change nothing
   * is not written.
   */
  applyFilter(columnId: string, filter: WjGridColumnFilter | null): void {
    if (isSameFilter(this.port.effectiveFilters().get(columnId) ?? null, filter)) {
      return;
    }
    const others = this.entries().filter(([id]) => id !== columnId);
    this.write(Object.fromEntries(filter ? [...others, [columnId, filter]] : others), () => {
      const texts = this.port.intl.texts();
      const words = this.words().get(columnId);
      const header = this.headerOf(columnId);
      return words === undefined ? texts.filterRemoved(header) : texts.filterSet(header, words);
    });
  }

  /** Removes the filters of every column, not the one across columns (#787, D14). */
  clearAll(): void {
    this.clearCount.update((count) => count + 1);
    if (this.entries().length > 0) {
      this.write({}, () => {
        const { columnFiltersRemoved, filtersRemoved } = this.port.intl.texts();
        return this.port.isCombinedFiltered() ? columnFiltersRemoved : filtersRemoved;
      });
    }
  }

  offersItems(column: WjGridColumn<T>): boolean {
    return !!column.filterable;
  }

  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return filterMenuItems(column.source, this.words(), this.port.intl.texts());
  }

  runMenuItem(columnId: string, id: string): void {
    switch (id as FilterItemId) {
      case 'filter-open':
        this.port.openDialog(columnId);
        break;
      case 'filter-remove':
        this.applyFilter(columnId, null);
        break;
      case 'filter-clear':
        this.clearAll();
        break;
    }
  }

  /** A group cell does not filter. */
  offersGroupItems(): boolean {
    return false;
  }

  groupMenuItems(): readonly MenuItem[] {
    return [];
  }

  runGroupMenuItem(): void {
    // No group items.
  }

  /** The model's entries; an app may have bound what it read from storage, of any shape. */
  private entries(): [string, WjGridColumnFilter][] {
    const filters = this.filters();
    return isPlainObject(filters) ? Object.entries(filters) : [];
  }

  private write(filters: WjGridFilters, what: () => string): void {
    this.filters.set(filters);
    this.port.written();
    // Later: focus is on its way back from the menu or the dialog, and the rows are counted then.
    this.port.announcer.announceLater(() => {
      const rows = this.port.intl
        .texts()
        .filteredRows(this.port.rowCount(), this.port.totalCount());
      return `${what()}. ${rows}`;
    });
  }

  private headerOf(columnId: string): string {
    return this.port.columns().find((column) => column.id === columnId)?.header ?? columnId;
  }
}
