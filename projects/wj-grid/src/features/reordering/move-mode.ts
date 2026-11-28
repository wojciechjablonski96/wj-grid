import { signal } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { MoveTarget, applyMoveKey, sameShown } from '../../core/logic/column-order';
import { groupOf } from '../../core/logic/pin-layout';
import type { GridContext } from '../../grid/grid-context';

/**
 * Keyboard move mode (#262, § 6): moving the focused column with the arrow keys.
 */
export class MoveMode<T> extends GestureOwnerBase {
  /** Move mode: the column and where it is shown until the mode ends (D8), or null. */
  private readonly mode = signal<{
    readonly columnId: string;
    readonly target: MoveTarget | null;
  } | null>(null);

  // TODO(stage 7): ColumnModel holds the preview.
  /** Move mode, read by the shown order and the outlined header. */
  readonly preview = this.mode.asReadonly();

  constructor(private readonly grid: GridContext<T>) {
    super();
  }

  /** Move mode: the column and where it is shown until the mode ends (D8). */
  get moveMode(): { readonly columnId: string; readonly target: MoveTarget | null } | null {
    return this.mode();
  }

  isActive(): boolean {
    return this.mode() !== null;
  }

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
      this.grid.announcer.cancel();
      this.mode.set(null);
    }
  }

  /** Focus left the header row in move mode: the order shown is kept (§ 6). */
  override onFocusLeft(focused: Element | null, targetConnected: boolean): void {
    if (this.mode() && targetConnected && this.grid.ownCell(focused)?.dataset['row'] !== '0') {
      this.confirmMove();
    }
  }

  /** No tooltip in move mode. */
  override suppressesTooltip(): boolean {
    return this.mode() !== null;
  }

  /** The column's header, its shown position from 1 and the number of shown columns. */
  placeOf(columnId: string): [string, number, number] {
    const resolved = this.grid.resolved();
    return [
      this.grid.headerOf(columnId),
      resolved.findIndex((c) => c.id === columnId) + 1,
      resolved.length,
    ];
  }

  /** Move column (CUJ 2): focus is back on the header, which stays in place until a key. */
  enterMoveMode(columnId: string): void {
    this.grid.cellTooltip.hideTooltip();
    this.mode.set({ columnId, target: null });
    this.grid.announcer.announceLater(() =>
      this.grid.intl.texts().moveStarted(...this.placeOf(columnId)),
    );
  }

  /** A key in move mode, through the key table (§ 6). */
  onMoveKey(event: KeyboardEvent): void {
    const mode = this.moveMode!;
    const result = applyMoveKey(mode.target, event, {
      order: this.grid.effectiveIds(),
      // A column moves only among the shown columns of its pin group (#263, D6).
      shownIds: this.shownGroupOf(mode.columnId),
      columnId: mode.columnId,
      rtl: this.grid.isRtl(),
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const texts = this.grid.intl.texts();
    switch (result.effect) {
      case 'step':
        this.showMoveAt(mode.columnId, result.target);
        this.grid.announcer.announceLater(() =>
          texts.columnPosition(...this.placeOf(mode.columnId)),
        );
        break;
      case 'limit':
        this.grid.announcer.announce(texts.columnPosition(...this.placeOf(mode.columnId)));
        break;
      case 'confirm':
        this.confirmMove();
        break;
      case 'cancel':
        this.showMoveAt(mode.columnId, null);
        this.mode.set(null);
        this.grid.announcer.announce(texts.moveCancelled(...this.placeOf(mode.columnId)));
        break;
    }
  }

  /** Shows the column at `target`; focus follows its header, which is revealed. */
  private showMoveAt(columnId: string, target: MoveTarget | null): void {
    this.mode.set({ columnId, target });
    const col = this.grid.resolved().findIndex((c) => c.id === columnId);
    if (col >= 0) {
      this.grid.focus.activate({ row: 0, col }, { reveal: 'nearest' });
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
      cell?.dataset['row'] === '0' ? this.grid.resolved()[Number(cell.dataset['col'])] : undefined;
    if (cell && column && column.id !== mode.columnId) {
      const group = this.shownGroupOf(mode.columnId);
      if (group.has(column.id)) {
        const rect = cell.getBoundingClientRect();
        const leftHalf = event.clientX < rect.left + rect.width / 2;
        this.showMoveAt(mode.columnId, {
          anchorId: column.id,
          side: leftHalf !== this.grid.isRtl() ? 'before' : 'after',
        });
      } else {
        this.showMoveAt(mode.columnId, this.groupEdgeToward(group, column.id));
      }
    }
    this.confirmMove();
  }

  /** The shown columns of the column's pin group (#263, D6). */
  private shownGroupOf(columnId: string): ReadonlySet<string> {
    return groupOf(
      this.grid.resolved().map((c) => c.id),
      this.grid.chosenSides(),
      columnId,
    );
  }

  /**
   * A header of another pin group was clicked (#263, D6): the column goes to its own group's edge
   * nearest that header, as far as it can go toward it.
   */
  private groupEdgeToward(group: ReadonlySet<string>, clickedId: string): MoveTarget {
    const ids = this.grid.resolved().map((c) => c.id);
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
    const shown = this.grid.displayOrder();
    const changed = !sameShown(
      shown,
      this.grid.effectiveIds(),
      new Set(this.grid.resolved().map((c) => c.id)),
    );
    this.mode.set(null);
    if (changed) {
      this.grid.order.set([...shown]);
      this.grid.announcer.announce(
        this.grid.intl.texts().columnMoved(...this.placeOf(mode.columnId)),
      );
    } else {
      this.grid.announcer.cancel();
    }
  }
}
