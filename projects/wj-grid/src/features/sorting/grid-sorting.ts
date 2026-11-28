import type { Signal, WritableSignal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridIntl } from '../../core/i18n/wj-grid-intl';
import type { ActiveCell } from '../../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import {
  WjGridSortCommand,
  WjGridSortDirection,
  WjGridSortKey,
  applySortAction,
  applySortCommand,
} from '../../core/model/wj-grid-sort';
import type { GridAnnouncer } from '../../core/services/grid-announcer';
import { SortItemId, sortMenuItems } from './sort-menu-items';

/** What {@link GridSorting} reads and calls; the `sort` model is a separate argument. */
export interface SortingDeps<T> {
  /** The shown columns, by position. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly sortableIds: Signal<ReadonlySet<string>>;
  readonly headerOf: (columnId: string) => string;
  /** The keys that take effect. */
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly sortState: Signal<
    ReadonlyMap<string, { direction: WjGridSortDirection; position: number }>
  >;
  readonly intl: WjGridIntl;
  readonly announcer: GridAnnouncer;
  readonly active: Signal<ActiveCell | null>;
}

/**
 * Sorting (#260): from a header (Enter or a click), from the header menu's sort items (#265,
 * § 6), and the sort in words. It owns the `sort` model; `RowModel` only reads it.
 */
export class GridSorting<T> implements KeyHandler, MenuContributor<T> {
  constructor(
    private readonly sort: WritableSignal<readonly WjGridSortKey[]>,
    private readonly deps: SortingDeps<T>,
  ) {}

  /**
   * Enter on a sortable header sorts, from the active cell (it may be ahead of DOM focus); Shift
   * adds a key. A held Enter sorts once (#260, § 4).
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.deps.active();
    const header = active?.row === 0 ? this.deps.resolved()[active.col] : undefined;
    const noCommand = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!noCommand || event.key !== 'Enter' || !header?.source.sortable) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.sortFromHeader(header.id, event.shiftKey);
    }
    return 'stop';
  }

  /** Applies a header action to the sort and announces the result. */
  sortFromHeader(columnId: string, additive: boolean): void {
    const sortable = this.deps.sortableIds();
    this.sort.set(applySortAction(this.sort(), columnId, additive, (id) => sortable.has(id)));
    this.deps.announcer.announce(this.sortSentence());
  }

  /**
   * Applies a sort item of the header menu (#265, § 6) and announces the result after focus is
   * back on the header, as a sort from the header would. A checked radio changes nothing and
   * announces nothing.
   */
  sortFromMenu(columnId: string, command: WjGridSortCommand): void {
    if (
      (command === 'asc' || command === 'desc') &&
      this.deps.sortState().get(columnId)?.direction === command
    ) {
      return;
    }
    const sortable = this.deps.sortableIds();
    this.sort.set(applySortCommand(this.sort(), columnId, command, (id) => sortable.has(id)));
    this.deps.announcer.announceLater(() => this.sortSentence());
  }

  offersItems(column: WjGridColumn<T>): boolean {
    return !!column.sortable;
  }

  /** The sort caption, the direction radios, and Add to or Remove from sort (#265, § 2, D14). */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return sortMenuItems(
      column.source,
      this.deps.sortState(),
      this.sortSentence(),
      this.deps.intl.texts(),
    );
  }

  runMenuItem(columnId: string, id: string): void {
    switch (id as SortItemId) {
      case 'sort-asc':
        this.sortFromMenu(columnId, 'asc');
        break;
      case 'sort-desc':
        this.sortFromMenu(columnId, 'desc');
        break;
      case 'sort-add':
        this.sortFromMenu(columnId, 'add');
        break;
      case 'sort-remove':
        this.sortFromMenu(columnId, 'remove');
        break;
    }
  }

  /** The effective sort in words: `sortedBy` its keys, or `notSorted`. */
  sortSentence(): string {
    const texts = this.deps.intl.texts();
    const keys = this.deps.sortKeys().map((key) => ({
      header: this.deps.headerOf(key.columnId),
      direction: key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
    }));
    return keys.length > 0 ? texts.sortedBy(keys) : texts.notSorted;
  }
}
