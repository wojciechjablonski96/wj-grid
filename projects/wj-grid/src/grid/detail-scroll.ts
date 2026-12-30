import { signal, untracked } from '@angular/core';
import { scrollToNearest } from '../core/logic/scroll-to-nearest';
import type { RowLayout } from './row-layout';
import { type Span, clientSpan, scrolledSpan, scrollingAncestor } from '../core/logic/shown-height';

/** What {@link DetailScroll} reads and calls. */
export interface DetailScrollInputs {
  /** The box that scrolls, unless the grid grows with its rows. */
  readonly host: HTMLElement;
  readonly growWithRows: () => boolean;
  readonly rowLayout: Pick<RowLayout<unknown>, 'hasMeasuredDetail'>;
  /** What covers the rows above and below, in px. */
  readonly covered: () => { readonly top: number; readonly bottom: number };
  /** The drawn row with a key, or its open detail. */
  readonly elementOf: (key: unknown, part: 'row' | 'detail') => Element | null;
}

/** How much of the view a key scrolls: a little of it stays, to read on. */
const PAGE_PART = 0.9;

/** Scrolls to and in the details of rows (#287, D4, D5). */
export class DetailScroll {
  /** The row whose detail the user opened, until it is in view. */
  private readonly opened = signal<{ readonly key: unknown } | null>(null);

  constructor(private readonly inputs: DetailScrollInputs) {}

  /** The detail of a row opens: it comes into view once it has its height. */
  revealOnceMeasured(key: unknown): void {
    this.opened.set({ key });
  }

  /** Called after each render: as much of the detail as fits, with its row still in view. */
  settle(): void {
    const opened = this.opened();
    if (opened === null || !this.inputs.rowLayout.hasMeasuredDetail(opened.key)) {
      return;
    }
    untracked(() => {
      this.opened.set(null);
      for (const part of ['detail', 'row'] as const) {
        const element = this.inputs.elementOf(opened.key, part);
        if (element) {
          scrollToNearest(this.inputs.host, element);
        }
      }
    });
  }

  /**
   * Scrolls on in a detail that goes on out of view (WCAG 2.1.1); `false` when it does not, when none
   * of it is in view, or when nothing scrolls: the key then goes to another row, and shows it.
   */
  scrollOn(detail: HTMLElement, direction: 1 | -1): boolean {
    const view = this.view();
    const box = detail.getBoundingClientRect();
    const hidden = direction === 1 ? box.bottom - view.bottom : view.top - box.top;
    const isInView = box.bottom > view.top && box.top < view.bottom;
    const scroller = this.scroller();
    if (hidden < 1 || !isInView || scroller === null) {
      return false;
    }
    const step = Math.min(hidden, (view.bottom - view.top) * PAGE_PART);
    const before = scroller.scrollTop;
    scroller.scrollBy({ top: step * direction, behavior: 'instant' });
    return scroller.scrollTop !== before;
  }

  private scroller(): Element | null {
    const { host, growWithRows } = this.inputs;
    return growWithRows() ? (scrollingAncestor(host) ?? host.ownerDocument.scrollingElement) : host;
  }

  /** Where the user reads rows. */
  private view(): Span {
    const { host, growWithRows, covered } = this.inputs;
    if (growWithRows()) {
      return scrolledSpan(host);
    }
    const box = clientSpan(host);
    const { top, bottom } = covered();
    return { top: box.top + top, bottom: box.bottom - bottom };
  }
}
