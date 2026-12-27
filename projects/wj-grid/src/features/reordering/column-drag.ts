import { computed, signal } from '@angular/core';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { MoveUnit, nearestPlacement, originOf } from '../../core/logic/column-moves';
import { HeaderBounds, MoveTarget, edgeScrollStep } from '../../core/logic/column-order';
import { capturePointer, releasePointer } from '../../core/logic/capture-pointer';
import { clamp } from '../../core/logic/clamp';
import { pinSideOf } from '../../core/logic/pin-layout';
import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import type { ColumnPress } from './column-press';

/** The band along each edge of the grid where a column drag scrolls it sideways, in rem. */
const EDGE_SCROLL_ZONE = 3;
/** Half the width of the drop line of a column drag, in rem, as `.drop-line` draws it. */
const DROP_LINE_HALF = 0.0625;

/**
 * Moving a column by dragging its header with the mouse: the threshold, the
 * drop line, edge scroll and every way a drag is cancelled. With pinned columns
 * a drag stays inside the column's pin side, and the edge scroll starts at the inner edges of
 * the stuck areas.
 */
export class ColumnDrag<T> extends GestureOwnerBase {
  /**
   * A column drag under way, with the content x of its drop line, or null while the drop
   * would change nothing; null outside a drag.
   */
  readonly columnDrag = signal<{ line: number | null } | null>(null);

  /** The drop line in rem: its offset from the content's left edge and its top; CSS sizes it. */
  readonly dropLine = computed(() => {
    const line = this.columnDrag()?.line;
    if (line === undefined || line === null) {
      return null;
    }
    const rem = this.port.rootFontSize();
    return {
      left: line / rem,
      top: this.port.scrollTop() / rem,
    };
  });

  /** The mouse press on a header under way. Mutated in place, so identity tells it is the same. */
  private readonly press = signal<ColumnPress | null>(null);

  constructor(private readonly port: ColumnDragPort<T>) {
    super();
  }

  /** The mouse press on a header under way, or null. */
  get movePress(): ColumnPress | null {
    return this.press();
  }

  isActive(): boolean {
    return this.press() !== null;
  }

  columnId(): string | null {
    return this.press()?.columnId ?? null;
  }

  /**
   * A mouse is down on a header: Escape ends the press or cancels its drag, every other key waits.
   * The press given up with Escape does not sort.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const press = this.press();
    event.preventDefault();
    if (event.key === 'Escape' && press) {
      if (press.dragging) {
        this.cancelColumnDrag();
      } else {
        this.endColumnPress();
      }
      this.port.gate.swallowNext();
    }
    return 'stop';
  }

  /** `commit` drops a drag where the pointer is, as a release would; `cancel` drops nothing. */
  end(how: 'commit' | 'cancel'): void {
    const press = this.press();
    if (!press) {
      return;
    }
    const target = how === 'commit' && press.dragging ? this.dropAt(press, press.lastX) : null;
    this.endColumnPress();
    if (target) {
      this.dropUnit(press, target);
    }
  }

  /** The header boundaries of a column drag no longer hold: the drag is cancelled. */
  override onHostResize(): boolean {
    if (this.press()?.dragging) {
      this.cancelColumnDrag();
    }
    return true;
  }

  /** A press that is not yet a drag becomes something else, such as a menu (#278). */
  giveUpPress(): void {
    if (this.press() && !this.press()?.dragging) {
      this.endColumnPress();
    }
  }

  /** No tooltip while a column drag is shown. */
  override suppressesTooltip(): boolean {
    return this.columnDrag() !== null;
  }

  /**
   * Starts a press that can drag a column or a group: a primary mouse press on a header or a
   * group cell, outside its no-sort parts (the collapse toggle), with `reorderColumns` and no
   * other gesture. Touch and pen move columns through move mode and the chooser. Returns whether
   * it started.
   */
  startColumnPress(event: PointerEvent, cell: HTMLElement): boolean {
    if (!this.canStartPress(event, cell)) {
      return false;
    }
    const unit = this.unitPressed(cell);
    if (!unit) {
      return false;
    }
    capturePointer(cell, event.pointerId);
    this.press.set({
      unit,
      columnId: originOf(unit),
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      header: cell,
      frame: 0,
      lastTime: 0,
      dragging: false,
      bounds: [],
      placements: [],
      stuck: false,
      detach: this.listenToPointer(cell),
    });
    return true;
  }

  /**
   * What a press on `cell` moves: the column of a header, or the group of a group cell from its
   * first shown column (#447, D9); null for any other cell.
   */
  private unitPressed(cell: HTMLElement): MoveUnit | null {
    const resolved = this.port.columnModel.resolved();
    if (cell.dataset['row'] === '0') {
      const column = resolved[Number(cell.dataset['col'])];
      return column ? { kind: 'column', id: column.id } : null;
    }
    const key = cell.dataset['wjGridGroup'];
    const group = this.port.columnModel
      .headerPlan()
      .groupRows.flat()
      .find((item) => item.kind === 'group' && item.key === key);
    const origin = group && resolved[group.firstColumn];
    return group?.kind === 'group' && origin
      ? { kind: 'group', groupId: group.groupId, originId: origin.id }
      : null;
  }

  /**
   * A main-button mouse press on a header or a group cell, outside its controls and resize
   * handle, while the grid reorders columns and no other gesture runs.
   */
  private canStartPress(event: PointerEvent, cell: HTMLElement): boolean {
    return (
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      event.isPrimary &&
      this.port.reorderColumns() &&
      !this.port.gestures.busy() &&
      (cell.dataset['row'] === '0' || cell.dataset['wjGridGroup'] !== undefined) &&
      !(event.target as Element).closest('[data-wj-grid-no-sort], .resize-handle')
    );
  }

  /** Follows the pointer on the header; returns what removes the listeners. */
  private listenToPointer(cell: HTMLElement): () => void {
    const move = (event: PointerEvent): void => this.onColumnMove(event);
    const up = (event: PointerEvent): void => this.onColumnUp(event);
    const cancel = (event: PointerEvent): void => this.onColumnCancel(event);
    cell.addEventListener('pointermove', move);
    cell.addEventListener('pointerup', up);
    cell.addEventListener('pointercancel', cancel);
    cell.addEventListener('lostpointercapture', cancel);
    return () => {
      cell.removeEventListener('pointermove', move);
      cell.removeEventListener('pointerup', up);
      cell.removeEventListener('pointercancel', cancel);
      cell.removeEventListener('lostpointercapture', cancel);
    };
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
    press.stuck = this.port.columnModel.pinLayout().side.has(press.columnId);
    press.bounds = this.headerBounds(press.columnId, press.stuck);
    press.placements = this.port.columnModel.legalPlacements(press.unit);
    press.lastTime = performance.now();
    this.port.cellTooltip.hideTooltip();
    this.columnDrag.set({ line: null });
    press.frame = requestAnimationFrame((time) => this.dragFrame(press, time));
  }

  /**
   * One frame of a drag: near an inner edge the grid scrolls, by the time since the last frame,
   * then the drop target is recomputed from the latest pointer x. A stuck side never scrolls
   * the grid: its line follows the scroll instead.
   */
  private dragFrame(press: ColumnPress, time: number): void {
    press.frame = 0;
    if (this.movePress !== press) {
      return;
    }
    const elapsed = Math.max(0, time - press.lastTime);
    press.lastTime = time;
    if (!press.stuck) {
      const { left, right } = this.scrollingBox();
      const step = edgeScrollStep(
        press.lastX,
        left,
        right,
        EDGE_SCROLL_ZONE * this.port.rootFontSize(),
        elapsed,
      );
      if (step !== 0) {
        this.port.host.scrollLeft += step;
      }
    }
    const target = this.dropAt(press, press.lastX);
    const line = target ? this.lineOf(press, target) : null;
    if (this.columnDrag()?.line !== line) {
      this.columnDrag.set({ line });
    }
    press.frame = requestAnimationFrame((time) => this.dragFrame(press, time));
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
      this.dropUnit(press, target);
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
      this.port.announcer.announce(this.port.moving.unitText('cancelled', press.unit));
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
    this.press.set(null);
    this.columnDrag.set(null);
    cancelAnimationFrame(press.frame);
    press.detach();
    releasePointer(press.header, press.pointerId);
    if (press.dragging) {
      this.port.gate.swallowNext();
    }
    return press;
  }

  /**
   * Writes the order with the unit moved to `target`, once, and announces its place. Nothing moves
   * when the app took the column at `target` away during the drag.
   */
  private dropUnit(press: { unit: MoveUnit; columnId: string }, target: MoveTarget): void {
    const { columnModel, announcer, moving } = this.port;
    if (!columnModel.resolved().some(({ id }) => id === target.anchorId)) {
      announcer.announce(moving.unitText('cancelled', press.unit));
      return;
    }
    columnModel.move([...columnModel.orderWith(press.unit, target)]);
    announcer.announce(moving.unitText('moved', press.unit));
  }

  /**
   * The drop target for a pointer at viewport x `clientX`: the legal place nearest it (D9), or
   * null when that is the unit's own place.
   */
  dropAt(press: ColumnPress, clientX: number): MoveTarget | null {
    const x = clientX - this.visibleBox().left + (press.stuck ? 0 : this.port.host.scrollLeft);
    return nearestPlacement(press.placements, press.bounds, x, this.port.isRtl())?.target ?? null;
  }

  /** The visible box of the grid in viewport x: its padding box, without the scrollbar. */
  private visibleBox(): { left: number; right: number } {
    const left = this.port.host.getBoundingClientRect().left + this.port.host.clientLeft;
    return { left, right: left + this.port.host.clientWidth };
  }

  /**
   * The part of the visible box the scrolling columns show in, in viewport x: inside the stuck
   * areas, so the edge scroll starts at their inner edges.
   */
  private scrollingBox(): { left: number; right: number } {
    const { left, right } = this.visibleBox();
    const [start, end] = this.stuckInsets();
    return { left: left + start, right: right - end };
  }

  /** The stuck widths at the left and at the right of the grid, in px. */
  private stuckInsets(): [number, number] {
    const layout = this.port.columnModel.pinLayout();
    const rem = this.port.rootFontSize();
    const [left, right] = this.port.isRtl()
      ? [layout.end, layout.start]
      : [layout.start, layout.end];
    return [left * rem, right * rem];
  }

  /**
   * The edges of the shown headers of the column's pin side, so a drag never leaves
   * it: x from the left edge of the grid's padding box, at scroll 0 for a side that scrolls (so
   * they hold while the grid scrolls, and are negative past it in RTL, where `scrollLeft` is), as
   * seen for a stuck side.
   */
  private headerBounds(columnId: string, stuck: boolean): HeaderBounds[] {
    const origin = this.visibleBox().left - (stuck ? 0 : this.port.host.scrollLeft);
    const ids = this.port.columnModel.resolved().map((column) => column.id);
    const ownSide = pinSideOf(ids, this.port.columnModel.chosenSides(), columnId);
    const bounds: HeaderBounds[] = [];
    for (const column of this.port.columnModel.resolved()) {
      if (!ownSide.has(column.id)) {
        continue;
      }
      const rect = this.port.headerCellOf(column.id)?.getBoundingClientRect();
      if (rect) {
        bounds.push({ id: column.id, left: rect.left - origin, right: rect.right - origin });
      }
    }
    return bounds;
  }

  /**
   * The content x of the drop line. A stuck side's line is placed where its headers are seen,
   * at the current scroll; a scrolling side's line stays out of the stuck areas, which cover it.
   */
  private lineOf(press: ColumnPress, target: MoveTarget): number | null {
    const line = this.lineAt(press.bounds, target);
    const scroll = this.port.host.scrollLeft;
    if (line === null) {
      return null;
    }
    if (press.stuck) {
      return line + scroll;
    }
    const [left, right] = this.stuckInsets();
    const half = DROP_LINE_HALF * this.port.rootFontSize();
    const min = left > 0 ? scroll + left + half : -Infinity;
    const max = right > 0 ? scroll + this.port.host.clientWidth - right - half : Infinity;
    return clamp(line, min, max);
  }

  /**
   * The x of the drop line in the bounds' coordinates: the anchor's edge on the side of the
   * drop, kept inside the side's headers so the line never widens what scrolls.
   */
  private lineAt(bounds: readonly HeaderBounds[], target: MoveTarget): number | null {
    const anchor = bounds.find((bound) => bound.id === target.anchorId);
    if (!anchor) {
      return null;
    }
    const leading = target.side === 'before';
    const edge = leading !== this.port.isRtl() ? anchor.left : anchor.right;
    const half = DROP_LINE_HALF * this.port.rootFontSize();
    const start = Math.min(...bounds.map((bound) => bound.left)) + half;
    const end = Math.max(...bounds.map((bound) => bound.right)) - half;
    return clamp(edge, start, end);
  }
}
