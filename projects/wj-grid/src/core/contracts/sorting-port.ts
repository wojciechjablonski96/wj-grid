import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { ActiveCell } from '../logic/grid-navigation';
import type { WjGridSortDirection, WjGridSortKey } from '../model/wj-grid-sort';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';

/** What `GridSorting` reads of the grid (ADR-0007); the `sort` model is a separate argument. */
export interface SortingPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved' | 'sortableIds' | 'headerOf'>;
  /** The keys that take effect. */
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  /** How many keys may take effect: a server may sort by few (#283). */
  readonly maxSortKeys: Signal<number>;
  readonly sortState: Signal<
    ReadonlyMap<string, { direction: WjGridSortDirection; position: number }>
  >;
  readonly focus: { readonly active: Signal<ActiveCell | null> };
  /**
   * Called after each write of `sort` by the user: the grid emits `stateChange` (#266) and sends
   * a bound paginator back to its first page (#269, D5).
   */
  readonly written?: () => void;
}
