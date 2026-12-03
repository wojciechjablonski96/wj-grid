import { signal } from '@angular/core';
import { DRAG_THRESHOLD } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { capturePointer, releasePointer } from '../../core/logic/capture-pointer';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import { columnDraft } from '../../core/logic/width-draft';
import type { Press } from './press';
import type { ResizeWidths } from './resize-widths';

/** What a press on a handle asks of `ColumnResizing` when it ends. */
export interface DragCallbacks {
  /** A drag ended on `width`: write it if it changed, then finish. */
  commit(columnId: string, original: number, width: number): void;
  /** A drag was dropped: finish without a write. */
  finish(): void;
  /** A press that did not drag ended: hand over to resize mode. The press is still set. */
  clicked(columnId: string, original: number): void;
}

/**
 * The pointer press on a resize handle: Pressed, then Dragging past the threshold, until it is
 * released, cancelled or ended from outside. It clears its own press on every path.
 */
export class HandleDrag<T> {
  /**
   * Whether the last two presses on a handle reached Dragging: a double-click that
   * follows a drag does not fit.
   */
  private lastPressDragged = false;

  private previousPressDragged = false;

  /** The press under way. It is mutated in place, so identity tells a callback is its. */
  private readonly press = signal<Press | null>(null);

  constructor(
    private readonly port: ResizingPort<T>,
    private readonly widths: ResizeWidths<T>,
    private readonly callbacks: DragCallbacks,
  ) {}

  isPressing(): boolean {
    return this.press() !== null;
  }

  isDragging(): boolean {
    return this.press()?.dragging ?? false;
  }

  columnId(): string | null {
    return this.press()?.columnId ?? null;
  }

  /** Whether a double-click may fit: neither of its two presses dragged. */
  canFitOnDoubleClick(): boolean {
    return !this.lastPressDragged && !this.previousPressDragged;
  }

  /** A primary mouse or pen press that nothing handled, while no press is under way. */
  accepts(event: PointerEvent): boolean {
    // A finger resizes through the header menu: on a handle it only pans.
    return isPrimaryMousePress(event) && !this.isPressing();
  }

  /** Starts a press on the event's handle; `original` is the width to go back to. */
  start(event: PointerEvent, columnId: string, original: number): void {
    const handle = event.currentTarget as HTMLElement;
    capturePointer(handle, event.pointerId);
    this.press.set({
      columnId,
      pointerId: event.pointerId,
      startX: event.clientX,
      original,
      handle,
      frame: 0,
      lastX: event.clientX,
      dragging: false,
      detach: this.listenToPointer(handle),
    });
  }

  /** A press takes every key: Escape cancels it, every other key waits. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const press = this.press();
    event.preventDefault();
    if (press && event.key === 'Escape') {
      this.cancelPress(press);
    }
    return 'stop';
  }

  /** The press ended from outside: `commit` keeps a drag's width, `cancel` drops it. */
  end(how: 'commit' | 'cancel'): void {
    const press = this.press();
    if (!press) {
      return;
    }
    this.release();
    if (how === 'cancel') {
      this.callbacks.finish();
    } else if (press.dragging) {
      const width = this.widths.widthAt(press.columnId, press.lastX) ?? press.original;
      this.callbacks.commit(press.columnId, press.original, width);
    }
  }

  /** Escape during a press: the press ends, and a drag puts the width back. */
  private cancelPress(press: Press): void {
    this.release();
    if (!press.dragging) {
      return;
    }
    const header = this.port.columnModel.headerOf(press.columnId);
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(header, this.widths.share(press.original)),
    );
    this.callbacks.finish();
  }

  /** Follows the pointer on the handle; returns what removes the listeners. */
  private listenToPointer(handle: HTMLElement): () => void {
    const move = (event: PointerEvent): void => this.onMove(event);
    const up = (event: PointerEvent): void => this.onUp(event);
    const cancel = (event: PointerEvent): void => this.onCancel(event);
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

  private onMove(event: PointerEvent): void {
    const press = this.press();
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
      this.port.columnModel.setDraft(columnDraft(press.columnId, press.original, false));
    }
    // One width per frame, from the latest pointer position.
    press.frame ||= requestAnimationFrame(() => {
      press.frame = 0;
      const width = this.widths.widthAt(press.columnId, press.lastX);
      if (this.press() === press && width !== null) {
        this.port.columnModel.setDraft(columnDraft(press.columnId, width, false));
      }
    });
  }

  private onUp(event: PointerEvent): void {
    const press = this.press();
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.detach(press);
    if (press.dragging) {
      this.press.set(null);
      const width = this.widths.widthAt(press.columnId, event.clientX) ?? press.original;
      this.callbacks.commit(press.columnId, press.original, width);
      return;
    }
    // The press stays set until resize mode replaces it, so no reader sees the grid idle.
    this.callbacks.clicked(press.columnId, press.original);
    this.press.set(null);
  }

  /** A gesture taken away (pointercancel, lost capture): a drag ends without a write. */
  private onCancel(event: PointerEvent): void {
    const press = this.press();
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.release();
    if (press.dragging) {
      this.callbacks.finish();
    }
  }

  /** Ends the press: clears it, then its frame, its listeners and its pointer capture. */
  private release(): void {
    const press = this.press();
    if (!press) {
      return;
    }
    this.press.set(null);
    this.detach(press);
  }

  /** A press's frame, listeners and pointer capture; the press itself is left as it is. */
  private detach(press: Press): void {
    this.previousPressDragged = this.lastPressDragged;
    this.lastPressDragged = press.dragging;
    cancelAnimationFrame(press.frame);
    press.detach();
    releasePointer(press.handle, press.pointerId);
  }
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
