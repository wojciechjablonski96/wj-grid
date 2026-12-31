import type { Signal } from '@angular/core';
import type { WjGridRemoteStatus } from '../model/wj-grid-remote';

/**
 * Rows read from a server, page by page, as the grid asks for them (#283); with `loadGroups` also
 * the groups of the rows (#785).
 */
export interface WjGridRemoteRows<T> {
  /** The rows shown, for the grid's `rows`; those of the groups that were read. */
  readonly rows: Signal<readonly T[]>;
  /**
   * The rows of all the pages, as the last answer said; `undefined` when it did not. While rows are
   * grouped it is the `rowCount` of `loadGroups`, never a number of groups; for a tree it is the
   * `rowCount` of the answers for the top.
   */
  readonly total: Signal<number | undefined>;
  /**
   * Whether rows, or the outermost groups, are being read, are there, or could not be read. What a
   * group has is not in it: its own row says so.
   */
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
   * While a pivot is shown it changes nothing, as the rows are on the server: use `reload`.
   */
  update(change: (rows: readonly T[]) => readonly T[]): void;
}
