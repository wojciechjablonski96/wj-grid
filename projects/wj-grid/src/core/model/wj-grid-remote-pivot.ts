import type { WjGridAggregateName } from './wj-grid-aggregate';
import type { WjGridCombinedFilter } from './wj-grid-combined-filter';
import type { WjGridFilters } from './wj-grid-filter';
import type { WjGridGroupStep, WjGridRemoteOptions, WjGridSubscribable } from './wj-grid-remote';
import type { WjGridSortDirection } from './wj-grid-sort';

/** What `loadPivot` is asked for: one page of groups with their cells, or all the rows (#889). */
export interface WjGridPivotRequest<P = undefined> {
  /** The page, from 0. */
  readonly pageIndex: number;
  /** The groups of a page. */
  readonly pageSize: number;
  /** The filters that take effect, by column id, as the user typed them. */
  readonly filters: WjGridFilters;
  /** What takes effect of the filter across columns, as in {@link WjGridRowsRequest}. */
  readonly combinedFilter: WjGridCombinedFilter | null;
  /** The text of the quick filter, without spaces around it; `''` for none. */
  readonly quickFilter: string;
  /** What `params` returned. */
  readonly params: P;
  /** The group whose groups are wanted, after those around it; empty for the outermost groups. */
  readonly group: readonly WjGridGroupStep[];
  /**
   * The column whose values make the groups. `null` asks for one group of all the rows: its cells
   * say which columns the grid makes, in which order and with which labels.
   */
  readonly columnId: string | null;
  /** The columns whose values become headers, the outermost first; maybe none. */
  readonly pivotColumns: readonly string[];
  /** What each cell shows; at least one. */
  readonly values: readonly WjGridPivotRequestValue[];
  /**
   * How the groups are ordered; `null` for their own values, ascending. Blank cells come last in
   * both directions. Equal groups go by their own values, ascending, so that pages do not overlap.
   */
  readonly sort: WjGridPivotSort | null;
  /**
   * How many paths the grid can show: different ones, of every length. With more in the whole
   * question, answers may leave `cells` out, and the one for all the rows says `pathCount`.
   */
  readonly maxPaths: number;
}

/** A value that each cell of a pivot shows (#889). */
export interface WjGridPivotRequestValue {
  /** The column; `null` for the number of rows, whose `aggregate` is `'count'`. */
  readonly columnId: string | null;
  /**
   * The total wanted: `'count'` of a column counts its values that are not blank, and `'custom'`
   * is a function of the app.
   */
  readonly aggregate: WjGridAggregateName | 'custom';
}

/** How a server orders the groups of a pivot (#889). */
export interface WjGridPivotSort {
  /** Ascending or descending. */
  readonly direction: WjGridSortDirection;
  /** The cell that orders them; `null` for their own values. */
  readonly by: WjGridPivotSortCell | null;
}

/** The cell of each group that orders the groups of a pivot (#889). */
export interface WjGridPivotSortCell {
  /** The keys of the pivot columns, the outermost first; empty for the total of the group. */
  readonly path: readonly (string | null)[];
  /** An index in `values`. */
  readonly value: number;
}

/** What `loadPivot` answers (#889). */
export interface WjGridPivotPage {
  /** The groups of the page that was asked for, in order; without a `columnId`, all the rows. */
  readonly groups: readonly WjGridPivotGroup[];
  /** The groups of all the pages. A paginator needs it. `null` is as leaving it out. */
  readonly total?: number | null;
  /**
   * How many different paths there are, of every length, when `cells` was left out because they are
   * more than `maxPaths`. Read only where `columnId` is `null`.
   */
  readonly pathCount?: number | null;
}

/** A group of a pivot as a server knows it (#889). */
export interface WjGridPivotGroup {
  /**
   * The value its rows share, as in a filter by a set of values: `YYYY-MM-DD` for a date; `null`
   * for blank, and for all the rows.
   */
  readonly key: string | null;
  /** What the user reads; without it the grid makes a text from `key`. */
  readonly label?: string;
  /** The rows in it that pass the filters. */
  readonly count: number;
  /** The totals of all its rows, in the order of `values`. */
  readonly totals: readonly unknown[];
  /** One for each path that it has rows of. A path that is not there makes a blank cell. */
  readonly cells?: readonly WjGridPivotCell[];
}

/** What a group of a pivot has under one path (#889). */
export interface WjGridPivotCell {
  /** The keys of the pivot columns, the outermost first: of all of them, or of the first ones. */
  readonly path: readonly (string | null)[];
  /** The text of the last key, read where `columnId` is `null`. */
  readonly label?: string;
  /** The totals of its rows, in the order of `values`. */
  readonly totals: readonly unknown[];
}

/** How `wjGridRemotePivot` reads rows, groups and pivots (#889). */
export interface WjGridRemotePivotOptions<T, P = undefined> extends WjGridRemoteOptions<T, P> {
  /** Reads one page of the groups of the rows, while no pivot is shown (#785). */
  readonly loadGroups: NonNullable<WjGridRemoteOptions<T, P>['loadGroups']>;
  /**
   * Reads one page of the groups of a pivot with their cells, or all the rows as one group. When
   * the grid no longer needs the answer it unsubscribes and aborts `abortSignal`.
   */
  readonly loadPivot: (
    request: WjGridPivotRequest<P>,
    abortSignal: AbortSignal,
  ) => PromiseLike<WjGridPivotPage> | WjGridSubscribable<WjGridPivotPage>;
}
