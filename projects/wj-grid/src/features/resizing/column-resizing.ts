import { DestroyRef, afterNextRender, signal } from '@angular/core';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { capturePointer, releasePointer } from '../../core/logic/capture-pointer';
import { isCtrlOrMeta } from '../../core/logic/key-modifiers';
import {
  ResizeEffect,
  applyResizeKey,
  clampWidth,
  measureFit,
  pointerWidth,
} from '../../core/logic/resize-width';
import { clamp } from '../../core/logic/clamp';
import type { WjGridColumn } from '../../core/model/wj-grid-column';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import type { Press } from './press';
import { WidthItemId, widthMenuItems } from './width-menu-items';

/** The resize gesture: a press on a handle, or resize mode with the width it began with. */
/**
 * When a width change is announced: at once, or after the focus move that follows it, which a
 * screen reader reads first.
 */
export type AnnounceTiming = 'now' | 'after-focus-move';

type ResizeGesture =
  | ({ readonly kind: 'press' } & Press)
  | { readonly kind: 'mode'; readonly columnId: string; readonly original: number };

/**
 * Column resizing: dragging a header edge, the double-click fit, keyboard resize mode
 * (Ctrl+Enter), and the resets the header menu offers.
 */
export class ColumnResizing<T> extends GestureOwnerBase implements MenuContributor<T> {
  /**
   * Whether the last two presses on a handle reached Dragging: a double-click that
   * follows a drag does not fit.
   */
  private lastPressDragged = false;

  private previousPressDragged = false;

  /** The gesture under way. A press is mutated in place, so identity tells a callback is its. */
  private readonly gesture = signal<ResizeGesture | null>(null);

  constructor(private readonly port: ResizingPort<T>) {
    super();
  }

  /** The press on a resize handle under way, or null. */
  get pressed(): Extract<ResizeGesture, { kind: 'press' }> | null {
    const gesture = this.gesture();
    return gesture?.kind === 'press' ? gesture : null;
  }

  /** Resize mode: the column and its width before the mode, to cancel. */
  get resizeMode(): Extract<ResizeGesture, { kind: 'mode' }> | null {
    const gesture = this.gesture();
    return gesture?.kind === 'mode' ? gesture : null;
  }

  isActive(): boolean {
    return this.gesture() !== null;
  }

  columnId(): string | null {
    return this.gesture()?.columnId ?? null;
  }

  /**
   * Without a gesture, Ctrl+Enter (Cmd+Enter) on a resizable header enters resize mode. A
   * press and resize mode take every key: during a press Escape cancels a drag and
   * every other key waits; resize mode goes through the key table.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    if (this.gesture() === null) {
      const header = this.activeHeader();
      if (!header?.source.resizable || !isResizeModeShortcut(event)) {
        return 'pass';
      }
      event.preventDefault();
      this.enterResizeMode(header, this.currentWidth(header), 'now');
      return 'stop';
    }
    const press = this.pressed;
    if (!press) {
      this.onResizeKey(event);
      return 'stop';
    }
    event.preventDefault();
    if (event.key === 'Escape') {
      this.cancelPress(press);
    }
    return 'stop';
  }

  /** The column of the active cell when it is a header cell. */
  private activeHeader(): WjGridResolvedColumn<T> | undefined {
    const active = this.port.focus.active();
    return active?.row === 0 ? this.port.columnModel.resolved()[active.column] : undefined;
  }

  /** Escape during a press: the press ends, and a drag puts the width back. */
  private cancelPress(press: Extract<ResizeGesture, { kind: 'press' }>): void {
    this.release();
    if (!press.dragging) {
      return;
    }
    const header = this.port.columnModel.headerOf(press.columnId);
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(header, this.share(press.original)),
    );
    this.finishResize();
  }

  /**
   * `commit` keeps what the gesture shows, as a release or a confirm would; `cancel` drops it
   * silently. Neither enters resize mode.
   */
  end(how: 'commit' | 'cancel'): void {
    const press = this.pressed;
    if (press) {
      this.release();
      if (how === 'cancel') {
        this.finishResize();
      } else if (press.dragging) {
        const width = this.widthAt(press.columnId, press.lastX) ?? press.original;
        this.commit(press.columnId, press.original, width);
      }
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
    const mode = this.resizeMode;
    if (!mode || (event.target as Element).closest('.resize-handle')) {
      return false;
    }
    let placed = false;
    const cell = this.port.ownCell(event.target);
    if (cell?.dataset['row'] === '0' && event.button === 0 && event.isPrimary) {
      const column = this.port.columnModel
        .resolved()
        .find((candidate) => candidate.id === mode.columnId);
      const header = this.port.headerCellOf(mode.columnId);
      if (column && header) {
        this.port.columnModel.setDraft({
          columnId: column.id,
          width: pointerWidth(
            event.clientX,
            header.getBoundingClientRect(),
            this.port.isRtl(),
            this.port.rootFontSize(),
            column.bounds,
          ),
          inMode: true,
        });
        placed = true;
      }
    }
    this.confirmResize();
    return placed;
  }

  /** A drag resizes the header row on every frame: nothing needs a new measure then. */
  override onHostResize(): boolean {
    return !this.pressed?.dragging;
  }

  /** Focus left the header in resize mode: the width shown is kept. */
  override onFocusLeft(focused: Element | null): void {
    const mode = this.resizeMode;
    if (mode && focused !== this.port.headerCellOf(mode.columnId)) {
      this.confirmResize();
    }
  }

  /** No tooltip while a width draft is shown: it would cover the edge. */
  override suppressesTooltip(): boolean {
    return this.port.columnModel.draft() !== null;
  }

  /** A press on a resize handle: Pressed, then Dragging past the threshold, until it ends. */
  onHandlePointerDown(event: PointerEvent, columnId: string): void {
    // A finger resizes through the header menu: on a handle it only pans.
    if (!isPrimaryMousePress(event) || this.pressed) {
      return;
    }
    const column = this.port.columnModel.resolved().find((candidate) => candidate.id === columnId);
    if (!column) {
      return;
    }
    const endedOtherGesture = this.settleOtherGesture();
    if (endedOtherGesture) {
      return;
    }
    const handle = event.currentTarget as HTMLElement;
    capturePointer(handle, event.pointerId);
    this.gesture.set({
      kind: 'press',
      columnId,
      pointerId: event.pointerId,
      startX: event.clientX,
      original: this.currentWidth(column),
      handle,
      frame: 0,
      lastX: event.clientX,
      dragging: false,
      detach: this.listenToPointer(handle),
    });
  }

  /**
   * Whether a press on a handle ended another gesture (move mode), which is all it does. A press in
   * resize mode confirms the mode first, and goes on; the host's own pointerdown, which runs after
   * this one, leaves handles alone.
   */
  private settleOtherGesture(): boolean {
    if (this.port.gestures.busy() && !this.isActive()) {
      this.port.gestures.endGesture('commit');
      return true;
    }
    if (this.resizeMode) {
      this.confirmResize();
    }
    return false;
  }

  /** Follows the pointer on the handle; returns what removes the listeners. */
  private listenToPointer(handle: HTMLElement): () => void {
    const move = (event: PointerEvent): void => this.onHandleMove(event);
    const up = (event: PointerEvent): void => this.onHandleUp(event);
    const cancel = (event: PointerEvent): void => this.onHandleCancel(event);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', cancel);
    handle.addEventListener('lostpointercapture', cancel);
    return () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', cancel);
      handle.removeEventListener('lostpointercapture', cancel);
    };
  }

  private onHandleMove(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    press.lastX = event.clientX;
    if (!press.dragging) {
      if (Math.abs(event.clientX - press.startX) < DRAG_THRESHOLD) {
        return;
      }
      press.dragging = true;
      this.port.cellTooltip.hideTooltip();
      this.port.columnModel.setDraft({
        columnId: press.columnId,
        width: press.original,
        inMode: false,
      });
    }
    // One width per frame, from the latest pointer position.
    press.frame ||= requestAnimationFrame(() => {
      press.frame = 0;
      const width = this.widthAt(press.columnId, press.lastX);
      if (this.pressed === press && width !== null) {
        this.port.columnModel.setDraft({ columnId: press.columnId, width, inMode: false });
      }
    });
  }

  private onHandleUp(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    // The gesture stays active until resize mode replaces it, so no reader sees it idle.
    this.detachPress(press);
    if (press.dragging) {
      this.gesture.set(null);
      const width = this.widthAt(press.columnId, event.clientX) ?? press.original;
      this.commit(press.columnId, press.original, width);
      return;
    }
    // A click on the handle: resize mode, on the header that now holds focus.
    const index = this.port.columnModel
      .resolved()
      .findIndex((column) => column.id === press.columnId);
    if (index < 0) {
      this.gesture.set(null);
      return;
    }
    // The mode first, so the focus move does not open the tooltip.
    const column = this.port.columnModel.resolved()[index];
    this.enterResizeMode(column, press.original, 'after-focus-move');
    this.port.focus.activate({ row: 0, column: index });
    this.port.headerCellOf(press.columnId)?.focus({ preventScroll: true });
  }

  /**
   * A double-click on a handle fits the column and confirms. Its clicks entered
   * resize mode, and the second confirmed the first: the entry announcement is dropped, so only
   * the fit is announced. Ignored when either press dragged.
   */
  onHandleDblClick(columnId: string): void {
    const column = this.port.columnModel.resolved().find((candidate) => candidate.id === columnId);
    const eitherPressDragged = this.lastPressDragged || this.previousPressDragged;
    if (!column || this.pressed || eitherPressDragged) {
      return;
    }
    const original =
      this.resizeMode?.columnId === columnId ? this.resizeMode.original : this.currentWidth(column);
    this.fitColumn(column, original, 'now');
  }

  /**
   * Fits a column and writes the width if it differs from `original` (the same
   * width as End in resize mode). Ends any gesture.
   */
  fitColumn(column: WjGridResolvedColumn<T>, original: number, announce: AnnounceTiming): void {
    const width = this.fitWidth(column);
    if (width === null) {
      return;
    }
    if (width !== original) {
      this.port.columnModel.resize(column.id, width);
    }
    this.finishResize();
    this.say(() => this.port.intl.texts().widthFitted(column.header, this.share(width)), announce);
  }

  private say(text: () => string, timing: AnnounceTiming): void {
    if (timing === 'after-focus-move') {
      this.port.announcer.announceLater(text);
    } else {
      this.port.announcer.announce(text());
    }
  }

  /** A gesture taken away (pointercancel, lost capture): a drag ends without a write. */
  private onHandleCancel(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.release();
    if (press.dragging) {
      this.finishResize();
    }
  }

  /** Ends a press: its frame, its listeners and its pointer capture. */
  release(): void {
    const press = this.pressed;
    if (!press) {
      return;
    }
    this.gesture.set(null);
    this.detachPress(press);
  }

  /** A press's frame, listeners and pointer capture; the gesture itself is left as it is. */
  private detachPress(press: Press): void {
    this.previousPressDragged = this.lastPressDragged;
    this.lastPressDragged = press.dragging;
    cancelAnimationFrame(press.frame);
    press.detach();
    releasePointer(press.handle, press.pointerId);
  }

  /** The width that puts a column's trailing edge at `clientX`, or null if it is not shown. */
  widthAt(columnId: string, clientX: number): number | null {
    const column = this.port.columnModel.resolved().find((candidate) => candidate.id === columnId);
    const header = this.port.headerCellOf(columnId);
    if (!column || !header) {
      return null;
    }
    return pointerWidth(
      clientX,
      header.getBoundingClientRect(),
      this.port.isRtl(),
      this.port.rootFontSize(),
      column.bounds,
    );
  }

  enterResizeMode(column: WjGridResolvedColumn<T>, width: number, announce: AnnounceTiming): void {
    this.port.cellTooltip.hideTooltip();
    // An open menu closes without moving focus.
    this.port.menuStatus.close();
    this.gesture.set({ kind: 'mode', columnId: column.id, original: width });
    this.port.columnModel.setDraft({ columnId: column.id, width, inMode: true });
    this.say(
      () =>
        this.port.intl.texts().resizeStarted(column.header) +
        ' ' +
        this.port.intl.texts().columnWidth(column.header, this.share(width)),
      announce,
    );
  }

  /** A key in resize mode, through the key table. */
  onResizeKey(event: KeyboardEvent): void {
    const mode = this.resizeMode!;
    const draft = this.port.columnModel.draft();
    const column = this.port.columnModel
      .resolved()
      .find((candidate) => candidate.id === mode.columnId);
    if (!column || draft?.columnId !== mode.columnId) {
      this.finishResize();
      return;
    }
    const result = applyResizeKey({ ...mode, draft: draft.width }, event, {
      rtl: this.port.isRtl(),
      bounds: column.bounds,
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const effect = result.effect;
    switch (effect.kind) {
      case 'step':
      case 'limit':
        this.applyStep(column, result.state!.draft, effect);
        break;
      case 'fit':
        this.applyFit(column);
        break;
      case 'reset':
        this.resetWidth(column);
        break;
      case 'confirm':
        this.confirmResize();
        break;
      case 'cancel':
        this.cancelResize(column, mode.original);
        break;
    }
  }

  /** Shows the stepped width; a step is announced after the keys stop, a limit at once. */
  private applyStep(
    column: WjGridResolvedColumn<T>,
    width: number,
    effect: Extract<ResizeEffect, { kind: 'step' | 'limit' }>,
  ): void {
    const texts = this.port.intl.texts();
    const header = column.header;
    this.port.columnModel.setDraft({ columnId: column.id, width, inMode: true });
    if (effect.kind === 'step') {
      this.port.announcer.announceLater(() => texts.columnWidth(header, this.share(width)));
    } else {
      this.port.announcer.announce(
        effect.bound === 'min' ? texts.widthMinimum(header) : texts.widthMaximum(header),
      );
    }
    this.revealEdge(column.id);
  }

  /** A draft, as a step: Escape still restores the width the mode began with. */
  private applyFit(column: WjGridResolvedColumn<T>): void {
    const width = this.fitWidth(column);
    if (width === null) {
      return;
    }
    this.port.columnModel.setDraft({ columnId: column.id, width, inMode: true });
    this.port.announcer.cancel();
    this.port.announcer.announce(
      this.port.intl.texts().widthFitted(column.header, this.share(width)),
    );
    this.revealEdge(column.id);
  }

  private cancelResize(column: WjGridResolvedColumn<T>, original: number): void {
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(column.header, this.share(original)),
    );
    this.finishResize();
  }

  /** Ends resize mode, writing the shown width if it changed. */
  confirmResize(): void {
    const mode = this.resizeMode;
    const draft = this.port.columnModel.draft();
    if (!mode) {
      return;
    }
    if (draft?.columnId === mode.columnId) {
      this.commit(mode.columnId, mode.original, draft.width);
    } else {
      this.finishResize();
    }
  }

  /** Writes a finished resize to `widths`, once, and announces it; an unchanged width is silent. */
  commit(columnId: string, original: number, width: number): void {
    if (width !== original) {
      this.port.columnModel.resize(columnId, width);
      this.port.announcer.announce(
        this.port.intl
          .texts()
          .widthSet(this.port.columnModel.headerOf(columnId), this.share(width)),
      );
    }
    this.finishResize();
  }

  /** Removes a column's entry, so it goes back to its declared sizing. */
  resetWidth(column: WjGridResolvedColumn<T>, announce: AnnounceTiming = 'now'): void {
    this.port.columnModel.resetWidth(column.id);
    this.finishResize();
    this.say(() => this.port.intl.texts().widthReset(column.header), announce);
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write;
   * entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    this.port.columnModel.resetAllWidths();
    this.finishResize();
    this.say(() => this.port.intl.texts().widthsReset, 'after-focus-move');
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
    const column = this.port.columnModel.resolved().find((candidate) => candidate.id === columnId);
    if (!column) {
      return;
    }
    switch (id as WidthItemId) {
      case 'resize':
        this.enterResizeMode(column, this.currentWidth(column), 'now');
        break;
      case 'fit':
        this.fitColumn(column, this.currentWidth(column), 'after-focus-move');
        break;
      case 'reset-width':
        this.resetWidth(column, 'after-focus-move');
        break;
      case 'reset-all-widths':
        this.resetAllWidths();
        break;
    }
  }

  /** Leaves Pressed, Dragging and resize mode, showing `widths` again. */
  finishResize(): void {
    this.port.announcer.cancel();
    if (this.resizeMode) {
      this.gesture.set(null);
    }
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

  /** Scrolls the grid sideways so the edge of the column in resize mode stays in view. */
  private revealEdge(columnId: string): void {
    afterNextRender(
      {
        write: () => {
          const header = this.port.headerCellOf(columnId);
          if (!header) {
            return;
          }
          const box = this.port.host.getBoundingClientRect();
          const rect = header.getBoundingClientRect();
          const start = box.left + this.port.host.clientLeft;
          if (this.port.isRtl()) {
            const overflow = start - rect.left;
            if (overflow > 0) {
              this.port.host.scrollLeft -= overflow;
            }
          } else {
            const overflow = rect.right - (start + this.port.host.clientWidth);
            if (overflow > 0) {
              this.port.host.scrollLeft += overflow;
            }
          }
        },
      },
      { injector: this.port.injector },
    );
  }

  /** A column's width now, in rem: its resized width, else its rendered one, clamped. */
  currentWidth(column: WjGridResolvedColumn<T>): number {
    const resized = this.port.columnModel.resizedWidth(column);
    if (resized !== null) {
      return resized;
    }
    const width = this.port.headerCellOf(column.id)?.getBoundingClientRect().width ?? 0;
    return clampWidth(width / this.port.rootFontSize(), column.bounds);
  }

  /**
   * The width that shows a column's header and rendered cells whole: measured, rounded up,
   * then clamped to the bounds. Rows outside the rendered range are not measured.
   */
  private fitWidth(column: WjGridResolvedColumn<T>): number | null {
    const index = this.port.columnModel.resolved().indexOf(column);
    const header = index < 0 ? null : this.port.cellAt(0, index);
    if (!header) {
      return null;
    }
    const cells = Array.from(
      this.port.host.querySelectorAll<HTMLElement>(`[data-wj-grid-cell][data-col="${index}"]`),
    ).filter((cell) => cell !== header && cell.closest('wj-grid') === this.port.host);
    const width = measureFit(header, cells, this.port.rootFontSize());
    return clamp(width, column.bounds.min, column.bounds.max);
  }

  /** A width as a fraction of the grid's visible width, for the announcements. */
  share(rem: number): number {
    const width = this.port.host.clientWidth;
    return width > 0 ? (rem * this.port.rootFontSize()) / width : 0;
  }
}

/** Ctrl+Enter (Cmd+Enter on macOS), not held, with no other modifier. */
function isResizeModeShortcut(event: KeyboardEvent): boolean {
  return (
    event.key === 'Enter' &&
    isCtrlOrMeta(event) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat
  );
}

/** A press of the main mouse or pen button that nothing has handled yet; not a finger. */
function isPrimaryMousePress(event: PointerEvent): boolean {
  return (
    event.button === 0 &&
    event.isPrimary &&
    !event.defaultPrevented &&
    event.pointerType !== 'touch'
  );
}
