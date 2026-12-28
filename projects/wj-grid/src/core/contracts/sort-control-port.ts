import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridSortKey } from '../model/wj-grid-sort';

/** A column the user can sort by. */
export interface SortControlColumn {
  readonly id: string;
  readonly header: string;
}

/** What a grid gives the sort control next to it (ADR-0007, #606). */
export interface SortControlPort {
  /** Whether the grid needs the control: it draws cards and has a column to sort or group by. */
  readonly isShown: Signal<boolean>;
  /** The sortable columns a card shows, in display order (D3). */
  readonly columns: Signal<readonly SortControlColumn[]>;
  /** The keys that take effect. */
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  /** The grid's texts, so the control speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts'>;
  /** The effective sort in words. */
  sortSentence(): string;
  /** The user sorts by one key only, or by none (D5). */
  sortBy(key: WjGridSortKey | null): void;
  /** The columns to group by, none when the rows cannot be (#285, D8). */
  readonly groupColumns: Signal<readonly SortControlColumn[]>;
  /** The ids of the columns the rows are grouped by, the outermost first. */
  readonly groupedBy: Signal<readonly string[]>;
  /** The groups in words. */
  groupSentence(): string;
  /** The user groups by one column only, or by none. */
  groupBy(columnId: string | null): void;
  /** Moves DOM focus to the active cell, as the control goes away with it (D6). */
  focusGrid(): void;
}
