import { computed, isDevMode, signal } from '@angular/core';
import { ChooserAnnouncement, ChooserDirection, ChooserRow } from './wj-grid-column-chooser';
import { listStep, move } from '../column-order';
import type { GridContext } from '../grid-context';

/**
 * The column chooser dialog (#262, § 8): its rows, showing, hiding and moving columns from it,
 * and the "Hide column" menu command.
 */
export class ColumnChooserState<T> {
  /**
   * The open chooser, and where focus goes when it closes: the header its menu came from, or the
   * element that had focus when the app opened it. Null while closed.
   */
  readonly chooserOpen = signal<{ columnId: string } | { element: HTMLElement | null } | null>(
    null,
  );

  /** The chooser's last announcement: it has its own live region, as the modal makes ours inert. */
  readonly chooserAnnouncement = signal<ChooserAnnouncement | null>(null);

  /** Every declared column, in display order, as the chooser lists it (D12). */
  readonly chooserRows = computed<ChooserRow[]>(() => {
    const byId = new Map(this.grid.columns().map((c) => [c.id, c]));
    const width = this.grid.widthRem();
    const keep = this.grid.alwaysShown();
    const visibility = this.grid.visibility();
    const declared = this.grid.effectiveIds().flatMap((id) => byId.get(id) ?? []);
    return declared.map((c, i) => {
      const hideable = this.grid.menu.canHide(c);
      const space = c.id !== keep && width < (c.hideBelow ?? 0);
      return {
        id: c.id,
        header: c.header,
        checked: hideable ? (visibility[c.id] ?? c.visible ?? true) : true,
        hideable,
        reason: space ? 'space' : hideable ? null : 'cannot-hide',
        position: i + 1,
        count: declared.length,
      };
    });
  });

  /** Reset columns would write something (D12): either model is not empty. */
  readonly chooserCanReset = computed(
    () => this.grid.order().length > 0 || Object.keys(this.grid.visibility()).length > 0,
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
    if (!this.grid.chooserAvailable()) {
      if (isDevMode()) {
        console.warn(
          'wj-grid: openColumnChooser() needs a hideable column or reorderColumns; ignored.',
        );
      }
      return;
    }
    const press = this.grid.resizing.pressed;
    if (press) {
      this.grid.resizing.release();
      if (press.dragging) {
        const width = this.grid.resizing.widthAt(press.columnId, press.lastX) ?? press.original;
        this.grid.resizing.commit(press.columnId, press.original, width);
      }
    }
    const columnPress = this.grid.drag.movePress;
    if (columnPress) {
      // A drag drops where it is, as a release would.
      const target = columnPress.dragging
        ? this.grid.drag.dropAt(columnPress, columnPress.lastX)
        : null;
      this.grid.drag.endColumnPress();
      if (target) {
        this.grid.drag.dropColumn(columnPress.columnId, target);
      }
    }
    this.grid.resizing.confirmResize();
    this.grid.moving.confirmMove();
    this.grid.menu.closeMenu(false);
    this.grid.cellTooltip.hideTooltip();
    this.chooserAnnouncement.set(null);
    this.chooserOpen.set(returnTo);
  }

  /** Writes a column's visibility when the user can change it and it changes. */
  private setVisible(columnId: string, visible: boolean): boolean {
    const column = this.grid.columns().find((c) => c.id === columnId);
    if (!column || !this.grid.menu.canHide(column)) {
      return false;
    }
    if ((this.grid.visibility()[columnId] ?? column.visible ?? true) === visible) {
      return false;
    }
    this.grid.visibility.update((visibility) => ({ ...visibility, [columnId]: visible }));
    return true;
  }

  /** Hide column (CUJ 1): focus moves to the header now in its place, else the previous one. */
  hideFromMenu(columnId: string): void {
    const index = this.grid.resolved().findIndex((c) => c.id === columnId);
    if (index < 0 || !this.setVisible(columnId, false)) {
      return;
    }
    const shown = this.grid.resolved().length;
    if (shown > 0) {
      this.grid.hasFocus = true;
      this.grid.active.set(this.grid.activeAt({ row: 0, col: Math.min(index, shown - 1) }));
    }
    this.grid.announcer.announceLater(() =>
      this.grid.intl.texts().columnHidden(this.grid.headerOf(columnId)),
    );
  }

  private chooserSay(text: string): void {
    this.chooserAnnouncement.set({ text, seq: this.chooserSeq++ });
  }

  onChooserToggle({ id, visible }: { id: string; visible: boolean }): void {
    if (this.setVisible(id, visible)) {
      const texts = this.grid.intl.texts();
      const header = this.grid.headerOf(id);
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /** One place up or down the list of declared columns (D13). */
  onChooserMove({ id, direction }: { id: string; direction: ChooserDirection }): void {
    const order = this.grid.effectiveIds();
    const declared = this.grid.columns().map((c) => c.id);
    const target = listStep(order, declared, id, direction === 'up' ? 'start' : 'end');
    if (!target) {
      return;
    }
    const next = move(order, id, target.anchorId, target.side);
    if (next === order) {
      return;
    }
    this.grid.order.set(next);
    const row = this.chooserRows().find((r) => r.id === id);
    if (row) {
      this.chooserSay(this.grid.intl.texts().chooserPosition(row.header, row.position, row.count));
    }
  }

  /** Reset columns (D12): order and visibility go back to the declared ones; widths stay. */
  onChooserReset(): void {
    if (!this.chooserCanReset()) {
      return;
    }
    if (this.grid.order().length > 0) {
      this.grid.order.set([]);
    }
    if (Object.keys(this.grid.visibility()).length > 0) {
      this.grid.visibility.set({});
    }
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
      const index = this.grid.resolved().findIndex((c) => c.id === returnTo.columnId);
      if (index >= 0) {
        this.grid.active.set(this.grid.activeAt({ row: 0, col: index }));
        this.grid.headerCellOf(returnTo.columnId)?.focus({ preventScroll: true });
        return;
      }
    } else if (returnTo.element?.isConnected) {
      returnTo.element.focus({ preventScroll: true });
      return;
    }
    const active = this.grid.active();
    if (active) {
      this.grid.cellAt(active.row, active.col)?.focus({ preventScroll: true });
    }
  }
}
