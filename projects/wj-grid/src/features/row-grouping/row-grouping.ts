import { isControlColumn } from '../../core/logic/control-columns';
import type { WritableSignal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import type { RowGroupingPort } from '../../core/contracts/row-grouping-port';
import type { GroupEnd } from '../../core/logic/group-end';
import { GroupGap } from '../../core/logic/group-gap';
import { type GroupItem, GroupRow, isAppRow } from '../../core/logic/group-rows';
import { arrowDirection } from '../../core/logic/arrow-direction';
import { isInWidget } from '../../core/logic/grid-widgets';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { type GroupItemId, groupMenuItems } from './group-menu-items';

/** The part of a group row a click opens and closes it on. */
const LABEL = '[data-wj-grid-row-group-label]';

/** The models `RowGrouping` writes. */
export interface RowGroupingModels {
  readonly groupBy: WritableSignal<readonly string[]>;
  readonly openRowGroups: WritableSignal<Readonly<Record<string, boolean>>>;
}

/**
 * Rows in groups (#285): the keys and the click that open and close them, and the header menu's
 * items that group the rows. For a user action it is the only writer of its models.
 */
export class RowGrouping<T> implements KeyHandler, MenuContributor<T> {
  constructor(
    private readonly models: RowGroupingModels,
    private readonly port: RowGroupingPort<T>,
  ) {}

  // ----- Opening and closing -----

  /**
   * On a group row: Enter toggles it; Left and Right too, on its label (D7). From the label of its
   * footer Left goes to the group row, and from the row for what is not loaded, where Enter asks for
   * it (#785, D5).
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const item = this.activeItem();
    if (item === null || hasAnyModifier(event)) {
      return 'pass';
    }
    if (item instanceof GroupRow) {
      return this.onGroupKey(event, item);
    }
    if (item instanceof GroupGap && event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        this.port.loads.more(item.group.key.path);
      }
      return 'stop';
    }
    return this.onEndKey(event, item);
  }

  private onEndKey(event: KeyboardEvent, item: GroupEnd<T>): KeyOutcome {
    const { group } = item;
    // The row for what is not loaded has one cell.
    const isAtStart = item instanceof GroupGap || this.isOnLabel();
    if (!isAtStart || arrowDirection(event, this.port.isRtl()) !== 'out') {
      return 'pass';
    }
    event.preventDefault();
    this.goTo(group);
    return 'stop';
  }

  private onGroupKey(event: KeyboardEvent, group: GroupRow<T>): KeyOutcome {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        this.toggle(group);
      }
      return 'stop';
    }
    const isTaken =
      this.isOnLabel() && this.moveIn(group, arrowDirection(event, this.port.isRtl()));
    if (!isTaken) {
      return 'pass';
    }
    event.preventDefault();
    return 'stop';
  }

  /**
   * A click on a label toggles its group; `true` when it did, so the row is not selected. One with
   * a modifier, which extends a range, or on a link or a button of the app's label, does not. A
   * click anywhere on the row for what is not loaded asks for it.
   */
  onClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): boolean {
    const isDrag = pressed !== null && pressed !== cell;
    if (!cell || isDrag || event.button !== 0) {
      return false;
    }
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    const item = place.section === 'data' ? this.port.items()[place.index] : undefined;
    if (item instanceof GroupGap) {
      this.port.loads.more(item.group.key.path);
      return true;
    }
    if (!(item instanceof GroupRow) || !isPlainLabelClick(event, cell)) {
      return false;
    }
    this.toggle(item);
    return true;
  }

  toggle(group: GroupRow<T>): void {
    if (this.port.gestures.busy()) {
      return;
    }
    const isOpen = !this.port.groups.isOpen(group);
    this.models.openRowGroups.update((open) => ({ ...open, [group.key.path]: isOpen }));
    this.port.written();
    const texts = this.port.intl.texts();
    const label = this.port.groups.texts.labelOf(group);
    this.port.announcer.announce(
      isOpen ? texts.rowGroupOpened(label, group.count) : texts.rowGroupClosed(label),
    );
    if (isOpen) {
      this.port.loads.open(group.key.path);
    }
  }

  /** Opens or closes every group there is, for the app's own buttons. */
  setAllOpen(isOpen: boolean): void {
    if (this.port.groups.groups().length === 0) {
      return;
    }
    const open: Record<string, boolean> = { ...this.models.openRowGroups() };
    this.port.groups.eachGroup((group) => (open[group.key.path] = isOpen));
    this.models.openRowGroups.set(open);
    this.port.written();
  }

  /**
   * Opens the closed groups around a row, for one who goes to it: says nothing, and asks a server
   * for nothing, as the row is here (#882, D7).
   */
  openAround(rowKey: unknown): void {
    const open: Record<string, boolean> = {};
    let group = this.port.groups.groupOfRow(rowKey);
    for (; group !== null; group = group.parent) {
      if (!this.port.groups.isOpen(group)) {
        open[group.key.path] = true;
      }
    }
    if (Object.keys(open).length > 0) {
      this.models.openRowGroups.update((before) => ({ ...before, ...open }));
      this.port.written();
    }
  }

  /** Right opens, Left closes or goes to the group around; `false` leaves the key to the focus. */
  private moveIn(group: GroupRow<T>, direction: 'in' | 'out' | null): boolean {
    const isOpen = this.port.groups.isOpen(group);
    if (direction === null || (direction === 'in' && isOpen)) {
      return false;
    }
    if (direction === 'in' || isOpen) {
      this.toggle(group);
      return true;
    }
    if (group.parent === null) {
      return false;
    }
    this.goTo(group.parent);
    return true;
  }

  /** Focuses a group row; on another page there is nowhere to go. */
  private goTo(group: GroupRow<T>): void {
    const index = this.port.keys().indexOf(group.key);
    const active = this.port.focus.active();
    if (index >= 0 && active?.kind === 'cell') {
      const row = rowOf('data', index, this.port.counts());
      this.port.focus.activate({ row, column: active.column }, { reveal: 'nearest', moved: true });
    }
  }

  /** The active cell has the label: a card always does. */
  private isOnLabel(): boolean {
    const active = this.port.focus.active();
    const isLabelColumn = active?.kind === 'cell' && active.column === this.port.labelColumn();
    return this.port.layout() === 'cards' || isLabelColumn;
  }

  /** The active row, when the grid added it for a group. */
  private activeItem(): GroupItem<T> | null {
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.place.section !== 'data') {
      return null;
    }
    const item = this.port.items()[active.place.index];
    return item === undefined || isAppRow(item) ? null : item;
  }

  // ----- Grouping -----

  /** Groups by one more column, in the groups there are. */
  groupBy(columnId: string): void {
    this.write([...this.others(columnId), columnId]);
  }

  /** Groups by one column only, or by none, from the control of the cards. */
  groupOnlyBy(columnId: string | null): void {
    this.write(columnId === null ? [] : [columnId]);
  }

  /** The columns of the groups in words. */
  sentence(): string {
    const texts = this.port.intl.texts();
    const headers = this.port.groups.columns().map((column) => column.header);
    return headers.length > 0 ? texts.rowsGroupedBy(headers) : texts.notGrouped;
  }

  private write(columnIds: readonly string[]): void {
    this.models.groupBy.set(columnIds);
    this.port.written();
    this.port.viewChanged();
    // Later: focus is on its way back from the menu.
    this.port.announcer.announceLater(() => this.sentence());
  }

  private others(columnId: string): readonly string[] {
    return this.models.groupBy().filter((id) => id !== columnId);
  }

  // ----- The header menu -----

  /** While the rows are grouped every column can end it: the one they are grouped by may hide. */
  offersItems(column: WjGridColumn<T>): boolean {
    const isOffered = column.groupable === true || this.port.groups.isGrouped();
    return isOffered && !isControlColumn(column) && this.port.canGroup();
  }

  menuItems({ source }: WjGridResolvedColumn<T>): readonly MenuItem[] {
    const grouped = this.port.groups.columns().map((column) => column.id);
    return this.offersItems(source) ? groupMenuItems(source, grouped, this.port.intl.texts()) : [];
  }

  runMenuItem(columnId: string, id: string): void {
    switch (id as GroupItemId) {
      case 'group-by':
        this.groupBy(columnId);
        break;
      case 'group-stop':
        this.write(this.others(columnId));
        break;
      case 'group-stop-all':
        this.write([]);
        break;
    }
  }

  /** The group cells of the header are of columns, not of rows. */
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

function isPlainLabelClick(event: MouseEvent, cell: HTMLElement): boolean {
  const { target } = event;
  const isOnLabel = target instanceof Element && target.closest(LABEL) !== null;
  return (
    isOnLabel && !event.defaultPrevented && !hasAnyModifier(event) && !isInWidget(target, cell)
  );
}
