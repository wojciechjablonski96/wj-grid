import type { Signal } from '@angular/core';
import type { WjGridRemoteStatus } from '../model/wj-grid-remote';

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
