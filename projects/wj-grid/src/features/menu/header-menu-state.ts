import { computed, signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { MenuStatus } from '../../core/contracts/menu-status';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import { fragmentKeyOf } from '../../core/logic/group-navigation';
import { HeaderTarget, identityOf, sameTarget } from '../../core/logic/header-target';
import type { Box } from '../../core/logic/placement';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { isMenuKey } from './menu-key';
import { menuFragmentOf } from './menu-fragment';
import type { MenuAnchor, MenuChoice, MenuCloseReason } from './wj-grid-menu';
import type { HeaderMenuPort } from '../../core/contracts/header-menu-port';

/**
 * The header menu: which header cell has it open, a column's or a group fragment's (#449), and
 * its items, which the contributors build and run (ADR-0007).
 */
export class HeaderMenuState<T> implements MenuStatus, KeyHandler {
  /** The header cell whose menu is open, or null. */
  readonly menuTarget = signal<HeaderTarget | null>(null);

  /** The column whose menu is open, or null; its glyph stays pressed (#855). */
  readonly openColumnId = computed(() => {
    const target = this.menuTarget();
    return target?.kind === 'column' ? target.columnId : null;
  });

  /** The key of the group fragment whose menu is open, or null. */
  readonly openGroupKey = computed(() => {
    const target = this.menuTarget();
    return target?.kind === 'group' ? target.key : null;
  });

  /** Where a right click or a long press opened it; `null` under the header. */
  private point: Box | null = null;

  /**
   * The items of the open menu, one list per contributor, in menu order. None when its column
   * is no longer shown or has no menu, or its fragment left the header plan (#449, D10), which
   * closes it (an effect in WjGrid's constructor).
   */
  readonly menuItemsOf = computed<readonly (readonly MenuItem[])[]>(() => {
    const target = this.menuTarget();
    if (target?.kind === 'group') {
      const fragment = this.fragmentOf(target.key);
      return fragment && this.hasGroupMenu(fragment)
        ? this.contributors.map((contributor) => contributor.groupMenuItems(fragment))
        : [];
    }
    const column = target === null ? undefined : this.columnOf(target.columnId);
    return column && this.hasMenu(column.source)
      ? this.contributors.map((contributor) => contributor.menuItems(column))
      : [];
  });

  /**
   * The ids of the columns the open menu acts on: its column, or every column of its group
   * fragment; none with no menu open. A data row keeps them, so Fit finds their cells (#267, D4).
   */
  readonly menuColumnIds = computed<readonly string[]>(() => {
    const target = this.menuTarget();
    if (target === null) {
      return [];
    }
    if (target.kind === 'column') {
      return [target.columnId];
    }
    return this.fragmentOf(target.key)?.columns.map((column) => column.id) ?? [];
  });

  /** How many times a menu was opened. */
  private opened = 0;

  /**
   * Another one each time: a second right click may close the menu and open it on the same header
   * before anything is drawn, and it is then placed anew.
   */
  readonly menuIdentity = computed(() => {
    const target = this.menuTarget();
    return target === null ? '' : `${identityOf(target)}#${this.opened}`;
  });

  /** The accessible name of the open menu. */
  readonly menuLabel = computed(() => {
    const target = this.menuTarget();
    const texts = this.port.intl.texts();
    if (target === null) {
      return '';
    }
    if (target.kind === 'group') {
      return texts.groupMenuLabel(this.fragmentOf(target.key)?.header ?? '');
    }
    return texts.menuLabel(this.port.columnModel.headerOf(target.columnId));
  });

  /**
   * @param contributors the parts of the grid that put items in the menu, in menu order.
   */
  constructor(
    private readonly port: HeaderMenuPort<T>,
    private readonly contributors: readonly MenuContributor<T>[],
  ) {}

  /**
   * Alt+ArrowDown, Shift+F10 or ContextMenu on a header or a group cell with a menu opens it.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const target = this.activeTarget();
    if (target === null || !isMenuKey(event)) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.openMenu(target);
    }
    return 'stop';
  }

  /** The active header or group cell, when it has a menu. */
  private activeTarget(): HeaderTarget | null {
    const active = this.port.focus.active();
    const { columnModel } = this.port;
    if (active?.kind === 'group') {
      const shownIds = columnModel.resolved().map((column) => column.id);
      const key = fragmentKeyOf(active, columnModel.headerPlan(), shownIds);
      const fragment = key === null ? null : this.fragmentOf(key);
      return fragment && this.hasGroupMenu(fragment) ? fragment.target : null;
    }
    const header =
      active?.kind === 'cell' && active.row === 0 ? columnModel.resolved()[active.column] : null;
    return header && this.hasMenu(header.source) ? { kind: 'column', columnId: header.id } : null;
  }

  /**
   * A declared column, hidden or not, has a menu when a contributor offers it items:
   * it sorts, filters, groups rows, resizes or can be hidden, it is in a column group and columns
   * can be moved (#447, D7), or it is the always-shown column and the chooser is available. Pin
   * items and Move column alone never make a menu.
   */
  hasMenu(column: WjGridColumn<T>): boolean {
    return this.contributors.some((contributor) => contributor.offersItems(column));
  }

  /**
   * A group fragment has a menu when a contributor offers it items; unlike a column's, pin and
   * Move items alone count (#449, D4).
   */
  hasGroupMenu(fragment: MenuFragment<T>): boolean {
    return this.contributors.some((contributor) => contributor.offersGroupItems(fragment));
  }

  /**
   * Opens a header's or a group cell's menu, or closes it when it is open (the glyph toggles).
   * The cell becomes the active cell, so focus comes back to it. Never in resize mode or during
   * a press, nor over a dialog of the grid.
   */
  openMenu(target: HeaderTarget, point: Box | null = null): void {
    const open = this.menuTarget();
    if (open !== null && sameTarget(open, target)) {
      this.closeMenu();
      return;
    }
    if (this.port.gestures.busy() || this.port.dialogOpen()) {
      return;
    }
    const opened =
      target.kind === 'group' ? this.activateGroupCell(target.key) : this.activateHeader(target);
    if (opened) {
      this.port.cellTooltip.hideTooltip();
      this.port.closeCellMenu();
      this.opened++;
      this.point = point;
      this.menuTarget.set(target);
    }
  }

  /** Opens or closes a group cell's menu from its glyph, by its fragment key. */
  openGroupMenu(key: string): void {
    const fragment = this.fragmentOf(key);
    if (fragment) {
      this.openMenu(fragment.target);
    }
  }

  /** Makes a header with a menu the active cell; false when it has none or is not shown. */
  private activateHeader({ columnId }: { columnId: string }): boolean {
    const resolved = this.port.columnModel.resolved();
    const index = resolved.findIndex((column) => column.id === columnId);
    if (index < 0 || !this.hasMenu(resolved[index].source)) {
      return false;
    }
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.row !== 0 || active.column !== index) {
      this.port.focus.activate({ row: 0, column: index });
    }
    return true;
  }

  /** Makes a group cell with a menu the active cell; false when it has none or is gone. */
  private activateGroupCell(key: string): boolean {
    const fragment = this.fragmentOf(key);
    if (!fragment || !this.hasGroupMenu(fragment)) {
      return false;
    }
    const { groupId, originColumnId } = fragment.target;
    const active = this.port.focus.active();
    const shownIds = this.port.columnModel.resolved().map((column) => column.id);
    const activeKey =
      active?.kind === 'group'
        ? fragmentKeyOf(active, this.port.columnModel.headerPlan(), shownIds)
        : null;
    if (activeKey !== key) {
      this.port.focus.activateGroup(groupId, originColumnId);
    }
    return true;
  }

  /**
   * Closes the open menu and, when focus is in it, returns focus to its header or group cell, or
   * to the active cell when that cell is gone. Runs before the menu is removed, so focus never
   * falls to the body.
   */
  closeMenu(): void {
    const target = this.menuTarget();
    if (target === null) {
      return;
    }
    if (this.menuHoldsFocus()) {
      this.focusCellOf(target);
    }
    this.menuTarget.set(null);
  }

  private menuHoldsFocus(): boolean {
    const menu = this.port.menuElement()?.nativeElement as HTMLElement | undefined;
    return menu?.contains(focusedFrom(menu)) ?? false;
  }

  private focusCellOf(target: HeaderTarget): void {
    const cell = this.cellOf(target);
    if (cell) {
      cell.focus({ preventScroll: true });
    } else {
      // The effect after the render focuses the active cell.
      this.port.focus.reclaim();
    }
  }

  /** The header cell of a column, or the group cell of a fragment. */
  private cellOf(target: HeaderTarget): HTMLElement | null {
    return target.kind === 'column'
      ? this.port.headerCellOf(target.columnId)
      : this.port.groupCellAt(target.groupId, target.originColumnId);
  }

  isOpen(): boolean {
    return this.menuTarget() !== null;
  }

  close(): void {
    this.menuTarget.set(null);
  }

  /** A click outside leaves focus where it landed; every other close returns it to the header. */
  onMenuClosed(reason: MenuCloseReason): void {
    if (reason === 'outside') {
      this.close();
    } else {
      this.closeMenu();
    }
  }

  /**
   * Runs a chosen item through its contributor: focus goes back to the header or group cell
   * first. Nothing runs when the column or the fragment is gone.
   */
  runMenuItem(target: HeaderTarget, { contributor, id }: MenuChoice): void {
    this.closeMenu();
    const owner = this.contributors[contributor];
    if (target.kind === 'column') {
      if (this.columnOf(target.columnId)) {
        owner?.runMenuItem(target.columnId, id);
      }
      return;
    }
    const fragment = this.fragmentOf(target.key);
    if (fragment) {
      owner?.runGroupMenuItem(fragment, id);
    }
  }

  /** Where the menu is placed, looked up when the menu needs it. */
  menuAnchor(target: HeaderTarget): () => MenuAnchor | null {
    return () => {
      const cell = this.cellOf(target);
      return (
        cell && {
          box: this.point ?? cell.getBoundingClientRect(),
          toggle: cell.querySelector('.menu-glyph'),
        }
      );
    };
  }

  /**
   * Opens the menu of a header or a group cell at `point`, or under the cell (#278); `false` when it
   * has none.
   */
  openAt(cell: HTMLElement, point: Box | null): boolean {
    const target = this.targetOf(cell);
    if (target === null) {
      return false;
    }
    this.openMenu(target, point);
    return this.isOpen();
  }

  private targetOf({ dataset }: HTMLElement): HeaderTarget | null {
    if (dataset['wjGridGroup'] !== undefined) {
      return this.fragmentOf(dataset['wjGridGroup'])?.target ?? null;
    }
    const column =
      dataset['row'] === '0' && this.port.columnModel.resolved()[Number(dataset['col'])];
    return column ? { kind: 'column', columnId: column.id } : null;
  }

  /** The shown column with this id. */
  private columnOf(columnId: string): WjGridResolvedColumn<T> | undefined {
    return this.port.columnModel.resolved().find((column) => column.id === columnId);
  }

  /** The fragment with this key in the header plan, or null when it is gone. */
  private fragmentOf(key: string): MenuFragment<T> | null {
    return menuFragmentOf(
      key,
      this.port.columnModel.headerPlan(),
      this.port.columnModel.resolved(),
    );
  }
}
