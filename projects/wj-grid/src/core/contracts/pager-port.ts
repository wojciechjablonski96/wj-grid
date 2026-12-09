import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';

/** A range of the view rows: `[start, end)` (#269). */
export interface RowRange {
  readonly start: number;
  readonly end: number;
}

/** What a pager gives the grid it is bound to (#269). */
export interface BoundPager {
  /** The view rows the grid shows. */
  readonly range: Signal<RowRange>;
  /** Called by the grid after a user sort (later, a user filter): the view rows changed. */
  viewChangedByUser(): void;
}

/** What a grid gives the pager bound to it (ADR-0007, #269). */
export interface PagerPort {
  /** The number of view rows, before the range applies. */
  readonly rowCount: Signal<number>;
  /** The grid's texts and locale, so the pager speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  /** The id of the element with `role="grid"`, for `aria-controls`. */
  readonly gridElementId: string;
  /**
   * Binds a pager; returns the call that unbinds it, or `null` when the grid refuses it: a pager is
   * already bound. A refused pager shows a row count of 0 and its actions do nothing.
   */
  bind(pager: BoundPager): (() => void) | null;
  /** Scrolls a scrolling grid to its first data row (D9); nothing under `growWithRows`. */
  showStart(): void;
  /** Writes the grid's live region (D7). */
  announce(text: string): void;
}
