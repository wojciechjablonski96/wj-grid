import { computed, isDevMode, linkedSignal, signal } from '@angular/core';
import {
  ChooserAnnouncement,
  ChooserDirection,
  ChooserGroupRow,
  ChooserItem,
  ChooserRow,
} from './wj-grid-column-chooser';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import { canHide } from '../../core/logic/can-hide';
import type { ChooserNode } from '../../core/logic/chooser-tree';
import type { MoveUnit } from '../../core/logic/column-moves';
import { ownValue } from '../../core/logic/own-value';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { type ReturnTo, returnFocus } from '../../core/services/return-focus';
import type { ShowCondition } from '../../core/logic/group-collapse';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridPin, WjGridShowWhen } from '../../core/model/wj-grid-column-base';
import type { ColumnChooserPort } from '../../core/contracts/column-chooser-port';
import { ColumnChooserMoves } from './column-chooser-moves';
import { ColumnItemId, columnMenuItems, groupColumnMenuItems } from './column-menu-items';

/**
 * What a group's box acts on (#450, D4): its counted members, all runs included, and those of
 * them shown or that would show.
 */
interface GroupBox {
  /** The state of the groups around its columns hides all of them (#888, D8). */
  readonly isCollapsed: boolean;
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
   * element that had focus when the app opened it. Null while closed, also once it has nothing left
   * to offer, as in a pivot (#888, D15).
   */
  readonly chooserOpen = linkedSignal<boolean, ReturnTo | null>({
    source: () => this.port.columnModel.chooserAvailable(),
    computation: (isAvailable, previous) => (isAvailable && previous?.value) || null,
  });

  /** The chooser's last announcement: it has its own live region, as the modal makes ours inert. */
  readonly chooserAnnouncement = signal<ChooserAnnouncement | null>(null);

  /** The order of the list, and the moves from it; a drag in the list asks it too (#858). */
  readonly moves: ColumnChooserMoves;

  /** Every declared column, in the order of the list: grouped by pin side. */
  readonly listedColumns = computed<readonly WjGridColumn<T>[]>(() => {
    const byId = new Map(this.port.columns().map((column) => [column.id, column]));
    return this.moves.ids().flatMap((id) => byId.get(id) ?? []);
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
    const hiding = this.port.columnModel.hidingGroups();
    const sides = this.port.columnModel.chosenSides();
    const declared = this.listedColumns();
    const rtl = this.port.isRtl();
    const filterWords = this.port.filterWords();
    const hiddenForSpace = this.hiddenForSpace();
    return declared.map((column, index) => {
      const hideable = canHide(column, keep);
      const side = sides.get(column.id);
      const space = hiddenForSpace.has(column.id);
      const collapsed = hiding.has(column.id);
      // A column the state of a group hides reads unchecked; its box shows it (#450, D5).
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
        up: this.moves.stepOf({ kind: 'column', id: column.id }, 'up'),
        down: this.moves.stepOf({ kind: 'column', id: column.id }, 'down'),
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
    const itemOf = (node: ChooserNode): ChooserItem =>
      node.kind === 'column'
        ? { kind: 'column', row: byId.get(node.id)! }
        : {
            kind: 'group',
            row: this.groupRow(node, boxes.get(node.groupId)),
            children: node.children.map(itemOf),
          };
    return this.moves.tree().map(itemOf);
  });

  /**
   * Each group's box (#450, D4): the members the user can hide and that the state of no group
   * hides, in every run, inner groups included.
   */
  private readonly groupBoxes = computed<ReadonlyMap<string, GroupBox>>(() => {
    const keep = this.port.columnModel.alwaysShown();
    const visibility = this.port.columnModel.visibility();
    const hiding = this.port.columnModel.hidingGroups();
    const chains = this.port.columnModel.moveGroups().chains;
    const members = new Map<string, WjGridColumn<T>[]>();
    for (const column of this.port.columns()) {
      for (const groupId of chains.get(column.id) ?? []) {
        const columns = members.get(groupId) ?? [];
        members.set(groupId, columns);
        columns.push(column);
      }
    }
    const boxOf = (columns: readonly WjGridColumn<T>[]): GroupBox => {
      const left = columns.filter(({ id }) => !hiding.has(id));
      const counted = left.filter((column) => canHide(column, keep));
      return {
        isCollapsed: left.length === 0,
        counted: counted.map(({ id }) => id),
        checked: counted.filter((column) => chosenVisible(column, visibility)).map(({ id }) => id),
      };
    };
    return new Map([...members].map(([groupId, columns]) => [groupId, boxOf(columns)]));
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

  constructor(private readonly port: ColumnChooserPort<T>) {
    this.moves = new ColumnChooserMoves({
      canMove: port.canMove,
      columnModel: port.columnModel,
      texts: () => port.intl.texts(),
      say: (text) => this.chooserSay(text),
    });
  }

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
          'wj-grid: openColumnChooser() needs a hideable column or reorderColumns, and no pivot; ignored.',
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
      reason: groupReasonOf(box),
      up: this.moves.stepOf(unit, 'up'),
      down: this.moves.stepOf(unit, 'down'),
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
    const groups = visible ? this.setGroupsShowing(id) : [];
    if (groups.length > 0) {
      this.chooserSay(this.shownWith(header, groups));
    } else if (written) {
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /**
   * Shown by the user, a column that groups around it hide gives each of them the state that
   * shows it, in one write (#450, D5; #888, D8); also when the user had hidden it, as the groups
   * could not close then. Returns the groups written, from the outermost.
   */
  private setGroupsShowing(id: string): readonly ShowCondition[] {
    const groups = [...(this.port.columnModel.hidingGroups().get(id) ?? [])].reverse();
    if (groups.length > 0) {
      const states = groups.map(({ groupId, showWhen }) => [groupId, showWhen === 'open'] as const);
      this.port.columnModel.setGroupsOpen(new Map(states));
    }
    return groups;
  }

  /** "March shown, 2025 and Q1 opened": the groups opened, then those closed. */
  private shownWith(header: string, groups: readonly ShowCondition[]): string {
    const texts = this.port.intl.texts();
    const list = new Intl.ListFormat(this.port.intl.locale(), { type: 'conjunction' });
    const namesOf = (state: WjGridShowWhen) =>
      groups
        .filter(({ showWhen }) => showWhen === state)
        .map(({ groupId }) => this.port.columnModel.groupHeaderOf(groupId));
    const opened = namesOf('open');
    const closed = namesOf('closed');
    return [
      opened.length > 0 && texts.chooserShownOpening(header, list.format(opened), opened.length),
      closed.length > 0 && texts.chooserShownClosing(header, list.format(closed), closed.length),
    ]
      .filter(Boolean)
      .join('. ');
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
    this.moves.step({ kind: 'column', id }, direction);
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
    this.moves.step({ kind: 'group', groupId, originId }, direction);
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

/** Why the box of a group does nothing; `null` when it shows and hides a column. */
function groupReasonOf(box: GroupBox | undefined): ChooserGroupRow['reason'] {
  if (box?.isCollapsed) {
    return 'collapsed';
  }
  return box?.counted.length ? null : 'cannot-hide';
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
