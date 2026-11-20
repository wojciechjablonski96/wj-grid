import { computed, signal } from '@angular/core';
import { ColumnPress, DRAG_THRESHOLD, Gesture, IDLE } from './gesture';
import { HeaderBounds, MoveTarget, dropTarget, edgeScrollStep, move } from './column-order';
import { clamp } from './grid-navigation';
import type { GridContext } from './grid-context';

/** The band along each edge of the grid where a column drag scrolls it sideways, in rem (§ 9). */
const EDGE_SCROLL_ZONE = 3;
/** Half the width of the drop line of a column drag, in rem, as `.drop-line` draws it. */
const DROP_LINE_HALF = 0.0625;

/**
 * Moving a column by dragging its header with the mouse (#262, § 9, D6): the threshold, the
 * drop line, edge scroll and every way a drag is cancelled.
 */
export class ColumnDrag<T> {
  /**
   * A column drag under way (§ 9), with the content x of its drop line, or null while the drop
   * would change nothing; null outside a drag.
   */
  readonly columnDrag = signal<{ line: number | null } | null>(null);

  /** The drop line in rem: its offset from the content's left edge, its top and its height. */
  readonly dropLine = computed(() => {
    const line = this.columnDrag()?.line;
    if (line === undefined || line === null) {
      return null;
    }
    const rem = this.grid.rootFontSize();
    return {
      left: line / rem,
      top: this.grid.scrollTop() / rem,
      height: this.grid.viewportHeight() / rem,
    };
  });

  constructor(private readonly grid: GridContext<T>) {}

  /** The mouse press on a header under way, or null. */
  get movePress(): Extract<Gesture, { kind: 'move-press' }> | null {
    const gesture = this.grid.gesture();
    return gesture.kind === 'move-press' ? gesture : null;
  }

  /**
   * Starts a press that can drag a column (D6): a primary mouse press on a header, outside its
   * no-sort parts, with `reorderColumns` and no other gesture. Touch and pen move columns
   * through move mode and the chooser. Returns whether it started.
   */
  startColumnPress(event: PointerEvent, cell: HTMLElement): boolean {
    const target = event.target as Element;
    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0 ||
      !event.isPrimary ||
      !this.grid.reorderColumns() ||
      // Dragging across stuck columns comes with #263 PR 3; until then move mode and the chooser.
      this.grid.pinLayout().side.size > 0 ||
      this.grid.gesture().kind !== 'idle' ||
      cell.dataset['row'] !== '0' ||
      target.closest('[data-wj-grid-no-sort], .resize-handle')
    ) {
      return false;
    }
    const column = this.grid.resolved()[Number(cell.dataset['col'])];
    if (!column) {
      return false;
    }
    try {
      cell.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the listeners below still end the gesture.
    }
    const move = (e: PointerEvent): void => this.onColumnMove(e);
    const up = (e: PointerEvent): void => this.onColumnUp(e);
    const cancel = (e: PointerEvent): void => this.onColumnCancel(e);
    cell.addEventListener('pointermove', move);
    cell.addEventListener('pointerup', up);
    cell.addEventListener('pointercancel', cancel);
    cell.addEventListener('lostpointercapture', cancel);
    this.grid.gesture.set({
      kind: 'move-press',
      columnId: column.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      header: cell,
      frame: 0,
      lastTime: 0,
      dragging: false,
      bounds: [],
      detach: () => {
        cell.removeEventListener('pointermove', move);
        cell.removeEventListener('pointerup', up);
        cell.removeEventListener('pointercancel', cancel);
        cell.removeEventListener('lostpointercapture', cancel);
      },
    });
    return true;
  }

  /** Past the threshold on x the press drags: one frame loop scrolls and places the line. */
  private onColumnMove(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    press.lastX = event.clientX;
    if (press.dragging || Math.abs(event.clientX - press.startX) < DRAG_THRESHOLD) {
      return;
    }
    press.dragging = true;
    press.bounds = this.headerBounds();
    press.lastTime = performance.now();
    this.grid.cellTooltip.hideTooltip();
    this.columnDrag.set({ line: null });
    press.frame = requestAnimationFrame((time) => this.dragFrame(press, time));
  }

  /**
   * One frame of a drag: near an edge the grid scrolls, by the time since the last frame, then
   * the drop target is recomputed from the latest pointer x.
   */
  private dragFrame(press: ColumnPress, time: number): void {
    press.frame = 0;
    if (this.movePress !== press) {
      return;
    }
    const { left, right } = this.visibleBox();
    const elapsed = Math.max(0, time - press.lastTime);
    press.lastTime = time;
    const step = edgeScrollStep(
      press.lastX,
      left,
      right,
      EDGE_SCROLL_ZONE * this.grid.rootFontSize(),
      elapsed,
    );
    if (step !== 0) {
      this.grid.host.scrollLeft += step;
    }
    const target = this.dropAt(press, press.lastX);
    const line = target ? this.lineAt(press.bounds, target) : null;
    if (this.columnDrag()?.line !== line) {
      this.columnDrag.set({ line });
    }
    press.frame = requestAnimationFrame((t) => this.dragFrame(press, t));
  }

  /** A release: a drag drops where the pointer is; a press without one lets its click sort. */
  private onColumnUp(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    const target = press.dragging ? this.dropAt(press, event.clientX) : null;
    this.endColumnPress();
    if (target) {
      this.dropColumn(press.columnId, target);
    }
  }

  /** A gesture taken away (pointercancel, lost capture): a drag ends without a write. */
  private onColumnCancel(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    if (press.dragging) {
      this.cancelColumnDrag();
    } else {
      this.endColumnPress();
    }
  }

  /** Ends a drag without a write and says the column stays where it is. */
  cancelColumnDrag(): void {
    const press = this.endColumnPress();
    if (press) {
      this.grid.announcer.announce(
        this.grid.intl.texts().moveCancelled(...this.grid.moving.placeOf(press.columnId)),
      );
    }
  }

  /**
   * Ends a press: its frame, its listeners, its pointer capture and the drop line. After a drag
   * the click that follows does not sort. Returns the press, or null when none was under way.
   */
  endColumnPress(): ColumnPress | null {
    const press = this.movePress;
    if (!press) {
      return null;
    }
    this.grid.gesture.set(IDLE);
    this.columnDrag.set(null);
    cancelAnimationFrame(press.frame);
    press.detach();
    try {
      if (press.header.hasPointerCapture(press.pointerId)) {
        press.header.releasePointerCapture(press.pointerId);
      }
    } catch {
      // The header is gone with its column.
    }
    if (press.dragging) {
      this.grid.placeClick = true;
    }
    return press;
  }

  /** Writes the order with the column moved to `target`, once, and announces its place. */
  dropColumn(columnId: string, target: MoveTarget): void {
    this.grid.order.set([
      ...move(this.grid.effectiveIds(), columnId, target.anchorId, target.side),
    ]);
    this.grid.announcer.announce(
      this.grid.intl.texts().columnMoved(...this.grid.moving.placeOf(columnId)),
    );
  }

  /** The drop target for a pointer at viewport x `clientX`, or null if nothing would change. */
  dropAt(press: ColumnPress, clientX: number): MoveTarget | null {
    const x = clientX - this.visibleBox().left + this.grid.host.scrollLeft;
    return dropTarget(press.bounds, x, this.grid.isRtl(), press.columnId);
  }

  /** The visible box of the grid in viewport x: its padding box, without the scrollbar. */
  private visibleBox(): { left: number; right: number } {
    const left = this.grid.host.getBoundingClientRect().left + this.grid.host.clientLeft;
    return { left, right: left + this.grid.host.clientWidth };
  }

  /**
   * The shown headers' edges in content coordinates: x from the left edge of the grid's padding
   * box at scroll 0, so they hold while the grid scrolls (and are negative past it in RTL, where
   * `scrollLeft` is).
   */
  private headerBounds(): HeaderBounds[] {
    const origin = this.visibleBox().left - this.grid.host.scrollLeft;
    const bounds: HeaderBounds[] = [];
    for (const column of this.grid.resolved()) {
      const rect = this.grid.headerCellOf(column.id)?.getBoundingClientRect();
      if (rect) {
        bounds.push({ id: column.id, left: rect.left - origin, right: rect.right - origin });
      }
    }
    return bounds;
  }

  /**
   * The content x of the drop line: the anchor's edge on the side of the drop, kept inside the
   * header row so the line never widens what scrolls.
   */
  private lineAt(bounds: readonly HeaderBounds[], target: MoveTarget): number | null {
    const anchor = bounds.find((b) => b.id === target.anchorId);
    if (!anchor) {
      return null;
    }
    const leading = target.side === 'before';
    const edge = leading !== this.grid.isRtl() ? anchor.left : anchor.right;
    const half = DROP_LINE_HALF * this.grid.rootFontSize();
    const start = Math.min(...bounds.map((b) => b.left)) + half;
    const end = Math.max(...bounds.map((b) => b.right)) - half;
    return clamp(edge, start, end);
  }
}
