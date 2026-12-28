import { signal } from '@angular/core';
import { DRAG_THRESHOLD } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { capturePointer, followPointer, releasePointer } from '../../core/logic/capture-pointer';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import type { Press } from './press';
import type { ResizeSubject } from './resize-subject';
import type { ResizeWidths } from './resize-widths';
import { UserScroll } from './user-scroll';

/** What a press on a handle asks of `ColumnResizing` when it ends. */
export interface DragCallbacks {
  /** A drag ended on these children's widths: write the ones that changed, then finish. */
  commit(subject: ResizeSubject, widths: Readonly<Record<string, number>>): void;
  /** A drag was dropped: finish without a write. */
  finish(): void;
  /** A press that did not drag ended: hand over to resize mode. The press is still set. */
  clicked(subject: ResizeSubject): void;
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

  /** The subject of the press under way, or null. */
  subject(): ResizeSubject | null {
    return this.press()?.subject ?? null;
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

  /** Starts a press on the event's handle; the subject holds the widths to go back to. */
  start(event: PointerEvent, subject: ResizeSubject): void {
    const handle = event.currentTarget as HTMLElement;
    capturePointer(handle, event.pointerId);
    this.press.set({
      subject,
      pointerId: event.pointerId,
      startX: event.clientX,
      cellEdges: this.widths.edgesOf(subject),
      scroll: new UserScroll(this.port.host),
      handle,
      frame: 0,
      lastX: event.clientX,
      dragging: false,
      detach: this.listen(handle),
    });
  }

  /** Follows the pointer and the grid's scroll; returns what stops both. */
  private listen(handle: HTMLElement): () => void {
    const { host } = this.port;
    const unfollow = followPointer(handle, {
      onMove: (moved) => this.onMove(moved),
      onUp: (released) => this.onUp(released),
      onCancel: (lost) => this.onCancel(lost),
    });
    const scrolled = (): void => this.onScroll();
    host.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      unfollow();
      host.removeEventListener('scroll', scrolled);
    };
  }

  /** A press takes every key: Escape cancels it, every other key waits. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const press = this.press();
    event.preventDefault();
    if (press && event.key === 'Escape') {
      this.cancelPress(press);
      // Last: finishing a drag lets the next click act again.
      this.port.gate.swallowNext();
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
      this.callbacks.commit(press.subject, this.widthsAt(press, press.lastX));
    }
  }

  /** Escape during a press: the press ends without sorting, and a drag puts the width back. */
  private cancelPress(press: Press): void {
    this.release();
    if (!press.dragging) {
      return;
    }
    const { header, original } = press.subject;
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(header, this.widths.share(original)),
    );
    this.callbacks.finish();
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
      this.showDraft(press.subject, this.widths.draftWidths(press.subject, press.subject.original));
    }
    this.scheduleDraft(press);
  }

  /** The dragged edge went with the grid: it comes back under the pointer. */
  private onScroll(): void {
    const press = this.press();
    if (press?.dragging) {
      this.scheduleDraft(press);
    }
  }

  /** One width per frame, from the latest pointer position. */
  private scheduleDraft(press: Press): void {
    press.frame ||= requestAnimationFrame(() => {
      press.frame = 0;
      if (this.press() === press) {
        this.showDraftUnderPointer(press);
      }
    });
  }

  /** A width that makes the cell stick, or stop, moves its other edge: it is measured once more. */
  private showDraftUnderPointer(press: Press): void {
    const wasStuck = this.widths.isStuck(press.subject);
    this.showDraft(press.subject, this.widthsAt(press, press.lastX));
    if (this.widths.isStuck(press.subject) !== wasStuck) {
      this.showDraft(press.subject, this.widthsAt(press, press.lastX));
    }
  }

  private onUp(event: PointerEvent): void {
    const press = this.press();
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.detach(press);
    if (press.dragging) {
      this.press.set(null);
      this.callbacks.commit(press.subject, this.widthsAt(press, event.clientX));
      return;
    }
    // The press stays set until resize mode replaces it, so no reader sees the grid idle.
    this.callbacks.clicked(press.subject);
    this.press.set(null);
  }

  /**
   * The children's widths for the pointer at `clientX`, from the cell's other edge at the press.
   * That edge moves during the drag when flexible columns come before it or the grid is scrolled
   * to its end: measured from where it is now, a move would count more than once (#544). Only a
   * scroll of the user takes the edge away from the pointer, and is added, unless the cell is
   * stuck. The drag itself can change that: a side that gets too wide does not stick (#740).
   */
  private widthsAt(press: Press, clientX: number): Readonly<Record<string, number>> {
    const { subject, cellEdges, scroll } = press;
    const scrolled = scroll.read();
    const x = this.widths.isStuck(subject) ? clientX : clientX + scrolled;
    const width = cellEdges ? this.widths.widthAt(subject, cellEdges, x) : subject.original;
    return this.widths.draftWidths(subject, width);
  }

  private showDraft(subject: ResizeSubject, widths: Readonly<Record<string, number>>): void {
    this.port.columnModel.setDraft({ target: subject.target, widths, inMode: false });
  }

  /** The pointer or the handle was taken away: a drag ends without a write. */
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
