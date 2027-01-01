import type { Signal } from '@angular/core';
import type { GroupRow } from '../logic/group-rows';
import type { SentGroups } from '../logic/place-in-groups';
import type { TreeLinks } from '../logic/row-tree';
import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import type { WjGridCombinedFilter } from '../model/wj-grid-combined-filter';
import type { WjGridFilters } from '../model/wj-grid-filter';
import type { WjGridRemoteStatus } from '../model/wj-grid-remote';
import type { WjGridPivotRequestValue, WjGridPivotSort } from '../model/wj-grid-remote-pivot';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { PageRequest } from './pager-port';
import type { ContentKey } from '../logic/content-key';

/** What the grid shows and a server answers: the question, and the page of it (#283). */
export interface RemoteView extends PageRequest {
  readonly sort: readonly WjGridSortKey[];
  readonly filters: WjGridFilters;
  readonly combinedFilter: WjGridCombinedFilter | null;
  readonly quickFilter: string;
  readonly params: unknown;
  /** The columns that group the rows, the outermost first (#785, D7). */
  readonly groupBy: readonly string[];
  /** The totals that the groups have, by column id; nothing without groups. */
  readonly aggregates: Readonly<Record<string, WjGridAggregateName | 'custom'>>;
  /** The pivot that the server makes; `null` for none (#889). */
  readonly pivot: PivotQuestion | null;
}

/** What is asked of a pivot, besides the row fields in `groupBy` (#889, D12). */
export interface PivotQuestion {
  /** The columns whose values become headers, the outermost first. */
  readonly columns: readonly string[];
  /** At least one. */
  readonly values: readonly PivotQuestionValue[];
  readonly sort: WjGridPivotSort | null;
  /** How many paths can be shown. */
  readonly maxPaths: number;
}

/** A value of a pivot: `aggregate` is what the server is asked for. */
export interface PivotQuestionValue extends WjGridPivotRequestValue {
  /** The total as people chose it, which is in the ids; `null` for that of the column. */
  readonly chosen: WjGridAggregateName | null;
}

/** What a server said of the columns of a pivot, with the question that it answers (#889, D12). */
export interface SentPivot {
  readonly question: PivotQuestion;
  readonly groupBy: readonly string[];
  /** The outermost paths, with the others in them; none when they are too many. */
  readonly roots: readonly GroupRow<unknown>[];
  /** How many paths there are, of every length. */
  readonly pathCount: number;
  /** All the rows, with the totals of every column. */
  readonly total: GroupRow<unknown>;
}

/** What an answer said there is on all the pages; `undefined` for what it did not say. */
export interface RemoteCount {
  /** What was asked. */
  readonly view: RemoteView;
  /** The rows, or the outermost groups. */
  readonly total: number | undefined;
  /** The rows, those in the groups too. */
  readonly rowCount: number | undefined;
}

/** One failure of a request; also the same reason twice is two failures. */
export interface RemoteFailure {
  readonly reason: unknown;
}

/** The grid, for the remote rows bound to it. */
export interface RemoteOwner {
  /** Tells one row from another. */
  rowKey(row: unknown): unknown;
  /** The path of the innermost group that the values of a row give, by these columns (#785, D3). */
  pathOf(row: unknown, columnIds: readonly string[]): string;
  /** The id of the parent that a row names; nothing for one at the top (#885). */
  parentOf(row: unknown): unknown;
  /** These rows of a tree were not here, or have another parent (#885, D13). */
  rowsCame(keys: readonly unknown[]): void;
  /** A block of this content is there. */
  contentRead(key: ContentKey): void;
  /** What the app's function failed with for a content; once for each failure. */
  contentFailed(key: ContentKey, reason: unknown): void;
}

/** What remote rows give the grid they are bound to (#283, D12). */
export interface RemotePort {
  /** Binds the grid; returns the call that unbinds it, or `null` when another one is bound. */
  connect(owner: RemoteOwner): (() => void) | null;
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
  /** Whether the server reads conditions and values in one filter (#884). */
  readonly conditionsWithValues: boolean;
  /** Whether the server can group the rows: the app gave `loadGroups`. */
  readonly canGroup: boolean;
  /** Whether the server can make a pivot, known before anything came (#889). */
  readonly canPivot: boolean;
  /** Whether the server reads the rows as a tree, known before anything came (#885). */
  readonly isTree: boolean;
  /** The groups that `answered` has; `null` when its rows are not grouped. */
  readonly groups: Signal<SentGroups | null>;
  /** The rows of `answered` as a tree; `null` when the server does not read them as one. */
  readonly tree: Signal<RemoteTree | null>;
  /** The columns of the pivot that `answered` has; `null` when it is of none (#889). */
  readonly pivot: Signal<SentPivot | null>;
  /** The contents whose next block is under way or failed. */
  readonly pending: Signal<ReadonlyMap<ContentKey, PendingContent>>;
  /**
   * Asks for the next block of a content, unless it is under way or there is none. Nothing while
   * the rows shown are about to be replaced.
   */
  ask(key: ContentKey): void;
  /** Gives up what is under way for a content and for those in it. What came of them stays. */
  giveUp(key: ContentKey): void;
}

/**
 * The rows of a tree that a server sends parent by parent, as far as they are here (#885). Another
 * object after each change.
 */
export interface RemoteTree {
  /** The parent of each row of `rows`; a server decides it, so none is circular. */
  readonly links: TreeLinks;
  /** What the app says of the rows under a row: how many, or whether there are any. */
  childCount(row: unknown): number | boolean;
  /** Whether a row matches the filters; else it is there for one below it (D8). */
  isMatch(row: unknown): boolean;
  /** What is read of the rows under a row; `null` for one that is not here. */
  contentOf(key: unknown): TreeContent | null;
  /** The last known parent of a row, also of one that is not here any more (D13). */
  parentOf(key: unknown): unknown;
}

/** What is read of the rows directly under a row. */
export interface TreeContent {
  readonly loaded: number;
  /** How many blocks they came in; none for rows that only the app put there. */
  readonly blocks: number;
  /** Whether nothing comes after them. */
  readonly hasEnded: boolean;
  /** They are from before a reload. */
  readonly isOld: boolean;
  readonly total: number | undefined;
}

export type PendingContent = 'loading' | 'failed';
