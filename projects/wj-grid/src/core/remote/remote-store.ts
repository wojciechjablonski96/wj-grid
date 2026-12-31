import { type Signal, computed, signal, untracked } from '@angular/core';
import type {
  RemoteCount,
  RemoteFailure,
  RemoteOwner,
  RemotePort,
  RemoteView,
} from '../contracts/remote-port';
import type { WjGridRemoteOptions, WjGridRemoteStatus } from '../model/wj-grid-remote';
import { SentGroup } from '../logic/place-in-groups';
import { isSameData } from '../logic/same-data';
import { KeptPages, isSameView } from './kept-pages';
import { type ListPart, LoadedList } from './loaded-list';
import type { PivotAnswers } from './pivot-answers';
import type { PivotColumns } from './pivot-columns';
import type { ContentsHost, RemoteContents } from './remote-contents';
import type { BlockReader, BlockRequest, RemoteBlock, RemoteEntry } from './remote-reader';
import type { ContentKey } from '../logic/content-key';

const DEFAULT_PAGE_SIZE = 50;

/** Before a grid is there: each row is its own, and nothing groups them. */
const NO_OWNER: RemoteOwner = {
  rowKey: (row) => row,
  parentOf: () => null,
  pathOf: () => '[]',
  rowsCame: () => undefined,
  contentRead: () => undefined,
  contentFailed: () => undefined,
};

const NO_PIVOT: RemotePort['pivot'] = signal(null).asReadonly();

/** What a store takes of the options of the app. */
type StoreOptions<T, P> = Pick<
  WjGridRemoteOptions<T, P>,
  'conditionsWithValues' | 'maxSortKeys' | 'pageSize' | 'params'
>;

/** A block of the top entries. */
type TopRequest = Pick<BlockRequest, 'columns' | 'page' | 'view'>;

/** What differs from one kind of remote rows to another. */
export interface RemoteStoreParts<T> {
  /** Reads the top entries. */
  readonly reader: BlockReader<T, never>;
  /** Makes what holds the content of the top entries. */
  readonly contents: (host: ContentsHost) => RemoteContents<T>;
  readonly canGroup: boolean;
  readonly isTree: boolean;
  /** Holds the columns of a pivot, for a server that can make one (#889). */
  readonly pivot?: PivotAnswers;
}

/**
 * The top entries, which are the rows or the outermost groups, with the request under way and the
 * pages kept; for the grid, a {@link RemotePort}. What is inside them is in {@link RemoteContents}.
 */
export class RemoteStore<T, P> implements RemotePort {
  readonly count = signal<RemoteCount | null>(null);
  /** The rows of all the pages. */
  readonly total = computed(() => this.count()?.rowCount);
  /** Loading from the start: the grid asks as soon as it is drawn. */
  readonly status = signal<WjGridRemoteStatus>('loading');
  readonly failed = signal<RemoteFailure | null>(null);
  /** Never equal: an effect of the app hears of the same reason twice. */
  readonly error = computed(() => this.failed()?.reason, { equal: () => false });
  readonly answered = signal<RemoteView | null>(null);
  readonly isAdding = signal(false);
  readonly hasMore = signal(false);
  readonly groups: RemotePort['groups'];
  readonly tree: RemotePort['tree'];
  readonly pivot: RemotePort['pivot'];
  readonly pending: RemotePort['pending'];
  /** The rows of the page or of the list, or those loaded in the contents. */
  readonly rows: Signal<readonly T[]>;
  readonly params = computed(() => this.options.params?.(), { equal: isSameData });
  readonly maxSortKeys: number;
  readonly conditionsWithValues: boolean;
  readonly pageSize: number;
  readonly canGroup: boolean;
  readonly canPivot: boolean;
  readonly isTree: boolean;

  /** What the pages are made of: rows; while they are grouped, the outermost groups. */
  private readonly entries = signal<readonly RemoteEntry<T>[]>([]);
  private readonly contents: RemoteContents<T>;
  private readonly kept = new KeptPages<RemoteEntry<T>>();
  private asked: RemoteView | null = null;
  private owner = NO_OWNER;
  private readonly list = new LoadedList<RemoteEntry<T>>((entry) =>
    entry instanceof SentGroup ? entry.path : this.owner.rowKey(entry),
  );
  /** A reload was asked for and nothing came since: what is shown, or kept in contents, is old. */
  private isReloadDue = false;
  /** Asks again what was asked last: a view, or a reload of it. */
  private askAgain: () => void = () => undefined;
  /** Gives up the last request; nothing to do once it is answered. */
  private giveUpLast: () => void = () => undefined;
  private lastRequest = 0;
  private isConnected = false;
  private isDestroyed = false;

  constructor(
    private readonly options: StoreOptions<T, P>,
    private readonly parts: RemoteStoreParts<T>,
  ) {
    this.maxSortKeys = options.maxSortKeys ?? Infinity;
    this.conditionsWithValues = options.conditionsWithValues ?? false;
    this.pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    this.canGroup = parts.canGroup;
    this.canPivot = parts.pivot !== undefined;
    this.pivot = parts.pivot?.sent ?? NO_PIVOT;
    this.isTree = parts.isTree;
    this.contents = parts.contents({
      owner: () => this.owner,
      pageSize: this.pageSize,
      leaveTop: (keys) => this.leaveTop(keys),
    });
    this.groups = this.contents.sent;
    this.tree = this.contents.tree;
    this.pending = this.contents.pending;
    this.rows = computed(() => this.contents.rows() ?? (this.entries() as readonly T[]));
  }

  connect(owner: RemoteOwner): (() => void) | null {
    if (this.isConnected) {
      return null;
    }
    this.isConnected = true;
    this.owner = owner;
    return () => {
      this.isConnected = false;
      this.owner = NO_OWNER;
      this.giveUpLast();
      this.contents.giveUpAll();
      // The next grid asks for its view, also when it is the same.
      this.asked = null;
      this.answered.set(null);
      this.kept.clear();
      this.dropPivot();
    };
  }

  /** The groups of a pivot mean nothing without its columns, so the next answer is a first one. */
  private dropPivot(): void {
    if (untracked(this.pivot) !== null) {
      this.entries.set([]);
      this.contents.clear();
      this.hasMore.set(false);
      this.isAdding.set(false);
      this.failed.set(null);
      this.status.set('loading');
    }
    this.parts.pivot?.forget();
  }

  show(view: RemoteView): void {
    if (isSameView(this.asked, view)) {
      return;
    }
    this.asked = view;
    if (view.isList) {
      this.showList(view);
      return;
    }
    const kept = this.kept.get(view, untracked(this.count)?.total);
    if (kept) {
      this.giveUpLast();
      this.place(view, kept);
    } else {
      this.askFor(view);
    }
  }

  retry(): void {
    if (untracked(this.status) === 'error') {
      this.askAgain();
    }
  }

  reload(): void {
    this.kept.clear();
    if (this.asked) {
      this.askFor(this.asked, true);
    }
  }

  update(change: (rows: readonly T[]) => readonly T[]): void {
    // Also when the row that changed is not shown: another page may have it.
    this.kept.clear();
    this.contents.forgetElsewhere();
    const answered = untracked(this.answered);
    if (answered === null) {
      this.parts.pivot?.forget();
    } else if (answered.pivot) {
      // The rows of a pivot are on the server only.
      this.parts.pivot?.warnings.warn('update');
    } else {
      this.changeRows(change);
    }
    const status = untracked(this.status);
    const { total = 0 } = untracked(this.count) ?? {};
    const hasRowsElsewhere = untracked(this.entries).length === 0 && total > 0;
    if (this.asked && status === 'loading') {
      // An answer read before the change would undo it.
      this.askAgain();
    } else if (this.asked && status === 'ready' && hasRowsElsewhere) {
      this.askFor(this.asked, true);
    }
  }

  ask(key: ContentKey): void {
    // Contents that are about to go need nothing more.
    if (!this.isBeingReplaced() && !this.isDestroyed) {
      this.contents.ask(key);
    }
  }

  giveUp(key: ContentKey): void {
    this.contents.giveUp(key);
  }

  destroy(): void {
    this.isDestroyed = true;
    this.giveUpLast();
    this.contents.giveUpAll();
  }

  /** Rows that were at the top are under others now, also those of pages that are kept. */
  private leaveTop(keys: ReadonlySet<unknown>): void {
    const isGone = (entry: RemoteEntry<T>): boolean => keys.has(this.owner.rowKey(entry));
    const entries = untracked(this.entries);
    const left = entries.filter((entry) => !isGone(entry));
    this.list.change(entries, left);
    this.entries.set(left);
    this.kept.takeOut(isGone);
    if (untracked(this.isAdding) && untracked(this.status) === 'loading') {
      // The page under way would come after the rows that were there.
      this.askAgain();
    }
  }

  /** Whether another question, or the same one again, waits for its answer. */
  private isBeingReplaced(): boolean {
    const answered = untracked(this.answered);
    const isAskedAgain = this.isReloadDue && untracked(this.status) === 'loading';
    return isAskedAgain || answered === null || !isSameQuestion(this.asked, answered);
  }

  private changeRows(change: (rows: readonly T[]) => readonly T[]): void {
    const before = untracked(this.rows);
    if (untracked(this.contents.rows) !== null) {
      this.changeTop(this.contents.change(change), before.length);
      return;
    }
    const rows = change(before);
    if (rows !== before) {
      this.list.change(before, rows);
      this.entries.set(rows);
      const added = rows.length - before.length;
      this.count.update((count) => count && withRowsAdded(count, added));
    }
  }

  /** The app changed the rows in the contents, and only the top entries `left` are left. */
  private changeTop(left: readonly RemoteEntry<T>[] | null, rowsBefore: number): void {
    if (left === null) {
      return;
    }
    const entries = untracked(this.entries);
    this.list.change(entries, left);
    this.entries.set(left);
    const addedEntries = left.length - entries.length;
    const addedRows = untracked(this.rows).length - rowsBefore;
    this.count.update(
      (count) =>
        count && {
          ...count,
          total: plus(count.total, addedEntries),
          rowCount: plus(count.rowCount, addedRows),
        },
    );
  }

  /** Adds the pages that are missing up to the one asked for, or takes away those after it. */
  private showList(view: RemoteView): void {
    if (this.isReloadDue && this.isShown(view)) {
      this.askFor(view, true);
      return;
    }
    const pages = view.page + 1;
    const isThere = this.isShown(view) && (pages <= this.list.pages || !untracked(this.hasMore));
    if (!isThere) {
      this.askFor(view);
      return;
    }
    this.giveUpLast();
    if (pages < this.list.pages) {
      this.hasMore.set(true);
      this.entries.set(this.list.shorten(untracked(this.entries), view.size, pages));
    }
    this.place(view, untracked(this.entries));
  }

  private askFor(view: RemoteView, isReload = false): void {
    this.giveUpLast();
    if (this.isDestroyed) {
      return;
    }
    if (isReload || !isSameQuestion(untracked(this.answered), view)) {
      this.contents.giveUpAll();
    }
    this.askAgain = () => this.askFor(view, isReload);
    // Another page asked for meanwhile does not make the contents newer.
    this.isReloadDue ||= isReload;
    const isNextPage = view.isList && !isReload && this.isShown(view);
    this.isAdding.set(isNextPage);
    this.status.set('loading');
    this.failed.set(null);
    if (view.isList) {
      const part = isNextPage ? this.shownPart(view) : this.emptyPart(view, isReload);
      this.askList(view, part, this.columnsToAsk(view));
    } else {
      const wanted = { view, page: view.page, columns: this.columnsToAsk(view) };
      this.request(wanted, (page) => this.onPage(view, page));
    }
  }

  /** The columns of a pivot go with the first block of a run (#889, D10). */
  private columnsToAsk(view: RemoteView): 'ask' | undefined {
    return this.isReloadDue || this.parts.pivot?.needs(view) ? 'ask' : undefined;
  }

  /** The list shown, which goes on. */
  private shownPart(view: RemoteView): ListPart<RemoteEntry<T>> {
    return this.list.goOn(untracked(this.entries), view.size, view.page + 1);
  }

  /** A list from the start. */
  private emptyPart(view: RemoteView, isReload: boolean): ListPart<RemoteEntry<T>> {
    const pages = view.page + 1;
    const isSameList = isReload && pages >= this.list.pages && this.isShown(view);
    const minEntries = isSameList ? untracked(this.entries).length : 0;
    return this.list.startAgain(view.size, pages, minEntries);
  }

  private request(wanted: TopRequest, next: (block: RemoteBlock<T>) => void): void {
    const { view } = wanted;
    const id = ++this.lastRequest;
    const giveUp = this.parts.reader.read(
      { ...wanted, content: null, size: view.size },
      { next, error: (reason) => this.onFailure(view, reason) },
    );
    // A `load` with the rows at hand answered already, and the next page may be under way.
    if (id === this.lastRequest) {
      this.giveUpLast = giveUp;
    }
  }

  private onPage(view: RemoteView, { entries, total, rowCount, columns }: RemoteBlock<T>): void {
    this.count.set({ view, total, rowCount });
    if (entries.length === 0 && isPastTheEnd(view, total)) {
      // The grid sees the new total and asks for the last page.
      return;
    }
    this.kept.keep(view, total, entries);
    this.place(view, entries, columns);
  }

  /** Reads the pages after `part` one by one, and shows them when all are there. */
  private askList(
    view: RemoteView,
    part: ListPart<RemoteEntry<T>>,
    columns: BlockRequest['columns'],
  ): void {
    this.request({ view, page: part.nextPage, columns }, (block) => {
      const step = this.list.add(part, block);
      this.count.set({ view, total: block.total, rowCount: block.rowCount });
      if (!step.isComplete) {
        this.askList(view, step.part, block.columns);
        return;
      }
      this.hasMore.set(!step.hasEnded);
      this.place(view, step.part.entries, block.columns);
    });
  }

  private place(
    view: RemoteView,
    entries: readonly RemoteEntry<T>[],
    columns?: PivotColumns,
  ): void {
    this.entries.set(entries);
    this.parts.pivot?.place(view, columns);
    this.failed.set(null);
    this.isAdding.set(false);
    this.status.set('ready');
    // Contents may ask for more at once, and an answer to that must find nothing under way here.
    this.placeContents(view, entries);
    this.isReloadDue = false;
    if (!this.isShown(view)) {
      this.answered.set(shownAs(view));
    }
  }

  private placeContents(view: RemoteView, entries: readonly RemoteEntry<T>[]): void {
    if (!this.contents.isFor(view)) {
      this.contents.clear();
      return;
    }
    const shown = {
      entries,
      blocks: view.isList ? this.list.pages : 1,
      total: untracked(this.count)?.total,
      hasEnded: !(view.isList && untracked(this.hasMore)),
    };
    const top = { shown, kept: this.kept.all() };
    if (!isSameQuestion(untracked(this.answered), view)) {
      this.contents.start(view, top);
    } else if (this.isReloadDue) {
      this.contents.startAgain(view, top);
    } else {
      this.contents.show(view, top);
    }
  }

  private onFailure(view: RemoteView, failure: unknown): void {
    this.failed.set({ reason: failure });
    this.status.set('error');
    if (!this.isShown(view)) {
      // Rows of another view would contradict the header.
      this.entries.set([]);
      this.contents.clear();
      this.parts.pivot?.hide();
      this.answered.set(null);
    }
  }

  private isShown(view: RemoteView): boolean {
    return isSameView(untracked(this.answered), shownAs(view));
  }
}

/** A list is the same view while it grows. */
function shownAs(view: RemoteView): RemoteView {
  return view.isList ? { ...view, page: 0 } : view;
}

/** Whether two views ask for the same, maybe for another page of it. */
function isSameQuestion(a: RemoteView | null, b: RemoteView | null): boolean {
  return a !== null && b !== null && isSameView(a, { ...b, page: a.page, size: a.size });
}

function withRowsAdded(count: RemoteCount, added: number): RemoteCount {
  const total = plus(count.total, added);
  return { ...count, total, rowCount: total };
}

/** A number that may not be known, with more. */
function plus(count: number | undefined, added: number): number | undefined {
  return count === undefined ? undefined : count + added;
}

/** Whether a page starts after the last row, while there are rows. */
function isPastTheEnd({ page, size }: RemoteView, total = 0): boolean {
  return total > 0 && page * size >= total;
}
