import { computed, isDevMode, signal } from '@angular/core';
import {
  ChooserAnnouncement,
  ChooserDirection,
  ChooserGroupRow,
  ChooserItem,
  ChooserRow,
  ChooserStep,
} from './wj-grid-column-chooser';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import { canHide } from '../../core/logic/can-hide';
import { ChooserNode, chooserTree } from '../../core/logic/chooser-tree';
import type { MoveUnit, Placement } from '../../core/logic/column-moves';
import type { MoveTarget } from '../../core/logic/column-order';
import { ownValue } from '../../core/logic/own-value';
import { pinSideOrder } from '../../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { type ReturnTo, returnFocus } from '../../core/services/return-focus';
import { isCollapsedAway } from '../../core/logic/shown-columns';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridPin } from '../../core/model/wj-grid-column-base';
import type { ColumnChooserPort } from '../../core/contracts/column-chooser-port';
import { ColumnItemId, columnMenuItems, groupColumnMenuItems } from './column-menu-items';

/**
 * What a group's box acts on (#450, D4): its counted members, all runs included, and those of
 * them shown or that would show.
 */
interface GroupBox {
  readonly counted: readonly string[];
  readonly checked: readonly string[];
}

/**
 * The column chooser dialog: its rows, showing, hiding and moving columns from it,
 * and the Hide column and Columns… menu items.
 */
export class ColumnChooserState<T> implements MenuContributor<T> {
  /**
   * The open chooser, and where focus goes when it closes: the header its menu came from, or the
   * element that had focus when the app opened it. Null while closed.
   */
  readonly chooserOpen = signal<ReturnTo | null>(null);

  /** The chooser's last announcement: it has its own live region, as the modal makes ours inert. */
  readonly chooserAnnouncement = signal<ChooserAnnouncement | null>(null);

  /** Every declared column, in the order of the list: grouped by pin side. */
  readonly listedColumns = computed<readonly WjGridColumn<T>[]>(() => {
    const byId = new Map(this.port.columns().map((column) => [column.id, column]));
    const { effectiveIds, chosenSides } = this.port.columnModel;
    return pinSideOrder(effectiveIds(), chosenSides()).flatMap((id) => byId.get(id) ?? []);
  });

  /** Those `hideBelow` hides now; the same set while the width changes nothing. */
  private readonly hiddenForSpace = computed<ReadonlySet<string>>(
    () => {
      const isTable = this.port.layout() === 'table';
      const width = this.port.columnModel.widthRem();
      const keep = this.port.columnModel.alwaysShown();
      const hidden = this.port
        .columns()
        .filter(({ id, hideBelow }) => isTable && id !== keep && width < (hideBelow ?? 0));
      return new Set(hidden.map(({ id }) => id));
    },
    { equal: (a, b) => a.size === b.size && [...a].every((id) => b.has(id)) },
  );

  /**
   * Every declared column, in display order, as the chooser lists it: grouped by pin side,
   * each row saying whether it can move up and down (D11).
   */
  readonly chooserRows = computed<ChooserRow[]>(() => {
    const keep = this.port.columnModel.alwaysShown();
    const visibility = this.port.columnModel.visibility();
    const collapse = this.port.columnModel.collapsibleGroups();
    const sides = this.port.columnModel.chosenSides();
    const declared = this.listedColumns();
    const rtl = this.port.isRtl();
    const filterWords = this.port.filterWords();
    const hiddenForSpace = this.hiddenForSpace();
    return declared.map((column, index) => {
      const hideable = canHide(column, keep);
      const side = sides.get(column.id);
      const space = hiddenForSpace.has(column.id);
      const collapsed = column.id !== keep && isCollapsedAway(column, collapse);
      // A column its group's state hides reads unchecked; its box shows it (#450, D5).
      const reveal = collapsed && !space;
      return {
        id: column.id,
        header: column.header,
        checked: !reveal && (!hideable || chosenVisible(column, visibility)),
        boxAction: reveal ? 'reveal' : hideable ? 'toggle' : 'none',
        reason: reasonOf(space, collapsed, hideable),
        pinned: pinnedEdge(side, rtl),
        filter: filterWords.get(column.id) ?? null,
        position: index + 1,
        count: declared.length,
        up: this.stepOf({ kind: 'column', id: column.id }, 'up'),
        down: this.stepOf({ kind: 'column', id: column.id }, 'down'),
      };
    });
  });

  /**
   * The chooser's list (#450, D1): the rows of {@link chooserRows}, with a group row above each
   * run of a group's adjacent columns.
   */
  readonly chooserItems = computed<readonly ChooserItem[]>(() => {
    const rows = this.chooserRows();
    const byId = new Map(rows.map((row) => [row.id, row]));
    const boxes = this.groupBoxes();
    const tree = chooserTree(
      rows.map((row) => row.id),
      this.port.columnModel.moveGroups().chains,
      this.port.columnModel.chosenSides(),
    );
    const itemOf = (node: ChooserNode): ChooserItem =>
      node.kind === 'column'
        ? { kind: 'column', row: byId.get(node.id)! }
        : {
            kind: 'group',
            row: this.groupRow(node, boxes.get(node.groupId)),
            children: node.children.map(itemOf),
          };
    return tree.map(itemOf);
  });

  /**
   * Each group's box (#450, D4): the members the user can hide and that the group's state does
   * not hide, in every run, inner groups included.
   */
  private readonly groupBoxes = computed<ReadonlyMap<string, GroupBox>>(() => {
    const keep = this.port.columnModel.alwaysShown();
    const visibility = this.port.columnModel.visibility();
    const collapse = this.port.columnModel.collapsibleGroups();
    const chains = this.port.columnModel.moveGroups().chains;
    const boxes = new Map<string, { counted: string[]; checked: string[] }>();
    const counted = this.port
      .columns()
      .filter((column) => canHide(column, keep) && !isCollapsedAway(column, collapse));
    for (const column of counted) {
      const checked = chosenVisible(column, visibility);
      for (const groupId of chains.get(column.id) ?? []) {
        const box = boxes.get(groupId) ?? { counted: [], checked: [] };
        boxes.set(groupId, box);
        box.counted.push(column.id);
        if (checked) {
          box.checked.push(column.id);
        }
      }
    }
    return boxes;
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
  openChooser(returnTo: ReturnTo): void {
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

  private groupRow(node: Extract<ChooserNode, { kind: 'group' }>, box?: GroupBox): ChooserGroupRow {
    const counted = box?.counted.length ?? 0;
    const checked = box?.checked.length ?? 0;
    const unit: MoveUnit = { kind: 'group', groupId: node.groupId, originId: node.originId };
    return {
      key: `${node.groupId}:${node.originId}`,
      groupId: node.groupId,
      originId: node.originId,
      header: this.port.columnModel.groupHeaderOf(node.groupId),
      depth: node.depth,
      state: checked === 0 ? 'unchecked' : checked === counted ? 'checked' : 'mixed',
      canToggle: counted > 0,
      up: this.stepOf(unit, 'up'),
      down: this.stepOf(unit, 'down'),
    };
  }

  /** Writes a column's visibility when the user can change it and it changes. */
  private setVisible(columnId: string, visible: boolean): boolean {
    const column = this.port.columns().find((candidate) => candidate.id === columnId);
    if (!column || !canHide(column, this.port.columnModel.alwaysShown())) {
      return false;
    }
    if (chosenVisible(column, this.port.columnModel.visibility()) === visible) {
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

  /**
   * A group cell's menu has Hide group when the group has a shown column the user can hide
   * (#450, D7), and Columns… when the chooser is available (#449, D3).
   */
  offersGroupItems(fragment: MenuFragment<T>): boolean {
    return this.canHideGroup(fragment.target.groupId) || this.port.columnModel.chooserAvailable();
  }

  /** Hide group, then Columns…, the last items of the menu. */
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[] {
    return groupColumnMenuItems(
      this.canHideGroup(fragment.target.groupId) ? fragment.header : null,
      this.port.columnModel.chooserAvailable(),
      this.port.intl.texts(),
    );
  }

  /** Hide group; Columns…, after which focus comes back to the group cell. */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void {
    switch (id as ColumnItemId) {
      case 'hide-group':
        this.hideGroupFromMenu(fragment);
        break;
      case 'columns': {
        const { groupId, originColumnId } = fragment.target;
        this.openChooser({ element: this.port.groupCellAt(groupId, originColumnId) });
        break;
      }
    }
  }

  private canHideGroup(groupId: string): boolean {
    return (this.groupBoxes().get(groupId)?.checked.length ?? 0) > 0;
  }

  /**
   * Hide group (#450, D7): its counted members hide in one write; focus goes to the group cell
   * over the fragment's first column still shown, else to the header now in the fragment's
   * place, else the previous one.
   */
  private hideGroupFromMenu(fragment: MenuFragment<T>): void {
    const { groupId } = fragment.target;
    const ids = this.groupBoxes().get(groupId)?.checked ?? [];
    const first = fragment.columns[0]?.id;
    const index = this.port.columnModel.resolved().findIndex((column) => column.id === first);
    if (ids.length === 0 || index < 0) {
      return;
    }
    this.port.columnModel.setVisibleMany(ids, false);
    const resolved = this.port.columnModel.resolved();
    const left = fragment.columns.find((column) =>
      resolved.some((shown) => shown.id === column.id),
    );
    if (left) {
      this.port.focus.activateGroup(groupId, left.id, { claimFocus: true });
    } else if (resolved.length > 0) {
      this.port.focus.activate(
        { row: 0, column: Math.min(index, resolved.length - 1) },
        { claimFocus: true },
      );
    }
    this.port.announcer.announceLater(() => this.port.intl.texts().groupHidden(fragment.header));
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

  /**
   * In the dialog's own region while it is open. From the side panel (#292) by the grid, a moment
   * later: a press gives the panel the focus after this.
   */
  private chooserSay(text: string): void {
    if (this.chooserOpen() === null) {
      this.port.announcer.announceLater(() => text);
      return;
    }
    this.chooserAnnouncement.set({ text, seq: this.chooserSeq++ });
  }

  onChooserToggle({ id, visible }: { id: string; visible: boolean }): void {
    const row = this.chooserRows().find((candidate) => candidate.id === id);
    if (row?.boxAction === 'reveal' && !visible) {
      return;
    }
    const written = this.setVisible(id, visible);
    const texts = this.port.intl.texts();
    const header = this.port.columnModel.headerOf(id);
    const group = visible ? this.openGroupShowing(id) : null;
    if (group) {
      this.chooserSay(
        group.open
          ? texts.chooserShownOpening(header, group.header)
          : texts.chooserShownClosing(header, group.header),
      );
    } else if (written) {
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /**
   * Shown by the user, a column its group's state hides gets the state that shows it (#450, D5);
   * also when the user had hidden it, as the group was not collapsible then. Returns the group
   * written, or null.
   */
  private openGroupShowing(id: string): { open: boolean; header: string } | null {
    const column = this.port.columns().find((candidate) => candidate.id === id);
    const groupId = column?.columnGroup;
    if (
      !column ||
      groupId === undefined ||
      column.id === this.port.columnModel.alwaysShown() ||
      !isCollapsedAway(column, this.port.columnModel.collapsibleGroups())
    ) {
      return null;
    }
    const open = column.showWhen === 'open';
    this.port.columnModel.setGroupOpen(groupId, open);
    return { open, header: this.port.columnModel.groupHeaderOf(groupId) };
  }

  /**
   * Shows or hides every counted member of the group, all runs included, in one write (#450,
   * D4); members that already have that value are not written.
   */
  onChooserGroupToggle({ groupId, visible }: { groupId: string; visible: boolean }): void {
    const box = this.groupBoxes().get(groupId);
    if (!box) {
      return;
    }
    const checked = new Set(box.checked);
    const ids = box.counted.filter((id) => checked.has(id) !== visible);
    if (ids.length === 0) {
      return;
    }
    this.port.columnModel.setVisibleMany(ids, visible);
    const texts = this.port.intl.texts();
    const header = this.port.columnModel.groupHeaderOf(groupId);
    this.chooserSay(visible ? texts.groupShown(header) : texts.groupHidden(header));
  }

  /**
   * One legal place up or down, every declared column of its pin side counted as shown (D11): a
   * kept group is crossed in one step and never left.
   */
  onChooserMove({ id, direction }: { id: string; direction: ChooserDirection }): void {
    if (!this.moveOneStep({ kind: 'column', id }, direction)) {
      return;
    }
    const row = this.chooserRows().find((candidate) => candidate.id === id);
    if (row) {
      this.chooserSay(this.port.intl.texts().chooserPosition(row.header, row.position, row.count));
    }
  }

  /**
   * A group row's Move up or Move down (#450, D6): its run moves as a group unit over the run's
   * first column, one legal place among the declared columns, as a column row does. The position
   * announced is that of the first column of the run now holding that column (D8).
   */
  onChooserGroupMove({
    groupId,
    originId,
    direction,
  }: {
    groupId: string;
    originId: string;
    direction: ChooserDirection;
  }): void {
    if (!this.moveOneStep({ kind: 'group', groupId, originId }, direction)) {
      return;
    }
    const first = runFirstRow(this.chooserItems(), groupId, originId);
    if (first) {
      const header = this.port.columnModel.groupHeaderOf(groupId);
      this.chooserSay(this.port.intl.texts().chooserPosition(header, first.position, first.count));
    }
  }

  /** Moves `unit` one legal place in `direction` among the declared columns; whether it moved. */
  private moveOneStep(unit: MoveUnit, direction: ChooserDirection): boolean {
    const model = this.port.columnModel;
    const target = stepFrom(model.legalPlacements(unit, 'declared'), direction);
    if (!target) {
      return false;
    }
    const order = model.effectiveIds();
    const next = model.orderWith(unit, target, 'declared');
    if (next === order) {
      return false;
    }
    model.move([...next]);
    return true;
  }

  /** Whether the unit can move one place in `direction`, and the kept group that stops it. */
  private stepOf(unit: MoveUnit, direction: ChooserDirection): ChooserStep {
    if (!this.port.canMove()) {
      return { possible: false, keptIn: null };
    }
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
   * that had it when the app opened the chooser, else to the active cell. Cards have no header.
   */
  onChooserClosed(): void {
    const returnTo = this.chooserOpen();
    this.chooserOpen.set(null);
    if (!returnTo) {
      return;
    }
    returnFocus(returnTo, this.port);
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

/**
 * The first column row of the run of `groupId` that holds the column `columnId`, searched through
 * nested runs; null when no such run is listed.
 */
function runFirstRow(
  items: readonly ChooserItem[],
  groupId: string,
  columnId: string,
): ChooserRow | null {
  for (const item of items) {
    if (item.kind === 'group') {
      if (item.row.groupId === groupId && holdsColumn(item.children, columnId)) {
        return firstRow(item.children);
      }
      const nested = runFirstRow(item.children, groupId, columnId);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}

function holdsColumn(items: readonly ChooserItem[], columnId: string): boolean {
  return items.some((item) =>
    item.kind === 'column' ? item.row.id === columnId : holdsColumn(item.children, columnId),
  );
}

function firstRow(items: readonly ChooserItem[]): ChooserRow | null {
  const [first] = items;
  if (!first) {
    return null;
  }
  return first.kind === 'column' ? first.row : firstRow(first.children);
}

/** The physical edge a pinned column sticks to: the start side is the left one in LTR. */
function pinnedEdge(side: WjGridPin | undefined, rtl: boolean): ChooserRow['pinned'] {
  if (side !== 'start' && side !== 'end') {
    return null;
  }
  return (side === 'start') !== rtl ? 'left' : 'right';
}

/** The user's choice for a column, else its declared visibility. */
function chosenVisible<T>(
  column: WjGridColumn<T>,
  visibility: Readonly<Record<string, boolean>>,
): boolean {
  return ownValue(visibility, column.id) ?? column.visible ?? true;
}
