import { computed, signal } from '@angular/core';
import { WjGridResolvedColumn } from '../resolve-column';
import { WjGridColumn } from '../wj-grid-column';
import { MenuItem, MenuItemId, menuItems } from './menu-item';
import { MenuCloseReason } from './wj-grid-header-menu';
import type { GridContext } from '../grid-context';

/**
 * The header menu (#265): which column has it open, its items, and the commands they run.
 */
export class HeaderMenuState<T> {
  /** The id of the column whose header menu is open, or null (#265, § 1). */
  readonly menuColumn = signal<string | null>(null);

  /** The items of the open menu; none closes it (an effect in WjGrid's constructor). */
  readonly menuItemsOf = computed(() => {
    const id = this.menuColumn();
    const column = id === null ? undefined : this.grid.resolved().find((c) => c.id === id);
    return column ? this.itemsOf(column) : [];
  });

  /**
   * The whole sort in words, at the start of the menu's sort group (D14): the sentence a sort
   * from the header announces, so keys on hidden columns are named too.
   */
  readonly menuCaption = computed(() =>
    this.menuColumn() === null ? '' : this.grid.sortSentence(),
  );

  /** The accessible name of the open menu. */
  readonly menuLabel = computed(() => {
    const id = this.menuColumn();
    return id === null ? '' : this.grid.intl.texts().menuLabel(this.grid.headerOf(id));
  });

  constructor(private readonly grid: GridContext<T>) {}

  /** A header has a menu when it has items (#262 D10). */
  hasMenu(column: WjGridResolvedColumn<T>): boolean {
    return this.columnHasMenu(column.source);
  }

  /**
   * The column sorts, resizes or can be hidden; or it is the always-shown column and the chooser
   * is available, so Columns… stays reachable once every other column is hidden (D10).
   */
  columnHasMenu(column: WjGridColumn<T>): boolean {
    return (
      !!(column.sortable || column.resizable) ||
      this.canHide(column) ||
      (column.id === this.grid.alwaysShown() && this.grid.chooserAvailable())
    );
  }

  /** The user can hide this column: it is `hideable` and not the always-shown column (D4). */
  canHide(column: WjGridColumn<T>): boolean {
    return !!column.hideable && column.id !== this.grid.alwaysShown();
  }

  private itemsOf(column: WjGridResolvedColumn<T>): MenuItem[] {
    return menuItems(
      column.source,
      {
        columns: this.grid.columns(),
        widths: this.grid.widths(),
        sort: this.grid.sortState(),
        chooser: this.grid.chooserAvailable() && this.columnHasMenu(column.source),
        hideable: this.canHide(column.source),
        reorder: this.grid.reorderColumns(),
        shownCount: this.grid.resolved().length,
      },
      this.grid.intl.texts(),
    );
  }

  /**
   * Opens a header's menu, or closes it when it is open (the glyph toggles). The header becomes
   * the active cell, so focus comes back to it. Never in resize mode or during a press.
   */
  openMenu(columnId: string): void {
    if (this.menuColumn() === columnId) {
      this.closeMenu(true);
      return;
    }
    if (this.grid.gesture().kind !== 'idle' || this.grid.chooser.chooserOpen()) {
      return;
    }
    const index = this.grid.resolved().findIndex((c) => c.id === columnId);
    const column = this.grid.resolved()[index];
    if (!column || this.itemsOf(column).length === 0) {
      return;
    }
    this.grid.cellTooltip.hideTooltip();
    const active = this.grid.active();
    if (active?.row !== 0 || active.col !== index) {
      this.grid.active.set(this.grid.activeAt({ row: 0, col: index }));
    }
    this.menuColumn.set(columnId);
  }

  /**
   * Closes the open menu (§ 1, rule 3). Only when focus is in the menu does it move: to the
   * header with `focusHeader`, or to the active cell when the header is gone. Runs before the
   * menu is removed, so focus never falls to the body.
   */
  closeMenu(focusHeader: boolean): void {
    const id = this.menuColumn();
    if (id === null) {
      return;
    }
    const menu = this.grid.menuElement()?.nativeElement as HTMLElement | undefined;
    if (focusHeader && menu?.contains(this.grid.host.ownerDocument.activeElement)) {
      const header = this.grid.headerCellOf(id);
      if (header) {
        header.focus({ preventScroll: true });
      } else {
        // The effect after the render focuses the active cell.
        this.grid.hasFocus = true;
      }
    }
    this.menuColumn.set(null);
  }

  onMenuClosed(reason: MenuCloseReason): void {
    this.closeMenu(reason !== 'outside');
  }

  /** Runs a chosen item: focus goes back to the header first (§ 6). */
  runMenuCommand(columnId: string, item: MenuItemId): void {
    this.closeMenu(true);
    const column = this.grid.resolved().find((c) => c.id === columnId);
    if (!column) {
      return;
    }
    switch (item) {
      case 'sort-asc':
        this.grid.sortFromMenu(columnId, 'asc');
        break;
      case 'sort-desc':
        this.grid.sortFromMenu(columnId, 'desc');
        break;
      case 'sort-add':
        this.grid.sortFromMenu(columnId, 'add');
        break;
      case 'sort-remove':
        this.grid.sortFromMenu(columnId, 'remove');
        break;
      case 'resize':
        this.grid.resizing.enterResizeMode(column, this.grid.resizing.currentWidth(column), true);
        break;
      case 'fit':
        this.grid.resizing.fitColumn(column, this.grid.resizing.currentWidth(column), true);
        break;
      case 'reset-width':
        this.grid.resizing.resetWidth(column, true);
        break;
      case 'reset-all-widths':
        this.grid.resizing.resetAllWidths();
        break;
      case 'move':
        this.grid.moving.enterMoveMode(columnId);
        break;
      case 'hide':
        this.grid.chooser.hideFromMenu(columnId);
        break;
      case 'columns':
        this.grid.chooser.openChooser({ columnId });
        break;
    }
  }

  /** The header the open menu is placed under, looked up when the menu needs it. */
  menuAnchor(columnId: string): () => HTMLElement | null {
    return () => this.grid.headerCellOf(columnId);
  }

  /**
   * Shift+F10 also fires `contextmenu` in some browsers: the browser's menu must not open over
   * the grid's. A right-click elsewhere keeps the browser's menu.
   */
  onContextMenu(event: MouseEvent): void {
    if (this.menuColumn() !== null || this.grid.chooser.chooserOpen()) {
      event.preventDefault();
    }
  }
}
