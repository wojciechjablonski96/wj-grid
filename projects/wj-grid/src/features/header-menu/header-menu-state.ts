import { computed, signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { MenuStatus } from '../../core/contracts/menu-status';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import { isMenuKey } from './menu-key';
import type { MenuChoice, MenuCloseReason } from './wj-grid-header-menu';
import type { GridContext } from '../../grid/grid-context';

/**
 * The header menu (#265): which column has it open, and its items, which the contributors build
 * and run (ADR-0007).
 */
export class HeaderMenuState<T> implements MenuStatus, KeyHandler {
  /** The id of the column whose header menu is open, or null (#265, § 1). */
  readonly menuColumn = signal<string | null>(null);

  /**
   * The items of the open menu, one list per contributor, in menu order. None when its column
   * no longer has a menu, which closes it (an effect in WjGrid's constructor).
   */
  readonly menuItemsOf = computed<readonly (readonly MenuItem[])[]>(() => {
    const id = this.menuColumn();
    const column =
      id === null ? undefined : this.grid.columnModel.resolved().find((c) => c.id === id);
    return column && this.hasMenu(column.source)
      ? this.contributors.map((contributor) => contributor.menuItems(column))
      : [];
  });

  /** The accessible name of the open menu. */
  readonly menuLabel = computed(() => {
    const id = this.menuColumn();
    return id === null ? '' : this.grid.intl.texts().menuLabel(this.grid.columnModel.headerOf(id));
  });

  /**
   * @param contributors the parts of the grid that put items in the menu, in menu order.
   */
  constructor(
    private readonly grid: GridContext<T>,
    private readonly contributors: readonly MenuContributor<T>[],
  ) {}

  /** Alt+ArrowDown, Shift+F10 or ContextMenu on a header with a menu opens it (#265, § 3). */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.grid.focus.active();
    const header = active?.row === 0 ? this.grid.columnModel.resolved()[active.col] : undefined;
    if (!header || !this.hasMenu(header.source) || !isMenuKey(event)) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.openMenu(header.id);
    }
    return 'stop';
  }

  /**
   * A declared column, hidden or not, has a menu when a contributor offers it items (#262 D10):
   * it sorts, resizes or can be hidden, or it is the always-shown column and the chooser is
   * available. Pin and Move items alone never make a menu.
   */
  hasMenu(column: WjGridColumn<T>): boolean {
    return this.contributors.some((contributor) => contributor.offersItems(column));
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
    if (!column || !this.hasMenu(column.source)) {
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

  /** Runs a chosen item through its contributor: focus goes back to the header first (§ 6). */
  runMenuItem(columnId: string, { contributor, id }: MenuChoice): void {
    this.closeMenu(true);
    if (this.grid.columnModel.resolved().some((c) => c.id === columnId)) {
      this.contributors[contributor]?.runMenuItem(columnId, id);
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
