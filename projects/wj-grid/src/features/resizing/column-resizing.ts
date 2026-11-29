import { DestroyRef, afterNextRender, effect, isDevMode } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import { HandleDrag } from './handle-drag';
import { ModeOutcome, ResizeMode } from './resize-mode';
import { AnnounceTiming, ResizeWidths } from './resize-widths';
import { WidthItemId, widthMenuItems } from './width-menu-items';

/**
 * Column resizing: dragging a header edge, the double-click fit, keyboard resize mode
 * (Ctrl+Enter), and the resets the header menu offers. The grid's one resizing owner: the press
 * lives in `HandleDrag`, resize mode in `ResizeMode`; this class holds the hand-offs between
 * them, the write and the finish. Every member asks the press first, then the mode.
 */
export class ColumnResizing<T> extends GestureOwnerBase implements MenuContributor<T> {
  private readonly widths: ResizeWidths<T>;

  private readonly mode: ResizeMode<T>;

  private readonly drag: HandleDrag<T>;

  constructor(private readonly port: ResizingPort<T>) {
    super();
    this.widths = new ResizeWidths(port);
    this.mode = new ResizeMode(port, this.widths);
    this.drag = new HandleDrag(port, this.widths, {
      commit: (columnId, original, width) => this.commit(columnId, original, width),
      finish: () => this.finishResize(),
      clicked: (columnId, original) => this.handOverToMode(columnId, original),
    });
    if (isDevMode()) {
      effect(
        () => {
          if (this.drag.isPressing() && this.mode.isOn()) {
            console.warn('wj-grid: a resize press and resize mode are on at once');
          }
        },
        { injector: port.injector },
      );
    }
  }

  isActive(): boolean {
    return this.drag.isPressing() || this.mode.isOn();
  }

  columnId(): string | null {
    return this.drag.columnId() ?? this.mode.columnId();
  }

  /**
   * Without a gesture, Ctrl+Enter (Cmd+Enter) on a resizable header enters resize mode. A
   * press and resize mode take every key: during a press Escape cancels a drag and
   * every other key waits; resize mode goes through the key table.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    if (this.drag.isPressing()) {
      return this.drag.onKey(event);
    }
    if (this.mode.isOn()) {
      this.runModeOutcome(this.mode.onKey(event));
      return 'stop';
    }
    return this.mode.onShortcut(event);
  }

  /**
   * `commit` keeps what the gesture shows, as a release or a confirm would; `cancel` drops it
   * silently. Neither enters resize mode.
   */
  end(how: 'commit' | 'cancel'): void {
    if (this.drag.isPressing()) {
      this.drag.end(how);
    } else if (how === 'commit') {
      this.confirmResize();
    } else {
      this.finishResize();
    }
  }

  /**
   * A press in resize mode, off the handles: a primary press in the header row places
   * the edge there and confirms; any other press confirms. A press on a handle is the handle's
   * own (`onHandlePointerDown`). Returns whether the edge was placed.
   */
  override onPointerDownElsewhere(event: PointerEvent): boolean {
    if (!this.mode.isOn() || (event.target as Element).closest('.resize-handle')) {
      return false;
    }
    const placed = this.mode.placeEdge(event);
    this.confirmResize();
    return placed;
  }

  /** A drag resizes the header row on every frame: nothing needs a new measure then. */
  override onHostResize(): boolean {
    return !this.drag.isDragging();
  }

  /** Focus left the header in resize mode: the width shown is kept. */
  override onFocusLeft(focused: Element | null): void {
    if (this.mode.isFocusOutside(focused)) {
      this.confirmResize();
    }
  }

  /** No tooltip while a width draft is shown: it would cover the edge. */
  override suppressesTooltip(): boolean {
    return this.port.columnModel.draft() !== null;
  }

  /** A press on a resize handle: Pressed, then Dragging past the threshold, until it ends. */
  onHandlePointerDown(event: PointerEvent, columnId: string): void {
    if (!this.drag.accepts(event)) {
      return;
    }
    const column = this.widths.columnOf(columnId);
    if (!column) {
      return;
    }
    const endedOtherGesture = this.settleBeforePress();
    if (endedOtherGesture) {
      return;
    }
    this.drag.start(event, columnId, this.widths.currentWidth(column));
  }

  /**
   * A double-click on a handle fits the column and confirms. Its clicks entered
   * resize mode, and the second confirmed the first: the entry announcement is dropped, so only
   * the fit is announced. Ignored when either press dragged.
   */
  onHandleDblClick(columnId: string): void {
    const column = this.widths.columnOf(columnId);
    if (!column || this.drag.isPressing() || !this.drag.canFitOnDoubleClick()) {
      return;
    }
    const original = this.mode.originalFor(columnId) ?? this.widths.currentWidth(column);
    this.fitColumn(column, original, 'now');
  }

  enterResizeMode(column: WjGridResolvedColumn<T>, width: number, announce: AnnounceTiming): void {
    this.mode.enter(column, width, announce);
  }

  /** Ends resize mode, writing the shown width if it changed. */
  confirmResize(): void {
    this.runModeOutcome(this.mode.confirm());
  }

  /**
   * Fits a column and writes the width if it differs from `original` (the same
   * width as End in resize mode). Ends any gesture.
   */
  fitColumn(column: WjGridResolvedColumn<T>, original: number, announce: AnnounceTiming): void {
    const width = this.widths.fitWidth(column);
    if (width === null) {
      return;
    }
    if (width !== original) {
      this.port.columnModel.resize(column.id, width);
    }
    this.finishResize();
    this.widths.say(
      () => this.port.intl.texts().widthFitted(column.header, this.widths.share(width)),
      announce,
    );
  }

  /** Removes a column's entry, so it goes back to its declared sizing. */
  resetWidth(column: WjGridResolvedColumn<T>, announce: AnnounceTiming = 'now'): void {
    this.port.columnModel.resetWidth(column.id);
    this.finishResize();
    this.widths.say(() => this.port.intl.texts().widthReset(column.header), announce);
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write;
   * entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    this.port.columnModel.resetAllWidths();
    this.finishResize();
    this.widths.say(() => this.port.intl.texts().widthsReset, 'after-focus-move');
  }

  offersItems(column: WjGridColumn<T>): boolean {
    return !!column.resizable;
  }

  /** Resize, Fit, Reset width and Reset all widths. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return widthMenuItems(
      column.source,
      this.port.columns(),
      this.port.columnModel.widths(),
      this.port.intl.texts(),
    );
  }

  /** The width items, announced after focus is back on the header. */
  runMenuItem(columnId: string, id: string): void {
    const column = this.widths.columnOf(columnId);
    if (!column) {
      return;
    }
    switch (id as WidthItemId) {
      case 'resize':
        this.enterResizeMode(column, this.widths.currentWidth(column), 'now');
        break;
      case 'fit':
        this.fitColumn(column, this.widths.currentWidth(column), 'after-focus-move');
        break;
      case 'reset-width':
        this.resetWidth(column, 'after-focus-move');
        break;
      case 'reset-all-widths':
        this.resetAllWidths();
        break;
    }
  }

  /**
   * Leaves resize mode and shows `widths` again. A press is left alone: every press path clears
   * its own press.
   */
  finishResize(): void {
    this.port.announcer.cancel();
    this.mode.leave();
    this.port.gate.clear();
    this.port.columnModel.clearDraft();
    if (this.port.injector.get(DestroyRef).destroyed) {
      // The grid is being destroyed (a gesture cancelled on destroy): nothing renders again.
      return;
    }
    // The tooltip was held back during the gesture: offer it again on the focused header.
    afterNextRender(
      () => {
        const focused = this.port.host.ownerDocument.activeElement;
        const cell = this.port.focus.holds() ? this.port.ownCell(focused) : null;
        const truncated = cell === focused ? this.port.cellTooltip.tooltipTarget(cell) : null;
        if (truncated && !this.port.columnModel.draft()) {
          this.port.cellTooltip.showTooltip(truncated, 'focus');
        }
      },
      { injector: this.port.injector },
    );
  }

  /**
   * A click on a handle: resize mode, on the header that now holds focus. The mode first, so the
   * focus move does not open the tooltip. The press is still set and is cleared after this
   * returns, so no reader sees the grid idle in between.
   */
  private handOverToMode(columnId: string, original: number): void {
    const index = this.port.columnModel.resolved().findIndex((column) => column.id === columnId);
    if (index < 0) {
      return;
    }
    const column = this.port.columnModel.resolved()[index];
    this.mode.enter(column, original, 'after-focus-move');
    this.port.focus.activate({ row: 0, column: index });
    this.port.headerCellOf(columnId)?.focus({ preventScroll: true });
  }

  /**
   * Whether a press on a handle ended another gesture (move mode), which is all it does. A press in
   * resize mode confirms the mode first, and goes on; the host's own pointerdown, which runs after
   * this one, leaves handles alone.
   */
  private settleBeforePress(): boolean {
    if (this.port.gestures.busy() && !this.isActive()) {
      this.port.gestures.endGesture('commit');
      return true;
    }
    if (this.mode.isOn()) {
      this.confirmResize();
    }
    return false;
  }

  /** Writes a finished resize to `widths`, once, and announces it; an unchanged width is silent. */
  private commit(columnId: string, original: number, width: number): void {
    if (width !== original) {
      this.port.columnModel.resize(columnId, width);
      this.port.announcer.announce(
        this.port.intl
          .texts()
          .widthSet(this.port.columnModel.headerOf(columnId), this.widths.share(width)),
      );
    }
    this.finishResize();
  }

  /** What resize mode asked for after a key, a confirm or a press. */
  private runModeOutcome(outcome: ModeOutcome<T>): void {
    switch (outcome.kind) {
      case 'none':
        break;
      case 'finish':
        this.finishResize();
        break;
      case 'commit':
        this.commit(outcome.columnId, outcome.original, outcome.width);
        break;
      case 'reset':
        this.resetWidth(outcome.column);
        break;
    }
  }
}
