import { type WritableSignal, computed } from '@angular/core';
import type { FilteringPort } from '../../core/contracts/filtering-port';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { isPlainObject } from '../../core/logic/plain-object';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import type { WjGridColumnFilter, WjGridFilters } from '../../core/model/wj-grid-filter';
import { type FilterItemId, filterMenuItems } from './filter-menu-items';
import { filterText } from './filter-text';

/** Whether two filters ask the same, however they are written. */
function isSameFilter(a: WjGridColumnFilter | null, b: WjGridColumnFilter | null): boolean {
  return JSON.stringify(asked(a)) === JSON.stringify(asked(b));
}

function asked(filter: WjGridColumnFilter | null): unknown {
  if (!filter?.conditions) {
    return filter?.values ?? null;
  }
  const conditions = filter.conditions.map((condition) => [
    condition.operator,
    'value' in condition ? condition.value : null,
    'to' in condition ? condition.to : null,
  ]);
  return { conditions, join: filter.join ?? 'and' };
}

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

  /** Removes the filters of every column. */
  clearAll(): void {
    if (this.entries().length > 0) {
      this.write({}, () => this.port.intl.texts().filtersRemoved);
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
