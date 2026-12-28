import type { WritableSignal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { SortingPort } from '../../core/contracts/sorting-port';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { hasCtrlMetaOrAlt } from '../../core/logic/key-modifiers';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import {
  WjGridSortCommand,
  WjGridSortKey,
  applySortAction,
  applySortChoice,
  applySortCommand,
  limitSortKeys,
} from '../../core/model/wj-grid-sort';
import { SortItemId, sortMenuItems } from './sort-menu-items';

/**
 * Sorting: from a header (Enter or a click), from the header menu's sort items, from the sort
 * control of the cards, and the sort in words. It owns the `sort` model; `RowModel` only reads it.
 */
export class GridSorting<T> implements KeyHandler, MenuContributor<T> {
  constructor(
    private readonly sort: WritableSignal<readonly WjGridSortKey[]>,
    private readonly port: SortingPort<T>,
  ) {}

  /**
   * Enter on a sortable header sorts, from the active cell (it may be ahead of DOM focus); Shift
   * adds a key. A held Enter sorts once.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.port.focus.active();
    const header =
      active?.kind === 'cell' && active.row === 0
        ? this.port.columnModel.resolved()[active.column]
        : undefined;
    if (hasCtrlMetaOrAlt(event) || event.key !== 'Enter' || !header?.source.sortable) {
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
    const most = this.port.maxSortKeys();
    const state = this.port.sortState();
    // With one key, Shift sorts by the column alone.
    const isAdded = additive && most > 1;
    const isFull = state.size >= most && !state.has(columnId);
    if (!isAdded || !isFull) {
      this.sort.set(applySortAction(this.keptSort(), columnId, isAdded, this.isSortable));
      this.port.written?.();
    }
    this.port.announcer.announce(this.sortSentence());
  }

  /**
   * Applies a sort item of the header menu and announces the result after focus is
   * back on the header, as a sort from the header would. A checked radio changes nothing and
   * announces nothing.
   */
  sortFromMenu(columnId: string, command: WjGridSortCommand): void {
    if (
      (command === 'asc' || command === 'desc') &&
      this.port.sortState().get(columnId)?.direction === command
    ) {
      return;
    }
    this.sort.set(applySortCommand(this.keptSort(), columnId, command, this.isSortable));
    this.port.written?.();
    this.port.announcer.announceLater(() => this.sortSentence());
  }

  /** Sorts by one key only, or by none, from the control of the cards, and announces it (#606). */
  sortBy(key: WjGridSortKey | null): void {
    this.sort.set(applySortChoice(this.sort(), key, this.isSortable));
    this.port.written?.();
    this.port.announcer.announce(this.sortSentence());
  }

  offersItems(column: WjGridColumn<T>): boolean {
    return !!column.sortable;
  }

  /** The sort caption, the direction radios, and Add to or Remove from sort. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return sortMenuItems(
      column.source,
      this.port.sortState(),
      this.port.maxSortKeys(),
      this.sortSentence(),
      this.port.intl.texts(),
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

  private readonly isSortable = (columnId: string): boolean =>
    this.port.columnModel.sortableIds().has(columnId);

  /** Without the keys that are too many: they would take effect once another one goes. */
  private keptSort(): readonly WjGridSortKey[] {
    return limitSortKeys(this.sort(), this.port.maxSortKeys(), this.isSortable);
  }

  /** The effective sort in words: `sortedBy` its keys, or `notSorted`. */
  sortSentence(): string {
    const texts = this.port.intl.texts();
    const keys = this.port.sortKeys().map((key) => ({
      header: this.port.columnModel.headerOf(key.columnId),
      direction: key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
    }));
    return keys.length > 0 ? texts.sortedBy(keys) : texts.notSorted;
  }

  /** A group cell does not sort: no group items (#449, D3). */
  offersGroupItems(): boolean {
    return false;
  }

  groupMenuItems(): readonly MenuItem[] {
    return [];
  }

  runGroupMenuItem(): void {
    // No group items.
  }
}
