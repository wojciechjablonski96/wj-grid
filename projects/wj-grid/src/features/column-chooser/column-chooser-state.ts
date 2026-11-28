import { computed, isDevMode, signal } from '@angular/core';
import { ChooserAnnouncement, ChooserDirection, ChooserRow } from './wj-grid-column-chooser';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { canHide } from '../../core/logic/can-hide';
import { listStep, move } from '../../core/logic/column-order';
import { groupOf, pinGroups } from '../../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import type { GridContext } from '../../grid/grid-context';
import { ColumnItemId, columnMenuItems } from './column-menu-items';

/**
 * The column chooser dialog (#262, § 8): its rows, showing, hiding and moving columns from it,
 * and the Hide column and Columns… menu items.
 */
export class ColumnChooserState<T> implements MenuContributor<T> {
  /**
   * The open chooser, and where focus goes when it closes: the header its menu came from, or the
   * element that had focus when the app opened it. Null while closed.
   */
  readonly chooserOpen = signal<{ columnId: string } | { element: HTMLElement | null } | null>(
    null,
  );

  /** The chooser's last announcement: it has its own live region, as the modal makes ours inert. */
  readonly chooserAnnouncement = signal<ChooserAnnouncement | null>(null);

  /**
   * Every declared column, in display order, as the chooser lists it (D12): grouped by pin side
   * (#263, D9), each row marking the edges of its group.
   */
  readonly chooserRows = computed<ChooserRow[]>(() => {
    const byId = new Map(this.grid.columns().map((c) => [c.id, c]));
    const width = this.grid.columnModel.widthRem();
    const keep = this.grid.columnModel.alwaysShown();
    const visibility = this.grid.columnModel.visibility();
    const sides = this.grid.columnModel.chosenSides();
    const declared = pinGroups(this.grid.columnModel.effectiveIds(), sides).flatMap(
      (id) => byId.get(id) ?? [],
    );
    const sideOf = (index: number): string | undefined => {
      const id = declared[index]?.id;
      return id === undefined ? undefined : (sides.get(id) ?? 'none');
    };
    const rtl = this.grid.isRtl();
    return declared.map((c, i) => {
      const hideable = canHide(c, keep);
      const side = sides.get(c.id);
      const space = c.id !== keep && width < (c.hideBelow ?? 0);
      return {
        id: c.id,
        header: c.header,
        checked: hideable ? (visibility[c.id] ?? c.visible ?? true) : true,
        hideable,
        reason: space ? 'space' : hideable ? null : 'cannot-hide',
        pinned:
          side === 'start' || side === 'end'
            ? (side === 'start') !== rtl
              ? 'left'
              : 'right'
            : null,
        position: i + 1,
        count: declared.length,
        groupStart: sideOf(i - 1) !== sideOf(i),
        groupEnd: sideOf(i + 1) !== sideOf(i),
      };
    });
  });

  /** Reset columns would write something (D12, #263 D10): a model is not empty. */
  readonly chooserCanReset = computed(
    () =>
      this.grid.columnModel.order().length > 0 ||
      Object.keys(this.grid.columnModel.visibility()).length > 0 ||
      Object.keys(this.grid.columnModel.pinning()).length > 0,
  );

  private chooserSeq = 0;

  constructor(private readonly grid: GridContext<T>) {}

  /**
   * Opens the chooser (D11). A gesture ends first, keeping its width as a release would; then the
   * menu and the tooltip close.
   */
  openChooser(returnTo: { columnId: string } | { element: HTMLElement | null }): void {
    if (this.chooserOpen()) {
      return;
    }
    if (!this.grid.columnModel.chooserAvailable()) {
      if (isDevMode()) {
        console.warn(
          'wj-grid: openColumnChooser() needs a hideable column or reorderColumns; ignored.',
        );
      }
      return;
    }
    // A drag drops or commits where it is, as a release would; a mode is confirmed.
    this.grid.endGesture('commit');
    this.grid.menuStatus.close();
    this.grid.cellTooltip.hideTooltip();
    this.chooserAnnouncement.set(null);
    this.chooserOpen.set(returnTo);
  }

  /** Writes a column's visibility when the user can change it and it changes. */
  private setVisible(columnId: string, visible: boolean): boolean {
    const column = this.grid.columns().find((c) => c.id === columnId);
    if (!column || !canHide(column, this.grid.columnModel.alwaysShown())) {
      return false;
    }
    if ((this.grid.columnModel.visibility()[columnId] ?? column.visible ?? true) === visible) {
      return false;
    }
    this.grid.columnModel.setVisible(columnId, visible);
    return true;
  }

  /**
   * The column can be hidden; or it is the always-shown column and the chooser is available, so
   * Columns… stays reachable once every other column is hidden (#262 D10).
   */
  offersItems(column: WjGridColumn<T>): boolean {
    const alwaysShown = this.grid.columnModel.alwaysShown();
    return (
      canHide(column, alwaysShown) ||
      (column.id === alwaysShown && this.grid.columnModel.chooserAvailable())
    );
  }

  /** Hide column and Columns…, the last items of the menu (D10). */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return columnMenuItems(
      canHide(column.source, this.grid.columnModel.alwaysShown()),
      this.grid.columnModel.chooserAvailable(),
      this.grid.intl.texts(),
    );
  }

  runMenuItem(columnId: string, id: string): void {
    switch (id as ColumnItemId) {
      case 'hide':
        this.hideFromMenu(columnId);
        break;
      case 'columns':
        this.openChooser({ columnId });
        break;
    }
  }

  /** Hide column (CUJ 1): focus moves to the header now in its place, else the previous one. */
  hideFromMenu(columnId: string): void {
    const index = this.grid.columnModel.resolved().findIndex((c) => c.id === columnId);
    if (index < 0 || !this.setVisible(columnId, false)) {
      return;
    }
    const shown = this.grid.columnModel.resolved().length;
    if (shown > 0) {
      this.grid.focus.activate({ row: 0, col: Math.min(index, shown - 1) }, { claimFocus: true });
    }
    this.grid.announcer.announceLater(() =>
      this.grid.intl.texts().columnHidden(this.grid.columnModel.headerOf(columnId)),
    );
  }

  private chooserSay(text: string): void {
    this.chooserAnnouncement.set({ text, seq: this.chooserSeq++ });
  }

  onChooserToggle({ id, visible }: { id: string; visible: boolean }): void {
    if (this.setVisible(id, visible)) {
      const texts = this.grid.intl.texts();
      const header = this.grid.columnModel.headerOf(id);
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /** One place up or down the declared columns of its pin group (D13, #263 D6). */
  onChooserMove({ id, direction }: { id: string; direction: ChooserDirection }): void {
    const order = this.grid.columnModel.effectiveIds();
    const declared = groupOf(
      this.grid.columns().map((c) => c.id),
      this.grid.columnModel.chosenSides(),
      id,
    );
    const target = listStep(order, [...declared], id, direction === 'up' ? 'start' : 'end');
    if (!target) {
      return;
    }
    const next = move(order, id, target.anchorId, target.side);
    if (next === order) {
      return;
    }
    this.grid.columnModel.move(next);
    const row = this.chooserRows().find((r) => r.id === id);
    if (row) {
      this.chooserSay(this.grid.intl.texts().chooserPosition(row.header, row.position, row.count));
    }
  }

  /**
   * Reset columns (D12, #263 D10): order, visibility and pinning go back to the declared ones;
   * widths and sort stay.
   */
  onChooserReset(): void {
    if (!this.chooserCanReset()) {
      return;
    }
    this.grid.columnModel.resetColumns();
    this.chooserSay(this.grid.intl.texts().columnsReset);
  }

  /**
   * The dialog closed (D11): focus goes to the header its menu came from, else to the element
   * that had it when the app opened the chooser, else to the active cell.
   */
  onChooserClosed(): void {
    const returnTo = this.chooserOpen();
    this.chooserOpen.set(null);
    if (!returnTo) {
      return;
    }
    if ('columnId' in returnTo) {
      const index = this.grid.columnModel.resolved().findIndex((c) => c.id === returnTo.columnId);
      if (index >= 0) {
        this.grid.focus.activate({ row: 0, col: index });
        this.grid.headerCellOf(returnTo.columnId)?.focus({ preventScroll: true });
        return;
      }
    } else if (returnTo.element?.isConnected) {
      returnTo.element.focus({ preventScroll: true });
      return;
    }
    const active = this.grid.focus.active();
    if (active) {
      this.grid.cellAt(active.row, active.col)?.focus({ preventScroll: true });
    }
  }
}
