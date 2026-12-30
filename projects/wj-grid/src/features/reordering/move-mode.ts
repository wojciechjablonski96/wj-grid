import { computed, signal } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { MoveUnit, nearestPlacement, originOf } from '../../core/logic/column-moves';
import {
  HeaderBounds,
  MoveDirection,
  MoveTarget,
  applyMoveKey,
  sameShown,
} from '../../core/logic/column-order';
import { pinSideOf } from '../../core/logic/pin-layout';
import type { MoveModePort, UnitTextKind } from '../../core/contracts/move-mode-port';
import { MoveItemId, groupMoveMenuItem, moveMenuItems, movedGroupOf } from './move-menu-items';

/**
 * Keyboard move mode: moving the focused column with the arrow keys, through its legal places
 * (#447, D4), so a kept group is never split or entered.
 */
export class MoveMode<T> extends GestureOwnerBase implements MenuContributor<T> {
  /** The unit in move mode, or null. Where it is shown is `ColumnModel`'s move preview. */
  private readonly unitInMode = signal<MoveUnit | null>(null);

  /** Move mode: the unit, its origin column and where it is shown until the mode ends, or null. */
  private readonly mode = computed(() => {
    const unit = this.unitInMode();
    return unit === null
      ? null
      : {
          unit,
          columnId: originOf(unit),
          target: this.port.columnModel.preview()?.target ?? null,
        };
  });

  constructor(private readonly port: MoveModePort<T>) {
    super();
  }

  /** Move mode: the unit, its origin column and where it is shown until the mode ends. */
  get moveMode(): MoveModeState | null {
    return this.mode();
  }

  isActive(): boolean {
    return this.unitInMode() !== null;
  }

  /** The origin column, which focus stays on. */
  columnId(): string | null {
    return this.mode()?.columnId ?? null;
  }

  /** Move mode takes every key. */
  onKey(event: KeyboardEvent): KeyOutcome {
    this.onMoveKey(event);
    return 'stop';
  }

  /** `commit` writes the order shown and announces it; `cancel` leaves the mode silently. */
  end(how: 'commit' | 'cancel'): void {
    if (how === 'commit') {
      this.confirmMove();
    } else if (this.mode()) {
      this.port.announcer.cancel();
      this.leave();
    }
  }

  /** Focus left the header row in move mode: the order shown is kept. */
  override onFocusLeft(focused: Element | null, targetConnected: boolean): void {
    const focusLeftHeaderRow = this.port.ownCell(focused)?.dataset['row'] !== '0';
    if (this.mode() && targetConnected && focusLeftHeaderRow) {
      this.confirmMove();
    }
  }

  /** No tooltip in move mode. */
  override suppressesTooltip(): boolean {
    return this.mode() !== null;
  }

  /** The column's header, its shown position from 1 and the number of shown columns. */
  placeOf(columnId: string): [string, number, number] {
    const resolved = this.port.columnModel.resolved();
    return [
      this.port.columnModel.headerOf(columnId),
      resolved.findIndex((column) => column.id === columnId) + 1,
      resolved.length,
    ];
  }

  /**
   * A grouped column gets a menu with `reorderColumns`, for its Move group items (#447, D7);
   * Move column alone never gives one.
   */
  offersItems(column: WjGridColumn<T>): boolean {
    return this.port.reorderColumns() && this.chainOf(column.id).length > 0;
  }

  /** Move column, then Move group for each group of the column's chain, innermost first. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    const groups = this.port.reorderColumns()
      ? this.chainOf(column.id)
          .slice()
          .reverse()
          .map((groupId) => ({
            groupId,
            header: this.port.columnModel.groupHeaderOf(groupId),
            movable:
              this.port.columnModel.legalPlacements(groupUnit(groupId, column.id)).length > 1,
          }))
      : [];
    return moveMenuItems(
      this.port.reorderColumns(),
      this.port.columnModel.resolved().length,
      groups,
      this.port.intl.texts(),
    );
  }

  runMenuItem(columnId: string, id: string): void {
    const groupId = movedGroupOf(id);
    if (groupId !== null) {
      this.enterMoveMode(groupUnit(groupId, columnId));
    } else if ((id as MoveItemId) === 'move') {
      this.enterMoveMode({ kind: 'column', id: columnId });
    }
  }

  /** With `reorderColumns`, a group cell's menu has Move group for its own group (#449, D3). */
  offersGroupItems(): boolean {
    return this.port.reorderColumns();
  }

  /** Move group, disabled while the group has no other legal place. */
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[] {
    if (!this.port.reorderColumns()) {
      return [];
    }
    const { groupId, originColumnId } = fragment.target;
    const movable =
      this.port.columnModel.legalPlacements(groupUnit(groupId, originColumnId)).length > 1;
    return [
      groupMoveMenuItem({ groupId, header: fragment.header, movable }, this.port.intl.texts()),
    ];
  }

  /**
   * Move group from a group cell: as from a column menu (#449, D9), focus goes to the origin
   * header, the one move mode keeps focus on.
   */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void {
    const groupId = movedGroupOf(id);
    const { originColumnId } = fragment.target;
    const index = this.port.columnModel
      .resolved()
      .findIndex((column) => column.id === originColumnId);
    if (groupId === null || index < 0) {
      return;
    }
    // Focus moves to the origin header now, not after the render: the menu's focusout, decided
    // in a microtask, must find it in the leaf header row or it would confirm the move at once.
    this.port.focus.activate({ row: 0, column: index });
    this.port.headerCellOf(originColumnId)?.focus({ preventScroll: true });
    this.enterMoveMode(groupUnit(groupId, originColumnId));
  }

  /** Move column or Move group: focus is back on the origin header; nothing moves until a key. */
  enterMoveMode(unit: MoveUnit): void {
    this.port.cellTooltip.hideTooltip();
    this.unitInMode.set(unit);
    this.port.columnModel.previewMove({ by: 'moveMode', unit, target: null });
    this.port.announcer.announceLater(() => this.unitText('started', unit));
  }

  /** The column's group chain, outermost first; empty for a column in no group. */
  private chainOf(columnId: string): readonly string[] {
    return this.port.columnModel.moveGroups().chains.get(columnId) ?? [];
  }

  /**
   * What is said of the unit where it is shown: a column by its header and position, a group by
   * its header and the span of its shown columns (#447, § 7).
   */
  unitText(kind: UnitTextKind, unit: MoveUnit): string {
    const texts = this.port.intl.texts();
    if (unit.kind === 'column') {
      const place = this.placeOf(unit.id);
      return {
        started: texts.moveStarted,
        position: texts.columnPosition,
        moved: texts.columnMoved,
        cancelled: texts.moveCancelled,
      }[kind](...place);
    }
    const shownIds = this.port.columnModel.shownIdsOf(unit);
    const resolved = this.port.columnModel.resolved();
    const first = resolved.findIndex((column) => shownIds.has(column.id));
    const place = [
      this.port.columnModel.groupHeaderOf(unit.groupId),
      shownIds.size,
      first + 1,
      resolved.length,
    ] as const;
    return {
      started: texts.groupMoveStarted,
      position: texts.groupPosition,
      moved: texts.groupMoved,
      cancelled: texts.groupMoveCancelled,
    }[kind](...place);
  }

  /** A key in move mode, through the key table. */
  onMoveKey(event: KeyboardEvent): void {
    const mode = this.moveMode!;
    const result = applyMoveKey(mode.target, event, {
      placements: this.port.columnModel.legalPlacements(mode.unit),
      rtl: this.port.isRtl(),
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    switch (result.effect) {
      case 'step':
        this.showMoveAt(mode.unit, result.target);
        this.port.announcer.announceLater(() => this.unitText('position', mode.unit));
        break;
      case 'limit':
        this.port.announcer.announce(this.limitText(mode.unit, event));
        break;
      case 'confirm':
        this.confirmMove();
        break;
      case 'cancel': {
        this.showMoveAt(mode.unit, null);
        this.leave();
        this.port.announcer.announce(this.unitText('cancelled', mode.unit));
        break;
      }
    }
  }

  /**
   * The position at a limit; when a kept group stops the unit rather than its side's edge, the
   * group is named (#447, § 7).
   */
  private limitText(unit: MoveUnit, key: KeyboardEvent): string {
    const texts = this.port.intl.texts();
    const position = this.unitText('position', unit);
    const direction = limitDirection(key, this.port.isRtl());
    const group = direction && this.port.columnModel.limitGroupHeader(unit, direction);
    return group ? `${position}, ${texts.keptInGroup(group)}` : position;
  }

  /** Shows the unit at `target`; focus follows its origin header, which is revealed. */
  private showMoveAt(unit: MoveUnit, target: MoveTarget | null): void {
    this.port.columnModel.previewMove({ by: 'moveMode', unit, target });
    const columnId = originOf(unit);
    const index = this.port.columnModel.resolved().findIndex((column) => column.id === columnId);
    if (index >= 0) {
      this.port.focus.activate({ row: 0, column: index }, { reveal: 'nearest' });
    }
  }

  /**
   * A click in move mode: on another header it places the column before or after it, by
   * the half clicked, and confirms without sorting; anywhere else in the grid it confirms. A
   * click whose press started on another cell (a pan) leaves the mode on.
   */
  onMoveClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): void {
    const isPan = pressed !== null && pressed !== cell;
    if (isPan || isInsideMenu(event)) {
      return;
    }
    if (cell) {
      this.placeFromHeaderClick(event, cell, this.moveMode!.unit);
    }
    this.confirmMove();
  }

  /**
   * A click on another header shows the unit at the legal place nearest the click (D9); a header
   * of another pin side sends it to its side's first or last place, towards that header. Any
   * other cell, and a header of the unit itself, leaves it where it is.
   */
  private placeFromHeaderClick(event: MouseEvent, cell: HTMLElement, unit: MoveUnit): void {
    const column =
      cell.dataset['row'] === '0'
        ? this.port.columnModel.resolved()[Number(cell.dataset['col'])]
        : undefined;
    if (!column || this.port.columnModel.movingIds().has(column.id)) {
      return;
    }
    const placements = this.port.columnModel.legalPlacements(unit);
    const ownSide = this.shownSideOf(originOf(unit));
    if (!ownSide.has(column.id)) {
      const ids = this.port.columnModel.resolved().map((shown) => shown.id);
      const towardsStart = ids.indexOf(column.id) < ids.indexOf(originOf(unit));
      const edge = towardsStart ? placements[0] : placements.at(-1);
      this.showMoveAt(unit, edge?.target ?? null);
      return;
    }
    const bounds = this.boundsOf(ownSide);
    const nearest = nearestPlacement(placements, bounds, event.clientX, this.port.isRtl());
    if (nearest) {
      this.showMoveAt(unit, nearest.target);
    }
  }

  /** The viewport edges of the given shown headers, as they are drawn now. */
  private boundsOf(ids: ReadonlySet<string>): HeaderBounds[] {
    const bounds: HeaderBounds[] = [];
    for (const id of ids) {
      const rect = this.port.headerCellOf(id)?.getBoundingClientRect();
      if (rect) {
        bounds.push({ id, left: rect.left, right: rect.right });
      }
    }
    return bounds;
  }

  /** Ends move mode and its preview, without writing or saying anything. */
  private leave(): void {
    this.unitInMode.set(null);
    this.port.columnModel.clearPreview();
  }

  /** The shown columns of the column's pin side. */
  private shownSideOf(columnId: string): ReadonlySet<string> {
    return pinSideOf(
      this.port.columnModel.resolved().map((column) => column.id),
      this.port.columnModel.chosenSides(),
      columnId,
    );
  }

  /**
   * Ends move mode, writing the order shown to `order` and announcing it when the shown columns
   * changed places; otherwise nothing is written or said.
   */
  confirmMove(): void {
    const mode = this.moveMode;
    if (!mode) {
      return;
    }
    const shown = this.port.columnModel.displayOrder();
    const changed = !sameShown(
      shown,
      this.port.columnModel.effectiveIds(),
      new Set(this.port.columnModel.resolved().map((column) => column.id)),
    );
    this.leave();
    if (changed) {
      this.port.columnModel.move([...shown]);
      this.port.announcer.announce(this.unitText('moved', mode.unit));
    } else {
      this.port.announcer.cancel();
    }
  }
}

/** The unit of the column's group `groupId`, moved from that column. */
function groupUnit(groupId: string, originId: string): MoveUnit {
  return { kind: 'group', groupId, originId };
}

/** Move mode as the grid reads it. */
export interface MoveModeState {
  readonly unit: MoveUnit;
  /** The origin column: the one focus stays on, and whose header the announcements name. */
  readonly columnId: string;
  readonly target: MoveTarget | null;
}

/** The direction a key that hit a limit was going, or null for a key that moves nowhere. */
function limitDirection(key: KeyboardEvent, rtl: boolean): MoveDirection | null {
  switch (key.key) {
    case 'Home':
      return 'start';
    case 'End':
      return 'end';
    case 'ArrowRight':
    case 'ArrowLeft':
      return (key.key === 'ArrowRight') !== rtl ? 'end' : 'start';
  }
  return null;
}

/** The click that chose Move column in the menu bubbles to the grid once the mode is on. */
function isInsideMenu(event: MouseEvent): boolean {
  return (event.target as Element).closest('wj-grid-menu') !== null;
}
