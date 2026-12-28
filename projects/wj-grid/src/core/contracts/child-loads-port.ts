import type { ErrorHandler, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridLazyChildren } from '../model/wj-grid-lazy-children';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { TreeReads } from './tree-toggle-port';

/** What `ChildLoads` reads of the grid and calls (ADR-0007, #286); its model is an argument. */
export interface ChildLoadsPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly errorHandler: Pick<ErrorHandler, 'handleError'>;
  readonly lazyChildren: Signal<WjGridLazyChildren<T> | undefined>;
  readonly rows: Pick<TreeReads<T>, 'tree' | 'nodeWith' | 'childrenOf' | 'isOpen'>;
  /** What names a row. */
  nameOf(row: T): string;
  /** Writes that a row is closed, for when the filters no longer hold it open. */
  close(key: unknown): void;
  /** Selects rows that came under one, if that is selected and selects what is under it (D9). */
  selectUnder(key: unknown, added: readonly unknown[]): void;
  /** Runs once the grid has rendered what the app changed. */
  afterRender(run: () => void): void;
}
