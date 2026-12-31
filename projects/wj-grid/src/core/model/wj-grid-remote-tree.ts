import type { WjGridRemoteOptions, WjGridRowsRequest, WjGridSubscribable } from './wj-grid-remote';

/** What a request for rows says besides whose rows they are. */
export type WjGridPageRequest<P = undefined> = Omit<WjGridRowsRequest<P>, 'group'>;

/** What `load` of a tree is asked for: one page of the rows directly under a parent (#885). */
export interface WjGridTreeRequest<P = undefined> extends WjGridPageRequest<P> {
  /** The id of the row whose rows are wanted; `null` for the rows at the top. */
  readonly parentId: string | number | null;
}

/** What `load` of a tree answers. */
export interface WjGridTreePage<T> {
  /**
   * The rows of the page that was asked for, in order: those directly under `parentId` that match
   * the filters, or that have a match somewhere below.
   */
  readonly rows: readonly T[];
  /**
   * The rows directly under that parent, on all the pages. A paginator needs it for the top. Without
   * it they end with a page that has fewer rows than asked for. `null` is as leaving it out.
   */
  readonly total?: number | null;
  /** The rows of all levels that match; read for the top only. */
  readonly rowCount?: number | null;
}

/** How `wjGridRemoteTree` reads rows. */
export interface WjGridRemoteTreeOptions<T, P = undefined> extends Pick<
  WjGridRemoteOptions<T, P>,
  'conditionsWithValues' | 'maxSortKeys' | 'pageSize' | 'params'
> {
  /**
   * Reads one page of the rows under one parent. When the grid no longer needs the answer it
   * unsubscribes and aborts `abortSignal`. Signals read in it are not followed: give them as
   * `params`.
   */
  readonly load: (
    request: WjGridTreeRequest<P>,
    abortSignal: AbortSignal,
  ) => PromiseLike<WjGridTreePage<T>> | WjGridSubscribable<WjGridTreePage<T>>;
  /**
   * How many rows are directly under a row, with the filters: a row with some has a button that
   * opens it. `true` when there are some and the server does not know how many.
   */
  readonly childCount: (row: T) => number | boolean;
  /**
   * Whether a row matches the filters. One that does not is there for a match below it: it is
   * dimmed. Without it every row counts as a match.
   */
  readonly matches?: (row: T) => boolean;
}
