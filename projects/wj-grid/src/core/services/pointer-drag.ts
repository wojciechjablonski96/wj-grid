import { signal } from '@angular/core';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../contracts/gesture-owner';
import type { KeyOutcome } from '../contracts/key-handler';
import type { PointerDragPort } from '../contracts/pointer-drag-port';
import type { ViewportPoint } from '../contracts/row-drag-port';
import { capturePointer, releasePointer } from '../logic/capture-pointer';

/** The same for a finger or a pen, which wobble in a tap: as far as a held one may move (#278). */
const FINGER_THRESHOLD = 10;

/** A press that may become a drag. Mutated in place while it lasts. */
interface Press {
  /** How far it goes before it drags, in px. */
  readonly threshold: number;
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
 * What the drags over cells (#276, D4) and rows (#289, D8) share: the press followed on the document,
 * the threshold, the pointer capture, and one frame loop that scrolls at the edges and follows the
 * pointer. A drag says what is under the pointer, when it starts, what it does there, and how it ends.
 */
export abstract class PointerDrag<Target, P extends PointerDragPort> extends GestureOwnerBase {
  private press: Press | null = null;

  protected readonly dragging = signal(false);

  constructor(protected readonly port: P) {
    super();
  }

  /** Whether what the press or the drag started from is still there. */
  protected abstract isValid(): boolean;

  /** What a point of the viewport is on, or nearest to; `null` without any. */
  protected abstract targetAt(x: number, y: number): Target | null;

  /** Scrolls the grid when the point is at an edge, by the time since the last frame. */
  protected abstract scrollAt(x: number, y: number, elapsedMs: number): void;

  /** Whether the press, past the threshold, is a drag now that the pointer is on `target`. */
  protected abstract isDragTo(target: Target): boolean;

  /** The drag starts. */
  protected abstract begin(): void;

  /** The pointer is on `target`, at a point of the viewport; called once per frame. */
  protected abstract follow(target: Target, point: ViewportPoint): void;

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
      this.conclude('cancel');
    }
    return 'stop';
  }

  /** Something else takes over. */
  end(how: 'commit' | 'cancel'): void {
    this.conclude(how);
  }

  /** The user ends the drag. */
  private conclude(how: 'commit' | 'cancel'): void {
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

  /** A press of the main button, or of the first finger, while no gesture runs. */
  protected isMainPress(event: PointerEvent): boolean {
    return event.button === 0 && event.isPrimary && !this.port.gestures.busy();
  }

  /** Follows a press. */
  protected watch(event: PointerEvent): void {
    this.stop();
    this.press = {
      threshold: event.pointerType === 'mouse' ? DRAG_THRESHOLD : FINGER_THRESHOLD,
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
    host.addEventListener('lostpointercapture', (event) => this.onCaptureLost(event), options);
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
    if (distance < press.threshold) {
      return;
    }
    const target = this.targetAt(press.x, press.y);
    if (target !== null && this.isDragTo(target)) {
      this.start(press);
    }
  }

  private start(press: Press): void {
    const { host } = this.port;
    this.begin();
    press.lastTime = performance.now();
    this.dragging.set(true);
    this.port.cellTooltip.hideTooltip();
    host.ownerDocument.getSelection()?.removeAllRanges();
    capturePointer(host, press.pointerId);
    this.followPointer(press);
    press.frame = requestAnimationFrame((time) => this.onFrame(press, time));
  }

  private onFrame(press: Press, time: number): void {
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
    this.scrollAt(press.x, press.y, elapsed);
    this.followPointer(press);
    press.frame = requestAnimationFrame((next) => this.onFrame(press, next));
  }

  private followPointer(press: Press): void {
    const target = this.targetAt(press.x, press.y);
    if (target !== null) {
      this.follow(target, press);
    }
  }

  /** The button or the finger is up: a drag does what it shows. */
  private onUp(event: PointerEvent): void {
    const { press } = this;
    // The last move may have no frame of its own yet.
    if (press?.pointerId === event.pointerId && this.dragging() && this.isValid()) {
      this.followPointer(press);
    }
    this.onEnd(event, 'commit');
  }

  /** A finger is captured by what it pressed, which loses it when the grid takes it: no end. */
  private onCaptureLost(event: PointerEvent): void {
    if (event.target === this.port.host) {
      this.onLost(event);
    }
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
      this.conclude(how);
    } else {
      this.stop();
    }
  }
}
