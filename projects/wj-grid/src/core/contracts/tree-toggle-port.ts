import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { LoadPhase } from '../logic/row-load';
import type { RowTree, TreeRow } from '../logic/row-tree';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { ContentKey } from '../logic/content-key';

/** The tree of the rows, as `TreeToggle` reads it. */
export interface TreeReads<T> {
  readonly isOn: Signal<boolean>;
  readonly tree: Signal<RowTree<T>>;
  /** While the user filters, every row is open but those they closed since (D3). */
  readonly isFiltering: Signal<boolean>;
  nodeWith(key: unknown): TreeRow<T> | null;
  /** The rows directly under a row that the filters leave. */
  childrenOf(node: TreeRow<T>): readonly TreeRow<T>[];
  /** How many there are, here or not; `null` when nobody knows (#885). */
  sizeUnder(node: TreeRow<T>): number | null;
  isOpen(key: unknown): boolean;
  /** Whether a row has others that are not there yet (D6; #885, D2). */
  isPartial(node: TreeRow<T>): boolean;
  /** Whether the user, to open a row, has to load what is under it. */
  needsLoad(node: TreeRow<T>): boolean;
  /** What came of the last load of a row; `null` without one that still counts. */
  loadOf(node: TreeRow<T>): LoadPhase | null;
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
  /** Loads what is under a row, which is open by then. */
  load(node: TreeRow<T>): void;
  /** Asks a server for what is under a row that the user opened, if it has some (#885, D7). */
  readonly contents: {
    open(key: ContentKey): void;
    /** The same when nobody knows how many it has: says how many are here, now or as they come. */
    openUncounted(key: ContentKey): void;
  };
}
