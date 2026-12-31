import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { DataItem, GroupRow } from '../logic/group-rows';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';

/** The groups of the rows, as `RowGrouping` reads them. */
export interface RowGroupReads<T> {
  /** The columns that take effect, the outermost first. */
  readonly columns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly isGrouped: Signal<boolean>;
  /** The outermost groups. */
  readonly groups: Signal<readonly GroupRow<T>[]>;
  isOpen(group: GroupRow<T>): boolean;
  /** `false` for one that has nothing to show inside, as the innermost of a pivot (#888). */
  canOpen(group: GroupRow<T>): boolean;
  /** The group a row is in, by its key; `null` without one. */
  groupOfRow(key: unknown): GroupRow<T> | null;
  /** Calls `visit` for every group, whether shown or in a closed one. */
  eachGroup(visit: (group: GroupRow<T>) => void): void;
  /** The value the rows of a group share, in words. */
  readonly texts: { labelOf(group: GroupRow<T>): string };
}

/** What `RowGrouping` reads of the grid and calls (ADR-0007, #285); its models are arguments. */
export interface RowGroupingPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly layout: Signal<WjGridLayout>;
  readonly groups: RowGroupReads<T>;
  /** The content of the groups of a server (#785). */
  readonly loads: {
    /** The user opened the group with this path. */
    open(path: string): void;
  };
  /** The place of the shown column that has the labels; -1 without one. */
  readonly labelColumn: Signal<number>;
  readonly counts: Signal<RowCounts>;
  /** The rows of the page and their keys, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly keys: Signal<readonly unknown[]>;
  /** Not with a server that does not group (#785, D1), nor in a tree (#286, D4). */
  readonly canGroup: Signal<boolean>;
  isRtl(): boolean;
  /** The user wrote a model: the grid emits `stateChange`. */
  written(): void;
  /** The user grouped the rows otherwise: a paginator goes back to its first page. */
  viewChanged(): void;
}
