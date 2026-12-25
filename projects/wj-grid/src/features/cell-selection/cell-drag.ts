import { signal } from '@angular/core';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { CellDragPort } from '../../core/contracts/range-drag-port';
import { capturePointer, releasePointer } from '../../core/logic/capture-pointer';
import type { CellPlace } from '../../core/logic/cell-range';

/** A press of the mouse that may become a drag over cells. Mutated in place while it lasts. */
interface CellPress {
  /** Where the drag starts: its side of the pinned columns does not scroll sideways. */
  anchor: CellPlace;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  x: number;
  y: number;
  frame: number;
  lastTime: number;
  readonly detach: () => void;
}

/**
 * What the drags of the mouse over cells share (#276, D4): the press followed on the document, the
 * threshold, the pointer capture, and one frame loop that scrolls at the edges and follows the
 * pointer. A drag says when it starts, what it does with the cell under the pointer, and how it ends.
 */
export abstract class CellDrag<P extends CellDragPort> extends GestureOwnerBase {
  private press: CellPress | null = null;

  protected readonly dragging = signal(false);

  constructor(protected readonly port: P) {
    super();
  }

  /** Whether what the press or the drag started from is still there. */
  protected abstract isValid(): boolean;

  /** Whether the press, past the threshold, is a drag now that the pointer is on `cell`. */
  protected abstract isDragTo(cell: CellPlace): boolean;

  /** The drag starts; returns the cell it starts from. */
  protected abstract begin(): CellPlace;

  /** The pointer is on, or nearest to, `cell`; called once per frame. */
  protected abstract follow(cell: CellPlace): void;

  /** The drag is over, and no longer active. */
  protected abstract finish(how: 'commit' | 'cancel'): void;

  /** The rows or columns changed under the drag: it ends without a word. */
  protected abstract abandon(): void;

  isActive(): boolean {
    return this.dragging();
  }

  columnId(): string | null {
    return null;
  }

  override suppressesTooltip(): boolean {
    return this.dragging();
  }

  onKey(event: KeyboardEvent): KeyOutcome {
    event.preventDefault();
    if (event.key === 'Escape') {
      this.end('cancel');
    }
    return 'stop';
  }

  end(how: 'commit' | 'cancel'): void {
    if (this.dragging()) {
      this.stop();
      this.finish(how);
    }
  }

  /** A press that is not yet a drag becomes something else, such as a menu (#278). */
  giveUpPress(): void {
    if (!this.dragging()) {
      this.stop();
    }
  }

  /** The grid goes away. */
  destroy(): void {
    this.stop();
  }

  /** A press of the main mouse button, while no gesture runs. */
  protected isMainPress(event: PointerEvent): boolean {
    return (
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      event.isPrimary &&
      !this.port.gestures.busy()
    );
  }

  /** Follows a press on `cell`. */
  protected watch(event: PointerEvent, cell: CellPlace): void {
    this.stop();
    this.press = {
      anchor: cell,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      frame: 0,
      lastTime: 0,
      detach: this.listen(),
    };
  }

  /** Gives up a press or a drag, with nothing else done. */
  protected stop(): void {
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

  /** On the document: the button may be let go outside the grid. */
  private listen(): () => void {
    const { host } = this.port;
    const page = host.ownerDocument;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    page.addEventListener('pointermove', (event) => this.onMove(event), options);
    page.addEventListener('pointerup', (event) => this.onUp(event), options);
    page.addEventListener('pointercancel', (event) => this.onLost(event), options);
    host.addEventListener('lostpointercapture', (event) => this.onLost(event), options);
    // The browser would drag text that is marked already, and take the pointer away.
    host.addEventListener('dragstart', (event) => event.preventDefault(), options);
    return () => listeners.abort();
  }

  private onMove(event: PointerEvent): void {
    const { press } = this;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    if (event.buttons === 0) {
      this.onLost(event);
      return;
    }
    press.x = event.clientX;
    press.y = event.clientY;
    if (this.dragging()) {
      return;
    }
    if (!this.isValid()) {
      this.stop();
      return;
    }
    const distance = Math.hypot(press.x - press.startX, press.y - press.startY);
    if (distance < DRAG_THRESHOLD) {
      return;
    }
    const cell = this.cellUnder(press);
    if (cell && this.isDragTo(cell)) {
      this.start(press);
    }
  }

  private start(press: CellPress): void {
    const { host } = this.port;
    press.anchor = this.begin();
    press.lastTime = performance.now();
    this.dragging.set(true);
    this.port.cellTooltip.hideTooltip();
    host.ownerDocument.getSelection()?.removeAllRanges();
    capturePointer(host, press.pointerId);
    this.followPointer(press);
    press.frame = requestAnimationFrame((time) => this.onFrame(press, time));
  }

  private onFrame(press: CellPress, time: number): void {
    if (this.press !== press) {
      return;
    }
    if (!this.isValid()) {
      this.stop();
      this.abandon();
      return;
    }
    const elapsed = Math.max(0, time - press.lastTime);
    press.lastTime = time;
    this.port.cells.scrollAtEdge(press.x, press.y, press.anchor, elapsed);
    this.followPointer(press);
    press.frame = requestAnimationFrame((next) => this.onFrame(press, next));
  }

  private followPointer(press: CellPress): void {
    const cell = this.cellUnder(press);
    if (cell) {
      this.follow(cell);
    }
  }

  private cellUnder(press: CellPress): CellPlace | null {
    return this.port.cells.nearest(press.x, press.y, press.anchor);
  }

  /** The button is up: a drag does what it shows. */
  private onUp(event: PointerEvent): void {
    this.onEnd(event, 'commit');
  }

  /** The pointer was taken away. */
  private onLost(event: PointerEvent): void {
    this.onEnd(event, this.outcomeWhenLost);
  }

  /** What a drag whose pointer is lost does. */
  protected abstract readonly outcomeWhenLost: 'commit' | 'cancel';

  private onEnd(event: PointerEvent, how: 'commit' | 'cancel'): void {
    if (this.press?.pointerId !== event.pointerId) {
      return;
    }
    if (this.dragging()) {
      this.end(how);
    } else {
      this.stop();
    }
  }
}
