import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { MarkedTotals } from '../logic/marked-totals';

/** Cells the user marked, added up only when read: a large range takes a while (#292, D6). */
export interface MarkedCells {
  /** `null` for less than two cells. Follows the columns and their values. */
  readonly totals: Signal<MarkedTotals | null>;
}

/** What a grid gives the status bar next to it (ADR-0007, #292). */
export interface StatusPort {
  /** The grid's texts and locale, so the bar speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  /** How many rows there are, in words; `null` while that is not known. */
  readonly rows: Signal<string | null>;
  /** How many are selected, as the grid says it; `null` for none. */
  readonly selectedRows: Signal<string | null>;
  /** Another object once other cells are marked; `null` without any. */
  readonly markedCells: Signal<MarkedCells | null>;
  /** The grid also says the sum of the marked cells, until the call it returns. */
  bind(): () => void;
}
