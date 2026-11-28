import { computed, signal } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { MoveTarget, applyMoveKey, sameShown } from '../../core/logic/column-order';
import { groupOf } from '../../core/logic/pin-layout';
import type { MoveModePort } from '../../core/contracts/move-mode-port';
import { MoveItemId, moveMenuItems } from './move-menu-items';

/**
 * Keyboard move mode (#262, § 6): moving the focused column with the arrow keys.
 */
export class MoveMode<T> extends GestureOwnerBase implements MenuContributor<T> {
  /** The column in move mode, or null. Where it is shown is `ColumnModel`'s move preview. */
  private readonly columnInMode = signal<string | null>(null);

  /** Move mode: the column and where it is shown until the mode ends (D8), or null. */
  private readonly mode = computed(() => {
    const columnId = this.columnInMode();
    return columnId === null
      ? null
      : { columnId, target: this.port.columnModel.preview()?.target ?? null };
  });

  constructor(private readonly port: MoveModePort<T>) {
    super();
  }

  /** Move mode: the column and where it is shown until the mode ends (D8). */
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

  /** Focus left the header row in move mode: the order shown is kept (§ 6). */
  override onFocusLeft(focused: Element | null, targetConnected: boolean): void {
    if (this.mode() && targetConnected && this.port.ownCell(focused)?.dataset['row'] !== '0') {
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
      resolved.findIndex((c) => c.id === columnId) + 1,
      resolved.length,
    ];
  }

  /** Move column never gives a column a menu on its own (#262 D10). */
  offersItems(): boolean {
    return false;
  }

  /** Move column, with `reorderColumns` (D8, D10). */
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

  /** Move column (CUJ 2): focus is back on the header, which stays in place until a key. */
  enterMoveMode(columnId: string): void {
    this.port.cellTooltip.hideTooltip();
    this.columnInMode.set(columnId);
    this.port.columnModel.previewMove({ columnId, target: null });
    this.port.announcer.announceLater(() =>
      this.port.intl.texts().moveStarted(...this.placeOf(columnId)),
    );
  }

  /** A key in move mode, through the key table (§ 6). */
  onMoveKey(event: KeyboardEvent): void {
    const mode = this.moveMode!;
    const result = applyMoveKey(mode.target, event, {
      order: this.port.columnModel.effectiveIds(),
      // A column moves only among the shown columns of its pin group (#263, D6).
      shownIds: this.shownGroupOf(mode.columnId),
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
    const col = this.port.columnModel.resolved().findIndex((c) => c.id === columnId);
    if (col >= 0) {
      this.port.focus.activate({ row: 0, col }, { reveal: 'nearest' });
    }
  }

  /**
   * A click in move mode (§ 6): on another header it places the column before or after it, by
   * the half clicked, and confirms without sorting; anywhere else in the grid it confirms. A
   * click whose press started on another cell (a pan) leaves the mode on.
   */
  onMoveClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): void {
    if (pressed && pressed !== cell) {
      return;
    }
    // The click that chose Move column in the menu bubbles here once the mode is on.
    if ((event.target as Element).closest('wj-grid-header-menu')) {
      return;
    }
    const mode = this.moveMode!;
    const column =
      cell?.dataset['row'] === '0'
        ? this.port.columnModel.resolved()[Number(cell.dataset['col'])]
        : undefined;
    if (cell && column && column.id !== mode.columnId) {
      const group = this.shownGroupOf(mode.columnId);
      if (group.has(column.id)) {
        const rect = cell.getBoundingClientRect();
        const leftHalf = event.clientX < rect.left + rect.width / 2;
        this.showMoveAt(mode.columnId, {
          anchorId: column.id,
          side: leftHalf !== this.port.isRtl() ? 'before' : 'after',
        });
      } else {
        this.showMoveAt(mode.columnId, this.groupEdgeToward(group, column.id));
      }
    }
    this.confirmMove();
  }

  /** Ends move mode and its preview, without writing or saying anything. */
  private leave(): void {
    this.columnInMode.set(null);
    this.port.columnModel.clearPreview();
  }

  /** The shown columns of the column's pin group (#263, D6). */
  private shownGroupOf(columnId: string): ReadonlySet<string> {
    return groupOf(
      this.port.columnModel.resolved().map((c) => c.id),
      this.port.columnModel.chosenSides(),
      columnId,
    );
  }

  /**
   * A header of another pin group was clicked (#263, D6): the column goes to its own group's edge
   * nearest that header, as far as it can go toward it.
   */
  private groupEdgeToward(group: ReadonlySet<string>, clickedId: string): MoveTarget {
    const ids = this.port.columnModel.resolved().map((c) => c.id);
    const members = ids.filter((id) => group.has(id));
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
      new Set(this.port.columnModel.resolved().map((c) => c.id)),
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
