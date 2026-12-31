import type { Signal } from '@angular/core';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridCalculatedColumn } from '../model/wj-grid-calculated-column';

/** What `wj-grid-calculated-columns` gives the grid (#886, D18). */
export interface CalculatedColumns {
  /** The columns it made, in the order of the list. */
  readonly columns: Signal<readonly WjGridColumn<unknown>[]>;
}

/**
 * What a grid gives `wj-grid-calculated-columns` next to it (#886, D18). The columns made from it
 * are among those of the grid, so nothing here may come from all the columns.
 */
export interface CalculatedColumnsPort {
  /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
  bind(calculated: CalculatedColumns, onGone: () => void): (() => void) | null;
  /** The columns of the app. */
  readonly appColumns: Signal<readonly WjGridColumn<unknown>[]>;
  /** The list, cleaned. */
  readonly list: Signal<readonly WjGridCalculatedColumn[]>;
  readonly isRemote: Signal<boolean>;
  /** A row that the app pinned: nothing is calculated for it. */
  isPinnedRow(row: unknown): boolean;
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
}
