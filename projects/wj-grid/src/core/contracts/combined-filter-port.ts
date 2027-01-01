import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridColumnType } from '../model/wj-grid-column-base';
import type { WjGridCombinedFilter } from '../model/wj-grid-combined-filter';
import type { GridAnnouncer } from '../services/grid-announcer';

/** A column as the filter across columns names and reads it. */
export interface CombinedFilterColumn {
  readonly id: string;
  readonly header: string;
  readonly type: WjGridColumnType;
  /** Whether the user can choose it for a condition. */
  readonly isFilterable: boolean;
}

/** What a grid gives the filter across columns next to it (#787, D13). */
export interface CombinedFilterPort {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  /** Every column, in the order of the lists: a condition may be on one that does not filter. */
  readonly columns: Signal<readonly CombinedFilterColumn[]>;
  /** The model, with only what has the right shape. */
  readonly filter: Signal<WjGridCombinedFilter | null>;
  /** What takes effect of it. */
  readonly effective: Signal<WjGridCombinedFilter | null>;
  /** Folds a text in the grid's language, to read the fields. */
  readonly fold: Signal<(text: string) => string>;
  /** The user applies a filter, or removes it with `null`. */
  apply(filter: WjGridCombinedFilter | null): void;
  /** The dialog is open, until the function it gives back is called: the grid opens no other. */
  dialogOpens(): () => void;
}

/** What `CombinedFiltering` reads of the grid; the `combinedFilter` model is a separate argument. */
export interface CombinedFilteringPort extends Omit<CombinedFilterPort, 'apply' | 'dialogOpens'> {
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  /** The number of rows that pass every filter. */
  readonly rowCount: Signal<number>;
  readonly totalCount: Signal<number>;
  /** Runs an action from outside the grid: ends a gesture, closes the menu and the tooltip. */
  act(run: () => void): void;
  /** Called after each write by the user, whose filter the app may store. */
  stateWritten(): void;
  /** Called when a write by the user changed what takes effect, so the rows. */
  rowsChanged(): void;
}
