import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { RowTree, TreeRow } from '../logic/row-tree';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridLayout } from '../model/wj-grid-card';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';

/** The tree of the rows, as `TreeToggle` reads it. */
export interface TreeReads<T> {
  readonly isOn: Signal<boolean>;
  readonly tree: Signal<RowTree<T>>;
  /** While the user filters, every row is open but those they closed since (D3). */
  readonly isFiltering: Signal<boolean>;
  nodeWith(key: unknown): TreeRow<T> | null;
  /** The rows directly under a row that the filters leave. */
  childrenOf(node: TreeRow<T>): readonly TreeRow<T>[];
  isOpen(key: unknown): boolean;
}

/** What `TreeToggle` reads of the grid and calls (ADR-0007, #286); its models are arguments. */
export interface TreeTogglePort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly layout: Signal<WjGridLayout>;
  readonly rows: TreeReads<T>;
  /** The place of the shown column with the toggles; -1 without one. */
  readonly labelColumn: Signal<number>;
  readonly counts: Signal<RowCounts>;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
  /** What names a row. */
  nameOf(row: T): string;
  isRtl(): boolean;
}
