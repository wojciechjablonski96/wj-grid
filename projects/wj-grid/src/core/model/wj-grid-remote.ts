import type { WjGridAggregateName } from './wj-grid-aggregate';
import type { WjGridCombinedFilter } from './wj-grid-combined-filter';
import type { WjGridFilters } from './wj-grid-filter';
import type { WjGridSortKey } from './wj-grid-sort';

/** A group around what is asked for (#785). */
export interface WjGridGroupStep {
  /** The column whose value its rows share. */
  readonly columnId: string;
  /** That value, as in a filter by a set of values; `null` for blank. */
  readonly key: string | null;
}

/** What a request for a page of rows says, wherever they are (#885). */
export interface WjGridRequestBase<P = undefined> {
  /** The page, from 0. */
  readonly pageIndex: number;
  /** The rows of a page. */
  readonly pageSize: number;
  /** The keys that take effect, primary first; empty for the server's own order. */
  readonly sort: readonly WjGridSortKey[];
  /** The filters that take effect, by column id, as the user typed them. */
  readonly filters: WjGridFilters;
  /**
   * What takes effect of the filter across columns, `null` for none: the rows must pass it too,
   * besides `filters` (#787). A request can hold anything, whatever the grid sends: before making
   * a query of it, check the columns, the operators, the type and number of the values, the depth
   * of the groups and the number of conditions.
   */
  readonly combinedFilter: WjGridCombinedFilter | null;
  /** The text of the quick filter, without spaces around it; `''` for none. */
  readonly quickFilter: string;
  /** What `params` returned. */
  readonly params: P;
}

/** What `load` is asked for: one page of rows, in an order, with filters (#283). */
export interface WjGridRowsRequest<P = undefined> extends WjGridRequestBase<P> {
  /**
   * The group whose rows are wanted, after those around it, the outermost first; empty when the
   * rows are not grouped (#785).
   */
  readonly group: readonly WjGridGroupStep[];
}

/** What `load` answers. */
export interface WjGridRowsPage<T> {
  /** The rows of the page that was asked for, in order. */
  readonly rows: readonly T[];
  /**
   * The rows of all the pages, with the filters. A paginator needs it. Without it a list ends with
   * a page that has fewer rows than asked for. `null` is as leaving it out. In a group, the rows
   * of that group.
   */
  readonly total?: number | null;
}

/** What `loadGroups` is asked for: one page of the groups in a group, or of the outermost (#785). */
export interface WjGridGroupsRequest<P = undefined> {
  /** The page, from 0. */
  readonly pageIndex: number;
  /** The groups of a page. */
  readonly pageSize: number;
  /**
   * The keys that order these groups: of `columnId`, or of a column in `aggregates`. Without any,
   * order them by the value of `columnId`, blanks last.
   */
  readonly sort: readonly WjGridSortKey[];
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
  /** The column whose values make the groups. */
  readonly columnId: string;
  /** The totals wanted, by column id; `'custom'` for a column whose `aggregate` is a function. */
  readonly aggregates: Readonly<Record<string, WjGridAggregateName | 'custom'>>;
}

/** A group as a server knows it (#785). */
export interface WjGridServerGroup {
  /**
   * The value its rows share, as in a filter by a set of values: `YYYY-MM-DD` for a date; `null`
   * for blank.
   */
  readonly key: string | null;
  /** What the user reads; without it the grid makes a text from `key`. */
  readonly label?: string;
  /** The rows in it with the filters, those of inner groups too. */
  readonly count: number;
  /** The totals asked for, by column id; one left out is blank. */
  readonly totals?: Readonly<Record<string, unknown>>;
}

/** What `loadGroups` answers (#785). */
export interface WjGridGroupsPage {
  /** The groups of the page that was asked for, in order. */
  readonly groups: readonly WjGridServerGroup[];
  /** The groups of all the pages. A paginator needs it. `null` is as leaving it out. */
  readonly total?: number | null;
  /** The rows in all these groups, on every page; read for the outermost groups only. */
  readonly rowCount?: number | null;
}

/** Something to subscribe to, such as an RxJS `Observable`; its first value counts, and
 * an end without one is a failure. */
export interface WjGridSubscribable<V> {
  /** Starts it; the grid unsubscribes when it no longer needs the answer. */
  subscribe(observer: {
    next: (value: V) => void;
    error: (failure: unknown) => void;
    complete: () => void;
  }): { unsubscribe(): void };
}

/** What a server is asked besides, and what it can do, whatever its rows are (#885). */
export interface WjGridRemoteOptionsBase<P = undefined> {
  /**
   * What else the server is asked, as plain data, such as the unit whose rows are shown. When a
   * signal it reads makes it another value, the grid shows the first page for it.
   */
  readonly params?: () => P;
  /** The rows, or the groups, read at a time without a paginator; 50 by default. */
  readonly pageSize?: number;
  /** How many keys the server sorts by; any number by default. */
  readonly maxSortKeys?: number;
  /**
   * Whether the server reads `andValues`, the values beside the conditions of a filter, in all that
   * it is asked. `false` by default: users are not offered both, and `andValues` set by the app has
   * no effect.
   */
  readonly conditionsWithValues?: boolean;
}

/** How `wjGridRemoteRows` reads rows. */
export interface WjGridRemoteOptions<T, P = undefined> extends WjGridRemoteOptionsBase<P> {
  /**
   * Reads one page. When the grid no longer needs the answer it unsubscribes and aborts
   * `abortSignal`. Signals read in it are not followed: give them as `params`.
   */
  readonly load: (
    request: WjGridRowsRequest<P>,
    abortSignal: AbortSignal,
  ) => PromiseLike<WjGridRowsPage<T>> | WjGridSubscribable<WjGridRowsPage<T>>;
  /**
   * Reads one page of the groups of the rows, with their totals (#785). Without it the rows cannot
   * be grouped. It is there or not from the start: adding it later does nothing.
   */
  readonly loadGroups?: (
    request: WjGridGroupsRequest<P>,
    abortSignal: AbortSignal,
  ) => PromiseLike<WjGridGroupsPage> | WjGridSubscribable<WjGridGroupsPage>;
}

/** Whether rows are on their way, there, or could not be read. */
export type WjGridRemoteStatus = 'loading' | 'ready' | 'error';
