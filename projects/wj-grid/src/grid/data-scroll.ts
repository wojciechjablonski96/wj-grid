import { Injector, WritableSignal, afterNextRender, computed } from '@angular/core';
import { scrollToNearest } from '../core/logic/scroll-to-nearest';
import { focusedFrom } from '../core/logic/shadow-root';

/** What {@link DataScroll} reads and calls. Positions are in px. */
export interface DataScrollInputs {
  /** The box that scrolls. */
  readonly host: HTMLElement;
  readonly injector: Injector;
  /** The scroll position of the host the next render draws the rows for. */
  readonly scrollTop: WritableSignal<number>;
  /** The height of the top block when it scrolls away with the data, else 0 (`GridView`). */
  readonly bodyStart: () => number;
  /** Reads the scroll position again, after it moved. */
  readonly scrolled: () => void;
}

/**
 * The data scroll (#605, D4): the offset in the data rows of what is at the top of their area. A
 * top block that sticks covers the data by as much as it pushes them down, so it is the host's
 * scroll. An unstuck block only pushes them down: the data scroll is less by `bodyStart`, and
 * negative while the block is in view. Nothing else turns one into the other.
 */
export class DataScroll {
  /** What the next render draws the rows for. */
  readonly top = computed(() => this.inputs.scrollTop() - this.inputs.bodyStart());

  /** The `bodyStart` that the position of the element stands for. */
  private drawnStart = 0;
  /** The data scroll to write after the render. */
  private pending: number | null = null;
  /** The host scroll last written: the browser may drop its fraction, as WebKit always does. */
  private written = 0;

  constructor(private readonly inputs: DataScrollInputs) {}

  /** The data scroll now. Right also when `bodyStart` has a new value that is not drawn yet. */
  read(): number {
    return this.hostScroll() - this.drawnStart;
  }

  /** The data scroll the next render draws the rows for, else the one now. */
  nextTop(): number {
    return this.pending ?? this.read();
  }

  /**
   * The grid is at its start, with no DOM focus on a data row: it stays there when rows change or
   * are measured, so that a row added at the top is seen (#282, D4).
   */
  isAtRest(): boolean {
    const isAtStart = this.pending === null && this.inputs.host.scrollTop === 0;
    return isAtStart && this.focusedIn('.sizer') === null;
  }

  /** The next render draws the rows for `target`, and the element scrolls there after it. */
  moveTo(target: number): void {
    this.drawAt(target);
    afterNextRender(
      {
        // Before the grid syncs its focus, which may scroll to the active cell.
        write: () => {
          if (this.pending !== null) {
            this.write(this.pending);
          }
        },
        read: () => this.inputs.scrolled(),
      },
      { injector: this.inputs.injector },
    );
  }

  /** The next render draws the rows for `target`; the caller writes it after the render. */
  drawAt(target: number): void {
    this.pending = target;
    this.inputs.scrollTop.set(this.hostScrollFor(target));
  }

  /**
   * Scrolls the element, after a render. A target above the start of the grid is its start. Focus
   * in a top block that does not stick wins over the target, so it does not leave the view (D5).
   */
  write(target: number): void {
    const { host, bodyStart } = this.inputs;
    const focused = this.focusedIn('.stuck-top');
    const wasInView = this.drawnStart === 0 || (focused !== null && isInView(focused, host));
    this.pending = null;
    this.drawnStart = bodyStart();
    this.written = this.hostScrollFor(target);
    host.scrollTop = this.written;
    const hasFocusLeftView = focused !== null && wasInView && !isInView(focused, host);
    if (this.drawnStart > 0 && hasFocusLeftView) {
      scrollToNearest(host, focused);
    }
  }

  /**
   * `bodyStart` or the height of the grid changed: the row in view stays where it is (D5). Called
   * before the render, after a layout switch set its own target. A grid at its start stays there,
   * unless focus is on a data row.
   */
  bodyStartChanges(): void {
    const { host, bodyStart } = this.inputs;
    const start = bodyStart();
    // A hidden grid has no height, so nothing in it is known to be unstuck.
    if (start === this.drawnStart || host.getClientRects().length === 0) {
      return;
    }
    if (this.isAtRest()) {
      this.drawnStart = start;
      return;
    }
    this.moveTo(this.nextTop());
  }

  /** The element with DOM focus in a part of this grid's table. */
  private focusedIn(selector: string): Element | null {
    const { host } = this.inputs;
    const focused = focusedFrom(host);
    const part = host.querySelector(`:scope > .table > ${selector}`);
    return part?.contains(focused) ? focused : null;
  }

  /**
   * The scroll of the host, with the fraction it was written with. A measure moves the rows from
   * here, so without the fraction each one would move them by up to a pixel (#789, D14).
   */
  private hostScroll(): number {
    const { scrollTop } = this.inputs.host;
    return Math.abs(scrollTop - this.written) < 1 ? this.written : scrollTop;
  }

  private hostScrollFor(target: number): number {
    return Math.max(0, target + this.inputs.bodyStart());
  }
}

function isInView(element: Element, host: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  const area = host.getBoundingClientRect();
  return box.bottom > area.top && box.top < area.bottom;
}
