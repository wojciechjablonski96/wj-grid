import { computed, isDevMode, signal } from '@angular/core';
import {
  ChooserAnnouncement,
  ChooserDirection,
  ChooserRow,
  ChooserStep,
} from './wj-grid-column-chooser';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import { canHide } from '../../core/logic/can-hide';
import type { MoveUnit, Placement } from '../../core/logic/column-moves';
import type { MoveTarget } from '../../core/logic/column-order';
import { pinSideOrder } from '../../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { isCollapsedAway } from '../../core/logic/shown-columns';
import type { WjGridColumn, WjGridPin } from '../../core/model/wj-grid-column';
import type { ColumnChooserPort } from '../../core/contracts/column-chooser-port';
import { ColumnItemId, columnMenuItems } from './column-menu-items';

/**
 * The column chooser dialog: its rows, showing, hiding and moving columns from it,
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
   * Every declared column, in display order, as the chooser lists it: grouped by pin side,
   * each row saying whether it can move up and down (D11).
   */
  readonly chooserRows = computed<ChooserRow[]>(() => {
    const byId = new Map(this.port.columns().map((column) => [column.id, column]));
    const width = this.port.columnModel.widthRem();
    const keep = this.port.columnModel.alwaysShown();
    const visibility = this.port.columnModel.visibility();
    const collapse = this.port.columnModel.collapsibleGroups();
    const sides = this.port.columnModel.chosenSides();
    const declared = pinSideOrder(this.port.columnModel.effectiveIds(), sides).flatMap(
      (id) => byId.get(id) ?? [],
    );
    const rtl = this.port.isRtl();
    return declared.map((column, index) => {
      const hideable = canHide(column, keep);
      const side = sides.get(column.id);
      const space = column.id !== keep && width < (column.hideBelow ?? 0);
      const collapsed = column.id !== keep && isCollapsedAway(column, collapse);
      return {
        id: column.id,
        header: column.header,
        checked: hideable ? (visibility[column.id] ?? column.visible ?? true) : true,
        hideable,
        reason: reasonOf(space, collapsed, hideable),
        pinned: pinnedEdge(side, rtl),
        position: index + 1,
        count: declared.length,
        up: this.stepOf(column.id, 'up'),
        down: this.stepOf(column.id, 'down'),
      };
    });
  });

  /** Reset columns would write something: a model is not empty. */
  readonly chooserCanReset = computed(
    () =>
      this.port.columnModel.order().length > 0 ||
      Object.keys(this.port.columnModel.visibility()).length > 0 ||
      Object.keys(this.port.columnModel.pinning()).length > 0 ||
      Object.keys(this.port.columnModel.openColumnGroups()).length > 0,
  );

  private chooserSeq = 0;

  constructor(private readonly port: ColumnChooserPort<T>) {}

  /**
   * Opens the chooser. A gesture ends first, keeping its width as a release would; then the
   * menu and the tooltip close.
   */
  openChooser(returnTo: { columnId: string } | { element: HTMLElement | null }): void {
    if (this.chooserOpen()) {
      return;
    }
    if (!this.port.columnModel.chooserAvailable()) {
      if (isDevMode()) {
        console.warn(
          'wj-grid: openColumnChooser() needs a hideable column or reorderColumns; ignored.',
        );
      }
      return;
    }
    // A drag drops or commits where it is, as a release would; a mode is confirmed.
    this.port.gestures.endGesture('commit');
    this.port.menuStatus.close();
    this.port.cellTooltip.hideTooltip();
    this.chooserAnnouncement.set(null);
    this.chooserOpen.set(returnTo);
  }

  /** Writes a column's visibility when the user can change it and it changes. */
  private setVisible(columnId: string, visible: boolean): boolean {
    const column = this.port.columns().find((candidate) => candidate.id === columnId);
    if (!column || !canHide(column, this.port.columnModel.alwaysShown())) {
      return false;
    }
    if ((this.port.columnModel.visibility()[columnId] ?? column.visible ?? true) === visible) {
      return false;
    }
    this.port.columnModel.setVisible(columnId, visible);
    return true;
  }

  /**
   * The column can be hidden; or it is the always-shown column and the chooser is available, so
   * Columns… stays reachable once every other column is hidden.
   */
  offersItems(column: WjGridColumn<T>): boolean {
    const alwaysShown = this.port.columnModel.alwaysShown();
    return (
      canHide(column, alwaysShown) ||
      (column.id === alwaysShown && this.port.columnModel.chooserAvailable())
    );
  }

  /** Hide column and Columns…, the last items of the menu. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return columnMenuItems(
      canHide(column.source, this.port.columnModel.alwaysShown()),
      this.port.columnModel.chooserAvailable(),
      this.port.intl.texts(),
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

  /** A group cell's menu has Columns… when the chooser is available (#449, D3). */
  offersGroupItems(): boolean {
    return this.port.columnModel.chooserAvailable();
  }

  /** Columns…, the last item of the menu; a group cell has no Hide. */
  groupMenuItems(): readonly MenuItem[] {
    return columnMenuItems(false, this.port.columnModel.chooserAvailable(), this.port.intl.texts());
  }

  /** Columns…: focus comes back to the group cell when the chooser closes. */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void {
    if ((id as ColumnItemId) === 'columns') {
      const { groupId, originColumnId } = fragment.target;
      this.openChooser({ element: this.port.groupCellAt(groupId, originColumnId) });
    }
  }

  /** Hide column: focus moves to the header now in its place, else the previous one. */
  hideFromMenu(columnId: string): void {
    const index = this.port.columnModel.resolved().findIndex((column) => column.id === columnId);
    if (index < 0) {
      return;
    }
    const hidden = this.setVisible(columnId, false);
    if (!hidden) {
      return;
    }
    const shown = this.port.columnModel.resolved().length;
    if (shown > 0) {
      this.port.focus.activate(
        { row: 0, column: Math.min(index, shown - 1) },
        { claimFocus: true },
      );
    }
    this.port.announcer.announceLater(() =>
      this.port.intl.texts().columnHidden(this.port.columnModel.headerOf(columnId)),
    );
  }

  private chooserSay(text: string): void {
    this.chooserAnnouncement.set({ text, seq: this.chooserSeq++ });
  }

  onChooserToggle({ id, visible }: { id: string; visible: boolean }): void {
    if (this.setVisible(id, visible)) {
      const texts = this.port.intl.texts();
      const header = this.port.columnModel.headerOf(id);
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /**
   * One legal place up or down, every declared column of its pin side counted as shown (D11): a
   * kept group is crossed in one step and never left.
   */
  onChooserMove({ id, direction }: { id: string; direction: ChooserDirection }): void {
    const unit: MoveUnit = { kind: 'column', id };
    const target = stepFrom(this.port.columnModel.legalPlacements(unit, 'declared'), direction);
    if (!target) {
      return;
    }
    const order = this.port.columnModel.effectiveIds();
    const next = this.port.columnModel.orderWith(unit, target);
    if (next === order) {
      return;
    }
    this.port.columnModel.move([...next]);
    const row = this.chooserRows().find((candidate) => candidate.id === id);
    if (row) {
      this.chooserSay(this.port.intl.texts().chooserPosition(row.header, row.position, row.count));
    }
  }

  /** Whether the column can move one place in `direction`, and the kept group that stops it. */
  private stepOf(id: string, direction: ChooserDirection): ChooserStep {
    const unit: MoveUnit = { kind: 'column', id };
    const model = this.port.columnModel;
    if (stepFrom(model.legalPlacements(unit, 'declared'), direction)) {
      return { possible: true, keptIn: null };
    }
    const towards = direction === 'up' ? 'start' : 'end';
    return { possible: false, keptIn: model.limitGroupHeader(unit, towards, 'declared') };
  }

  /**
   * Reset columns: order, visibility, pinning and the open groups go back to the declared ones;
   * widths and sort stay.
   */
  onChooserReset(): void {
    if (!this.chooserCanReset()) {
      return;
    }
    this.port.columnModel.resetColumns();
    this.chooserSay(this.port.intl.texts().columnsReset);
  }

  /**
   * The dialog closed: focus goes to the header its menu came from, else to the element
   * that had it when the app opened the chooser, else to the active cell.
   */
  onChooserClosed(): void {
    const returnTo = this.chooserOpen();
    this.chooserOpen.set(null);
    if (!returnTo) {
      return;
    }
    if ('columnId' in returnTo) {
      const index = this.port.columnModel
        .resolved()
        .findIndex((column) => column.id === returnTo.columnId);
      if (index >= 0) {
        this.port.focus.activate({ row: 0, column: index });
        this.port.headerCellOf(returnTo.columnId)?.focus({ preventScroll: true });
        return;
      }
    } else if (returnTo.element?.isConnected) {
      returnTo.element.focus({ preventScroll: true });
      return;
    }
    const active = this.port.focus.active();
    const element =
      active?.kind === 'group'
        ? this.port.groupCellAt(active.groupId, active.originColumnId)
        : active && this.port.cellAt(active.row, active.column);
    element?.focus({ preventScroll: true });
  }
}

/**
 * Why a row reads as it does, in the order of the hidden reasons (D5): `hideBelow`, then its
 * group's state, then a column that cannot be hidden.
 */
function reasonOf(space: boolean, collapsed: boolean, hideable: boolean): ChooserRow['reason'] {
  if (space) {
    return 'space';
  }
  if (collapsed) {
    return 'collapsed';
  }
  return hideable ? null : 'cannot-hide';
}

/** The target one placement up or down from the unit's own place, or null at an end. */
function stepFrom(
  placements: readonly Placement[],
  direction: ChooserDirection,
): MoveTarget | null {
  const own = placements.findIndex((placement) => placement.target === null);
  const next = placements[direction === 'up' ? own - 1 : own + 1];
  return own >= 0 && next ? next.target : null;
}

/** The physical edge a pinned column sticks to: the start side is the left one in LTR. */
function pinnedEdge(side: WjGridPin | undefined, rtl: boolean): ChooserRow['pinned'] {
  if (side !== 'start' && side !== 'end') {
    return null;
  }
  return (side === 'start') !== rtl ? 'left' : 'right';
}
