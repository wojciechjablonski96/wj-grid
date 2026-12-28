import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { GridAnnouncer } from '../services/grid-announcer';

/** What a grid gives the quick filter control next to it (ADR-0007, #274). */
export interface QuickFilterPort {
  /** The grid's quick filter; `''` when the app bound something else than a text. */
  readonly text: Signal<string>;
  /** The grid's texts, so the control speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts'>;
  /** The user searches for `text`; `''` for nothing. */
  apply(text: string): void;
}

/** What `QuickFiltering` reads of the grid; the `quickFilter` model is a separate argument. */
export interface QuickFilteringPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly text: Signal<string>;
  /** The words that take effect, the same array while they are the same. */
  readonly words: Signal<readonly string[]>;
  /** The number of rows that pass every filter. */
  readonly rowCount: Signal<number>;
  readonly totalCount: Signal<number>;
  /** Called after each write by the user, whose text the app may store. */
  stateWritten(): void;
  /** Called when a write by the user changed the words, so the rows. */
  rowsChanged(): void;
}
