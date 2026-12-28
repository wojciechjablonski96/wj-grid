import type { Signal } from '@angular/core';
import type { WjGridFilters } from './wj-grid-filter';
import type { WjGridSortKey } from './wj-grid-sort';

/** What `load` is asked for: one page of rows, in an order, with filters (#283). */
export interface WjGridRowsRequest<P = undefined> {
  /** The page, from 0. */
  readonly pageIndex: number;
  /** The rows of a page. */
  readonly pageSize: number;
  /** The keys that take effect, primary first; empty for the server's own order. */
  readonly sort: readonly WjGridSortKey[];
  /** The filters that take effect, by column id, as the user typed them. */
  readonly filters: WjGridFilters;
  /** The text of the quick filter, without spaces around it; `''` for none. */
  readonly quickFilter: string;
  /** What `params` returned. */
  readonly params: P;
}

/** What `load` answers. */
export interface WjGridRowsPage<T> {
  /** The rows of the page that was asked for, in order. */
  readonly rows: readonly T[];
  /**
   * The rows of all the pages, with the filters. A paginator needs it. Without it a list ends with
   * a page that has fewer rows than asked for. `null` is as leaving it out.
   */
  readonly total?: number | null;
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

/** How `wjGridRemoteRows` reads rows. */
export interface WjGridRemoteOptions<T, P = undefined> {
  /**
   * Reads one page. When the grid no longer needs the answer it unsubscribes and aborts
   * `abortSignal`. Signals read in it are not followed: give them as `params`.
   */
  readonly load: (
    request: WjGridRowsRequest<P>,
    abortSignal: AbortSignal,
  ) => PromiseLike<WjGridRowsPage<T>> | WjGridSubscribable<WjGridRowsPage<T>>;
  /**
   * What else the server is asked, as plain data, such as the unit whose rows are shown. When a
   * signal it reads makes it another value, the grid shows the first page for it.
   */
  readonly params?: () => P;
  /** The rows read at a time without a paginator; 50 by default. */
  readonly pageSize?: number;
  /** How many keys the server sorts by; any number by default. */
  readonly maxSortKeys?: number;
}

/** Whether rows are on their way, there, or could not be read. */
export type WjGridRemoteStatus = 'loading' | 'ready' | 'error';

/** Rows read from a server, page by page, as the grid asks for them (#283). */
export interface WjGridRemoteRows<T> {
  /** The rows shown, for the grid's `rows`. */
  readonly rows: Signal<readonly T[]>;
  /** The rows of all the pages, as the last answer said; `undefined` when it did not. */
  readonly total: Signal<number | undefined>;
  /** Whether rows are being read, are there, or could not be read. */
  readonly status: Signal<WjGridRemoteStatus>;
  /** What `load` failed with, while `status` is `'error'`. */
  readonly error: Signal<unknown>;
  /** After a failure, asks the same again. */
  retry(): void;
  /** Asks again for what is shown; the rows stay until the answer. */
  reload(): void;
  /**
   * Changes the rows shown without asking the server, for what the app knows, as after a save:
   * `shifts.update((rows) => wjGridChangeRows(rows, { rowId, put: [saved] }))`.
   * A list may read a page again: a row taken out before the server deleted it can come back.
   */
  update(change: (rows: readonly T[]) => readonly T[]): void;
}
