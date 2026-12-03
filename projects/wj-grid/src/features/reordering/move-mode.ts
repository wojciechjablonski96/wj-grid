import { computed, signal } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { MoveUnit, nearestPlacement, originOf } from '../../core/logic/column-moves';
import {
  HeaderBounds,
  MoveDirection,
  MoveTarget,
  applyMoveKey,
  sameShown,
} from '../../core/logic/column-order';
import { pinSideOf } from '../../core/logic/pin-layout';
import type { MoveModePort } from '../../core/contracts/move-mode-port';
import { MoveItemId, moveMenuItems } from './move-menu-items';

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

  /** Move column never gives a column a menu on its own. */
  offersItems(): boolean {
    return false;
  }

  /** Move column, with `reorderColumns`. */
  menuItems(): readonly MenuItem[] {
    return moveMenuItems(
      this.port.reorderColumns(),
      this.port.columnModel.resolved().length,
      this.port.intl.texts(),
    );
  }

  runMenuItem(columnId: string, id: string): void {
    if ((id as MoveItemId) === 'move') {
      this.enterMoveMode(columnId);
    }
  }

  /** Move column: focus is back on the header, which stays in place until a key. */
  enterMoveMode(columnId: string): void {
    this.port.cellTooltip.hideTooltip();
    const unit: MoveUnit = { kind: 'column', id: columnId };
    this.unitInMode.set(unit);
    this.port.columnModel.previewMove({ unit, target: null });
    this.port.announcer.announceLater(() =>
      this.port.intl.texts().moveStarted(...this.placeOf(columnId)),
    );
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
    const texts = this.port.intl.texts();
    switch (result.effect) {
      case 'step':
        this.showMoveAt(mode.unit, result.target);
        this.port.announcer.announceLater(() =>
          texts.columnPosition(...this.placeOf(mode.columnId)),
        );
        break;
      case 'limit':
        this.port.announcer.announce(this.limitText(mode.unit, event));
        break;
      case 'confirm':
        this.confirmMove();
        break;
      case 'cancel':
        this.showMoveAt(mode.unit, null);
        this.leave();
        this.port.announcer.announce(texts.moveCancelled(...this.placeOf(mode.columnId)));
        break;
    }
  }

  /**
   * The position at a limit; when a kept group stops the unit rather than its side's edge, the
   * group is named (#447, § 7).
   */
  private limitText(unit: MoveUnit, key: KeyboardEvent): string {
    const texts = this.port.intl.texts();
    const position = texts.columnPosition(...this.placeOf(originOf(unit)));
    const direction = limitDirection(key, this.port.isRtl());
    const group = direction && this.port.columnModel.limitGroupHeader(unit, direction);
    return group ? `${position}, ${texts.keptInGroup(group)}` : position;
  }

  /** Shows the unit at `target`; focus follows its origin header, which is revealed. */
  private showMoveAt(unit: MoveUnit, target: MoveTarget | null): void {
    this.port.columnModel.previewMove({ unit, target });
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
    if (!column || column.id === originOf(unit)) {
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
      this.port.announcer.announce(
        this.port.intl.texts().columnMoved(...this.placeOf(mode.columnId)),
      );
    } else {
      this.port.announcer.cancel();
    }
  }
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
  return (event.target as Element).closest('wj-grid-header-menu') !== null;
}
