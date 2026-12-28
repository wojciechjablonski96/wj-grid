import type { WjGridSubscribable } from './wj-grid-remote';

/** Rows of a tree that load what is under them when the user opens them (#286). */
export interface WjGridLazyChildren<T> {
  /** Whether a row has children that are not in `rows` yet; also asked of a row that has some. */
  readonly hasMore: (row: T) => boolean;
  /**
   * Loads them into the app's own `rows`; what it answers says only that it is done, once: of a
   * stream, the first value or the end. The signal is aborted when the row or the grid is gone.
   */
  readonly load: (
    row: T,
    abortSignal: AbortSignal,
  ) => PromiseLike<unknown> | WjGridSubscribable<unknown>;
}
