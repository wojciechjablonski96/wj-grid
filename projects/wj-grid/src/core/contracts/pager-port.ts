import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';

/** A range of the view rows: `[start, end)` (#269). */
export interface RowRange {
  readonly start: number;
  readonly end: number;
}

/** A page of rows: which one, from 0, and how many rows it has (#283). */
export interface PageRequest {
  readonly page: number;
  readonly size: number;
  /** Whether the pages before it are shown too, as one list. */
  readonly isList: boolean;
}

/** What a pager gives the grid it is bound to (#269). */
export interface BoundPager {
  /** The view rows the grid shows. */
  readonly range: Signal<RowRange>;
  /**
   * The page asked for, also when it is after the last one: a server says how many there are
   * (#283).
   */
  readonly requested: Signal<PageRequest>;
  /** Called by the grid after a user sort (later, a user filter): the view rows changed. */
  viewChangedByUser(): void;
  /** Goes back to the first page: a server is asked something else (#283). */
  showFirst(): void;
  /**
   * Has the view row at `index` in its range: turns to its page, or adds the batches up to it.
   * Nothing when it is there; it neither scrolls nor announces (#882, D7).
   */
  showRow(index: number): void;
}

/** What a grid gives the pager bound to it (ADR-0007, #269). */
export interface PagerPort {
  /** The number of view rows, before the range applies. */
  readonly rowCount: Signal<number>;
  /** Whether the pages, and `rowCount`, are of the outermost groups of a server (#785, D6). */
  readonly hasGroupPages: Signal<boolean>;
  /**
   * How many rows of a server's list are here, which the pages asked for do not tell (#283, #739);
   * `null` when the rows are not such a list.
   */
  readonly listedRows: Signal<number | null>;
  /** Whether a server has yet to send what was asked for, or failed to (#283). */
  readonly isUnanswered: Signal<boolean>;
  /** Asks a server again for what failed; nothing while it is under way (#283). */
  askAgain(): void;
  /** The grid's texts and locale, so the pager speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  /** The id of the element with `role="grid"`, for `aria-controls`. */
  readonly gridElementId: string;
  /**
   * Binds a pager; returns the call that unbinds it, or `null` when the grid refuses it: a pager is
   * already bound. A refused pager shows a row count of 0 and its actions do nothing.
   */
  bind(pager: BoundPager): (() => void) | null;
  /**
   * Scrolls a scrolling grid to its first data row (D9); nothing under `growWithRows`, nor with
   * rows of a server, which scroll when they come (#283).
   */
  showStart(): void;
  /** Writes the grid's live region (D7), with rows of a server once they are there (#283). */
  announce(text: () => string): void;
}
