import { computed, signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { MenuStatus } from '../../core/contracts/menu-status';
import { canHide } from '../../core/logic/can-hide';
import { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { PinSide, wouldPause } from '../../core/logic/pin-layout';
import { WjGridColumn, WjGridPin } from '../../core/model/wj-grid-column';
import { MenuItem, MenuItemId, MenuPinState, menuItems } from './menu-item';
import { isMenuKey } from './menu-key';
import { MenuCloseReason } from './wj-grid-header-menu';
import type { GridContext } from '../../grid/grid-context';

/**
 * The header menu (#265): which column has it open, its items, and the commands they run.
 */
export class HeaderMenuState<T> implements MenuStatus, KeyHandler {
  /** The id of the column whose header menu is open, or null (#265, § 1). */
  readonly menuColumn = signal<string | null>(null);

  /** The items of the open menu; none closes it (an effect in WjGrid's constructor). */
  readonly menuItemsOf = computed(() => {
    const id = this.menuColumn();
    const column =
      id === null ? undefined : this.grid.columnModel.resolved().find((c) => c.id === id);
    return column ? this.itemsOf(column) : [];
  });

  /**
   * The whole sort in words, at the start of the menu's sort group (D14): the sentence a sort
   * from the header announces, so keys on hidden columns are named too.
   */
  readonly menuCaption = computed(() =>
    this.menuColumn() === null ? '' : this.grid.sorting.sortSentence(),
  );

  /** The accessible name of the open menu. */
  readonly menuLabel = computed(() => {
    const id = this.menuColumn();
    return id === null ? '' : this.grid.intl.texts().menuLabel(this.grid.columnModel.headerOf(id));
  });

  constructor(private readonly grid: GridContext<T>) {}

  /** Alt+ArrowDown, Shift+F10 or ContextMenu on a header with a menu opens it (#265, § 3). */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.grid.focus.active();
    const header = active?.row === 0 ? this.grid.columnModel.resolved()[active.col] : undefined;
    if (!header || !this.hasMenu(header) || !isMenuKey(event)) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.openMenu(header.id);
    }
    return 'stop';
  }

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
      canHide(column, this.grid.columnModel.alwaysShown()) ||
      (column.id === this.grid.columnModel.alwaysShown() &&
        this.grid.columnModel.chooserAvailable())
    );
  }

  private itemsOf(column: WjGridResolvedColumn<T>): MenuItem[] {
    return menuItems(
      column.source,
      {
        columns: this.grid.columns(),
        widths: this.grid.columnModel.widths(),
        sort: this.grid.rowModel.sortState(),
        chooser: this.grid.columnModel.chooserAvailable() && this.columnHasMenu(column.source),
        hideable: canHide(column.source, this.grid.columnModel.alwaysShown()),
        reorder: this.grid.reorderColumns(),
        shownCount: this.grid.columnModel.resolved().length,
        pin: this.pinStateOf(column.id),
      },
      this.grid.intl.texts(),
    );
  }

  /** The pin items' state (#263, § 9): null without `pinColumns` (D2). */
  private pinStateOf(columnId: string): MenuPinState | null {
    if (!this.grid.pinColumns()) {
      return null;
    }
    const sides = this.grid.columnModel.chosenSides();
    const side = sides.get(columnId) ?? 'none';
    const shown = this.grid.columnModel
      .resolved()
      .map((c) => ({ id: c.id, width: this.grid.columnModel.pinnedWidth(c) }));
    const width = this.grid.columnModel.widthRem();
    const canPin = (pin: PinSide): boolean =>
      side === pin || !wouldPause(shown, sides, width, columnId, pin);
    return {
      side,
      paused: side !== 'none' && !this.grid.columnModel.pinLayout().side.has(columnId),
      canPin: { start: canPin('start'), end: canPin('end') },
      rtl: this.grid.isRtl(),
    };
  }

  /**
   * Pins or unpins a column from the menu (#263 D7, D14): one `pinning` write, focus stays on
   * the column's header, which is revealed where it lands, and the change is announced. The
   * checked side does nothing.
   */
  private pinFromMenu(columnId: string, pin: WjGridPin): void {
    if ((this.grid.columnModel.chosenSides().get(columnId) ?? 'none') === pin) {
      return;
    }
    this.grid.columnModel.pin(columnId, pin);
    const col = this.grid.columnModel.resolved().findIndex((c) => c.id === columnId);
    if (col >= 0) {
      this.grid.focus.activate({ row: 0, col }, { reveal: 'nearest' });
    }
    const texts = this.grid.intl.texts();
    const header = this.grid.columnModel.headerOf(columnId);
    const left = (pin === 'start') !== this.grid.isRtl();
    this.grid.announcer.announceLater(() =>
      pin === 'none'
        ? texts.columnUnpinned(header)
        : left
          ? texts.columnPinnedLeft(header)
          : texts.columnPinnedRight(header),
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
    if (this.grid.gestures.busy() || this.grid.chooser.chooserOpen()) {
      return;
    }
    const index = this.grid.columnModel.resolved().findIndex((c) => c.id === columnId);
    const column = this.grid.columnModel.resolved()[index];
    if (!column || this.itemsOf(column).length === 0) {
      return;
    }
    this.grid.cellTooltip.hideTooltip();
    const active = this.grid.focus.active();
    if (active?.row !== 0 || active.col !== index) {
      this.grid.focus.activate({ row: 0, col: index });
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
        this.grid.focus.reclaim();
      }
    }
    this.menuColumn.set(null);
  }

  isOpen(): boolean {
    return this.menuColumn() !== null;
  }

  close(): void {
    this.closeMenu(false);
  }

  onMenuClosed(reason: MenuCloseReason): void {
    this.closeMenu(reason !== 'outside');
  }

  /** Runs a chosen item: focus goes back to the header first (§ 6). */
  runMenuCommand(columnId: string, item: MenuItemId): void {
    this.closeMenu(true);
    const column = this.grid.columnModel.resolved().find((c) => c.id === columnId);
    if (!column) {
      return;
    }
    switch (item) {
      case 'sort-asc':
        this.grid.sorting.sortFromMenu(columnId, 'asc');
        break;
      case 'sort-desc':
        this.grid.sorting.sortFromMenu(columnId, 'desc');
        break;
      case 'sort-add':
        this.grid.sorting.sortFromMenu(columnId, 'add');
        break;
      case 'sort-remove':
        this.grid.sorting.sortFromMenu(columnId, 'remove');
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
      case 'pin-left':
        this.pinFromMenu(columnId, this.grid.isRtl() ? 'end' : 'start');
        break;
      case 'pin-right':
        this.pinFromMenu(columnId, this.grid.isRtl() ? 'start' : 'end');
        break;
      case 'unpin':
        this.pinFromMenu(columnId, 'none');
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
