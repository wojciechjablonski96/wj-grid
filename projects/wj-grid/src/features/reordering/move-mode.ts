import { computed, signal } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { MoveTarget, applyMoveKey, sameShown } from '../../core/logic/column-order';
import { pinSideOf } from '../../core/logic/pin-layout';
import type { MoveModePort } from '../../core/contracts/move-mode-port';
import { MoveItemId, moveMenuItems } from './move-menu-items';

/**
 * Keyboard move mode: moving the focused column with the arrow keys.
 */
export class MoveMode<T> extends GestureOwnerBase implements MenuContributor<T> {
  /** The column in move mode, or null. Where it is shown is `ColumnModel`'s move preview. */
  private readonly columnInMode = signal<string | null>(null);

  /** Move mode: the column and where it is shown until the mode ends, or null. */
  private readonly mode = computed(() => {
    const columnId = this.columnInMode();
    return columnId === null
      ? null
      : { columnId, target: this.port.columnModel.preview()?.target ?? null };
  });

  constructor(private readonly port: MoveModePort<T>) {
    super();
  }

  /** Move mode: the column and where it is shown until the mode ends. */
  get moveMode(): { readonly columnId: string; readonly target: MoveTarget | null } | null {
    return this.mode();
  }

  isActive(): boolean {
    return this.columnInMode() !== null;
  }

  columnId(): string | null {
    return this.columnInMode();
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
    this.columnInMode.set(columnId);
    this.port.columnModel.previewMove({ columnId, target: null });
    this.port.announcer.announceLater(() =>
      this.port.intl.texts().moveStarted(...this.placeOf(columnId)),
    );
  }

  /** A key in move mode, through the key table. */
  onMoveKey(event: KeyboardEvent): void {
    const mode = this.moveMode!;
    const result = applyMoveKey(mode.target, event, {
      order: this.port.columnModel.effectiveIds(),
      // A column moves only among the shown columns of its pin side.
      shownIds: this.shownSideOf(mode.columnId),
      columnId: mode.columnId,
      rtl: this.port.isRtl(),
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const texts = this.port.intl.texts();
    switch (result.effect) {
      case 'step':
        this.showMoveAt(mode.columnId, result.target);
        this.port.announcer.announceLater(() =>
          texts.columnPosition(...this.placeOf(mode.columnId)),
        );
        break;
      case 'limit':
        this.port.announcer.announce(texts.columnPosition(...this.placeOf(mode.columnId)));
        break;
      case 'confirm':
        this.confirmMove();
        break;
      case 'cancel':
        this.showMoveAt(mode.columnId, null);
        this.leave();
        this.port.announcer.announce(texts.moveCancelled(...this.placeOf(mode.columnId)));
        break;
    }
  }

  /** Shows the column at `target`; focus follows its header, which is revealed. */
  private showMoveAt(columnId: string, target: MoveTarget | null): void {
    this.port.columnModel.previewMove({ columnId, target });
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
      this.placeFromHeaderClick(event, cell, this.moveMode!.columnId);
    }
    this.confirmMove();
  }

  /**
   * A click on another header shows the column next to it, by the half clicked; a header of
   * another pin side sends it to its own side's edge. Any other cell leaves it where it is.
   */
  private placeFromHeaderClick(event: MouseEvent, cell: HTMLElement, columnId: string): void {
    const column =
      cell.dataset['row'] === '0'
        ? this.port.columnModel.resolved()[Number(cell.dataset['col'])]
        : undefined;
    if (!column || column.id === columnId) {
      return;
    }
    const ownSide = this.shownSideOf(columnId);
    if (!ownSide.has(column.id)) {
      this.showMoveAt(columnId, this.sideEdgeToward(ownSide, column.id));
      return;
    }
    const rect = cell.getBoundingClientRect();
    const leftHalf = event.clientX < rect.left + rect.width / 2;
    this.showMoveAt(columnId, {
      anchorId: column.id,
      side: leftHalf !== this.port.isRtl() ? 'before' : 'after',
    });
  }

  /** Ends move mode and its preview, without writing or saying anything. */
  private leave(): void {
    this.columnInMode.set(null);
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
   * A header of another pin side was clicked: the column goes to its own side's edge
   * nearest that header, as far as it can go toward it.
   */
  private sideEdgeToward(ownSide: ReadonlySet<string>, clickedId: string): MoveTarget {
    const ids = this.port.columnModel.resolved().map((column) => column.id);
    const members = ids.filter((id) => ownSide.has(id));
    return ids.indexOf(clickedId) < ids.indexOf(members[0])
      ? { anchorId: members[0], side: 'before' }
      : { anchorId: members.at(-1)!, side: 'after' };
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

/** The click that chose Move column in the menu bubbles to the grid once the mode is on. */
function isInsideMenu(event: MouseEvent): boolean {
  return (event.target as Element).closest('wj-grid-header-menu') !== null;
}
