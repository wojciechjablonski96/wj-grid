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

/** What remote rows give the grid they are bound to (#283, D12). */
export interface RemotePort {
  /** Binds the grid; returns the call that unbinds it, or `null` when another grid is bound. */
  connect(): (() => void) | null;
  /** Asks for a view, unless it is the one asked for last. */
  show(view: RemoteView): void;
  retry(): void;
  /** What the app's `params` returns; the same object while it is equal. */
  readonly params: Signal<unknown>;
  /** The view that the rows answer: the same object until they answer another. */
  readonly answered: Signal<RemoteView | null>;
  readonly status: Signal<WjGridRemoteStatus>;
  /** What the last answer said, also one that a failure followed. */
  readonly count: Signal<RemoteCount | null>;
  readonly maxSortKeys: number;
}
