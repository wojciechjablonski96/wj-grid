import type { Signal } from '@angular/core';
import type { WjGridFilters } from '../model/wj-grid-filter';
import type { WjGridRemoteStatus } from '../model/wj-grid-remote';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { PageRequest } from './pager-port';

/** What the grid shows and a server answers: the question, and the page of it (#283). */
export interface RemoteView extends PageRequest {
  readonly sort: readonly WjGridSortKey[];
  readonly filters: WjGridFilters;
  readonly quickFilter: string;
  readonly params: unknown;
}

/** How many rows an answer said there are; `undefined` when it did not. */
export interface RemoteCount {
  /** What was asked. */
  readonly view: RemoteView;
  readonly total: number | undefined;
}

/** One failure of a request; also the same reason twice is two failures. */
export interface RemoteFailure {
  readonly reason: unknown;
}

/** What remote rows give the grid they are bound to (#283, D12). */
export interface RemotePort {
  /**
   * Binds the grid, which tells one row from another with `rowKey`; returns the call that unbinds
   * it, or `null` when another grid is bound.
   */
  connect(rowKey: (row: unknown) => unknown): (() => void) | null;
  /** Asks for a view, unless it is the one asked for last. */
  show(view: RemoteView): void;
  retry(): void;
  /** What the app's `params` returns; the same object while it is equal. */
  readonly params: Signal<unknown>;
  /**
   * The view that the rows answer: the same object until they answer another. That of a list stays
   * while the list grows, with page 0.
   */
  readonly answered: Signal<RemoteView | null>;
  readonly status: Signal<WjGridRemoteStatus>;
  /**
   * What failed, while the status is `error`: another object for each failure. A fast one follows
   * the one before with no `loading` in between that an effect could see.
   */
  readonly failed: Signal<RemoteFailure | null>;
  /** What the last answer said, also one that a failure followed. */
  readonly count: Signal<RemoteCount | null>;
  /** Whether the next page of a list is under way, or failed. */
  readonly isAdding: Signal<boolean>;
  /** Whether the list shown has rows after the last one. */
  readonly hasMore: Signal<boolean>;
  /** The rows of a page without a paginator. */
  readonly pageSize: number;
  readonly maxSortKeys: number;
}
