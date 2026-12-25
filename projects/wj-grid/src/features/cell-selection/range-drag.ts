import { signal } from '@angular/core';
import type { CellPage } from '../../core/contracts/cell-selection-port';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { RangeDragPort } from '../../core/contracts/range-drag-port';
import { capturePointer, releasePointer } from '../../core/logic/capture-pointer';
import type { CellPlace } from '../../core/logic/cell-range';
import { isInWidget } from '../../core/logic/grid-widgets';

/** A press of the mouse on a data cell. Mutated in place while it lasts. */
interface CellPress {
  readonly pressed: CellPlace;
  /** What `pressed` counts by. */
  readonly page: CellPage;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  /** Where the drag started from; set with it. */
  anchor: CellPlace;
  x: number;
  y: number;
  frame: number;
  lastTime: number;
  detach: () => void;
}

/**
 * Marking cells by dragging the mouse over them (#276, D4). Until the pointer is in another cell
 * the press is no gesture, and the browser marks text as usual.
 */
export class RangeDrag extends GestureOwnerBase {
  private press: CellPress | null = null;

  private readonly dragging = signal(false);

  constructor(private readonly port: RangeDragPort) {
    super();
  }

  isActive(): boolean {
    return this.dragging();
  }

  columnId(): string | null {
    return null;
  }

  /** While a range is marked too: a tooltip would cover it, and take its Escape. */
  override suppressesTooltip(): boolean {
    return this.dragging() || this.port.selection.hasRange();
  }

  onKey(event: KeyboardEvent): KeyOutcome {
    event.preventDefault();
    if (event.key === 'Escape') {
      this.end('cancel');
    }
    return 'stop';
  }

  end(how: 'commit' | 'cancel'): void {
    if (!this.dragging()) {
      return;
    }
    this.stop();
    if (how === 'commit') {
      this.port.selection.commit();
    } else {
      this.port.selection.restore();
    }
  }

  /** A press that may become a drag. */
  onPointerDown(event: PointerEvent, cell: HTMLElement | null): void {
    this.stop();
    const isMainPress = event.pointerType === 'mouse' && event.button === 0 && event.isPrimary;
    if (!isMainPress || !cell || this.port.gestures.busy()) {
      return;
    }
    const pressed = this.port.selection.placeOfCell(cell);
    if (!pressed || isInWidget(event.target as Element, cell)) {
      return;
    }
    this.press = {
      pressed,
      page: this.port.selection.page(),
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      anchor: pressed,
      x: event.clientX,
      y: event.clientY,
      frame: 0,
      lastTime: 0,
      detach: this.listen(),
    };
  }

  /** The grid goes away. */
  destroy(): void {
    this.stop();
  }

  /** On the document: the button may be let go outside the grid. */
  private listen(): () => void {
    const { host } = this.port;
    const page = host.ownerDocument;
    const listeners = new AbortController();
    const { signal } = listeners;
    page.addEventListener('pointermove', (event) => this.onMove(event), { signal });
    page.addEventListener('pointerup', (event) => this.onEnd(event), { signal });
    page.addEventListener('pointercancel', (event) => this.onEnd(event), { signal });
    host.addEventListener('lostpointercapture', (event) => this.onEnd(event), { signal });
    // The browser would drag text that is marked already, and take the pointer away.
    host.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
    return () => listeners.abort();
  }

  private onMove(event: PointerEvent): void {
    const { press } = this;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    const isOldPlace = !this.dragging() && this.port.selection.page() !== press.page;
    if (event.buttons === 0 || isOldPlace) {
      this.onEnd(event);
      return;
    }
    press.x = event.clientX;
    press.y = event.clientY;
    const distance = Math.hypot(press.x - press.startX, press.y - press.startY);
    if (!this.dragging() && distance >= DRAG_THRESHOLD && this.isInAnotherCell(press)) {
      this.start(press);
    }
  }

  private isInAnotherCell(press: CellPress): boolean {
    const cell = this.port.cells.nearest(press.x, press.y, press.pressed);
    return (
      cell !== null && (cell.row !== press.pressed.row || cell.column !== press.pressed.column)
    );
  }

  private start(press: CellPress): void {
    const { host, selection } = this.port;
    press.anchor = selection.anchorFor(press.pressed);
    press.lastTime = performance.now();
    this.dragging.set(true);
    this.port.cellTooltip.hideTooltip();
    host.ownerDocument.getSelection()?.removeAllRanges();
    capturePointer(host, press.pointerId);
    this.follow(press);
    press.frame = requestAnimationFrame((time) => this.onFrame(press, time));
  }

  private onFrame(press: CellPress, time: number): void {
    if (this.press !== press) {
      return;
    }
    if (!this.port.selection.isPreviewing()) {
      // The rows or the columns changed: the range is gone, and the drag with it.
      this.stop();
      return;
    }
    const elapsed = Math.max(0, time - press.lastTime);
    press.lastTime = time;
    this.port.cells.scrollAtEdge(press.x, press.y, press.anchor, elapsed);
    this.follow(press);
    press.frame = requestAnimationFrame((next) => this.onFrame(press, next));
  }

  /** The end of the range goes to the cell under the pointer. */
  private follow(press: CellPress): void {
    const cell = this.port.cells.nearest(press.x, press.y, press.anchor);
    if (cell) {
      this.port.selection.preview(press.anchor, cell);
    }
  }

  /** The button is up, or the pointer was taken away: what is marked stays. */
  private onEnd(event: PointerEvent): void {
    if (this.press?.pointerId !== event.pointerId) {
      return;
    }
    if (this.dragging()) {
      this.end('commit');
    } else {
      this.stop();
    }
  }

  private stop(): void {
    const { press } = this;
    if (!press) {
      return;
    }
    this.press = null;
    press.detach();
    cancelAnimationFrame(press.frame);
    if (this.dragging()) {
      this.dragging.set(false);
      this.port.gate.swallowNext();
      releasePointer(this.port.host, press.pointerId);
    }
  }
}
