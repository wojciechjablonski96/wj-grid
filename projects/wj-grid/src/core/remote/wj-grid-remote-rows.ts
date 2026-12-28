import { DestroyRef, computed, inject, isDevMode, signal, untracked } from '@angular/core';
import type { RemoteCount, RemoteFailure, RemotePort, RemoteView } from '../contracts/remote-port';
import type { WjGridRemoteOptions, WjGridRemoteStatus } from '../model/wj-grid-remote';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import { isPlainObject } from '../logic/plain-object';
import { isSameData } from '../logic/same-data';
import { registerRemotePort } from '../services/remote-ports';
import { KeptPages, isSameView } from './kept-pages';
import { loadOnce } from './load-once';

/**
 * Rows that a server sorts, filters and pages (#283). You say how to read one page; the grid asks
 * for the one it shows:
 *
 * ```ts
 * readonly shifts = wjGridRemoteRows({
 *   params: () => ({ unitId: this.unitId() }),
 *   load: ({ pageIndex, pageSize, sort, params }) =>
 *     this.api.shifts({ ...params, page: pageIndex, size: pageSize, sort }),
 * });
 * ```
 * ```html
 * <wj-grid #grid [rows]="shifts.rows" [remote]="shifts" … />
 * <wj-grid-paginator [for]="grid" />
 * ```
 *
 * Without a paginator the grid adds the next page as the user nears the end of the rows.
 *
 * Call it in an injection context, as in a field of a component: with it goes what is under way.
 * One serves one grid.
 */
export function wjGridRemoteRows<T, P = undefined>(
  options: WjGridRemoteOptions<T, P>,
): WjGridRemoteRows<T> {
  const store = new RemoteStore<T, P>(options);
  inject(DestroyRef).onDestroy(() => store.destroy());
  const remote: WjGridRemoteRows<T> = {
    rows: store.rows.asReadonly(),
    total: store.total,
    status: store.status.asReadonly(),
    error: store.error,
    retry: () => store.retry(),
    reload: () => store.reload(),
    update: (change) => store.update(change),
  };
  registerRemotePort(remote, store);
  return remote;
}

const DEFAULT_PAGE_SIZE = 50;

/** The rows of a list so far, and the page that comes next. */
interface ListPart<T> {
  readonly rows: readonly T[];
  readonly nextPage: number;
  /** How many rows to read at least: a reload gives back those shown. */
  readonly minRows: number;
  /** How many rows the last pages sent that are all in the list already. */
  readonly rowsAgain: number;
}

/** A page of a list, as the server sent it. */
interface SentPage<T> {
  readonly page: number;
  readonly rows: readonly T[];
}

/** An answer of `load`, with the total only when it is one. */
interface KnownPage<T> {
  readonly rows: readonly T[];
  readonly total: number | undefined;
}

/** The rows, the request under way and the pages kept; for the grid, a {@link RemotePort}. */
class RemoteStore<T, P> implements RemotePort {
  readonly rows = signal<readonly T[]>([]);
  readonly count = signal<RemoteCount | null>(null);
  readonly total = computed(() => this.count()?.total);
  /** Loading from the start: the grid asks as soon as it is drawn. */
  readonly status = signal<WjGridRemoteStatus>('loading');
  readonly failed = signal<RemoteFailure | null>(null);
  /** Never equal: an effect of the app hears of the same reason twice. */
  readonly error = computed(() => this.failed()?.reason, { equal: () => false });
  readonly answered = signal<RemoteView | null>(null);
  readonly isAdding = signal(false);
  readonly hasMore = signal(false);
  readonly params = computed(() => this.options.params?.(), { equal: isSameData });
  readonly maxSortKeys: number;
  readonly pageSize: number;

  private readonly kept = new KeptPages<T>();
  private asked: RemoteView | null = null;
  /** How many pages the grid has of the list shown. */
  private listPages = 0;
  /** How many of the server's first rows the list shown has for sure: the next page starts there. */
  private rowsRead = 0;
  /** The last page of the list that the server sent, while its rows are where they were. */
  private lastSent: SentPage<T> | null = null;
  /** A reload was asked for and is not there yet: the rows shown are old. */
  private isReloadDue = false;
  /** Asks again what was asked last: a view, or a reload of it. */
  private askAgain: () => void = () => undefined;
  /** Gives up the last request; nothing to do once it is answered. */
  private giveUp: () => void = () => undefined;
  private lastRequest = 0;
  private rowKey: (row: T) => unknown = (row) => row;
  private isConnected = false;
  private isDestroyed = false;

  constructor(private readonly options: WjGridRemoteOptions<T, P>) {
    this.maxSortKeys = options.maxSortKeys ?? Infinity;
    this.pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  }

  connect(rowKey: (row: unknown) => unknown): (() => void) | null {
    if (this.isConnected) {
      return null;
    }
    this.isConnected = true;
    this.rowKey = rowKey;
    return () => {
      this.isConnected = false;
      this.giveUp();
      // The next grid asks for its view, also when it is the same.
      this.asked = null;
      this.answered.set(null);
      this.kept.clear();
    };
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
    const kept = this.kept.get(view, untracked(this.total));
    if (kept) {
      this.giveUp();
      this.place(view, kept);
    } else {
      this.ask(view);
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
      this.ask(this.asked, true);
    }
  }

  update(change: (rows: readonly T[]) => readonly T[]): void {
    // Also when the row that changed is not shown: another page may have it.
    this.kept.clear();
    if (untracked(this.answered) !== null) {
      this.changeRows(change);
    }
    const status = untracked(this.status);
    const hasRowsElsewhere = untracked(this.rows).length === 0 && (untracked(this.total) ?? 0) > 0;
    if (this.asked && status === 'loading') {
      // An answer read before the change would undo it.
      this.askAgain();
    } else if (this.asked && status === 'ready' && hasRowsElsewhere) {
      this.ask(this.asked, true);
    }
  }

  destroy(): void {
    this.isDestroyed = true;
    this.giveUp();
  }

  private changeRows(change: (rows: readonly T[]) => readonly T[]): void {
    const before = untracked(this.rows);
    const rows = change(before);
    if (rows !== before) {
      this.lastSent = null;
      // The rows after a removed one move up on the server, some to a page read already (#739).
      const removed = this.withoutThoseIn(rows, before);
      this.forgetRead(removed.filter((row) => this.hasKey(row)).length);
      this.rows.set(rows);
      this.count.update((count) => withRowsAdded(count, rows.length - before.length));
    }
  }

  /** Counts rows that left the list out of those read. */
  private forgetRead(count: number): void {
    this.rowsRead = Math.max(this.rowsRead - count, 0);
  }

  /** Adds the pages that are missing up to the one asked for, or takes away those after it. */
  private showList(view: RemoteView): void {
    if (this.isReloadDue && this.isShown(view)) {
      this.ask(view, true);
      return;
    }
    const pages = view.page + 1;
    const isThere = this.isShown(view) && (pages <= this.listPages || !untracked(this.hasMore));
    if (!isThere) {
      this.ask(view);
      return;
    }
    this.giveUp();
    if (pages < this.listPages) {
      this.listPages = pages;
      this.hasMore.set(true);
      const before = untracked(this.rows);
      const rows = before.slice(0, pages * view.size);
      this.forgetRead(before.length - rows.length);
      this.rowsRead = Math.min(this.rowsRead, rows.length);
      this.rows.set(rows);
    }
    this.place(view, untracked(this.rows));
  }

  private ask(view: RemoteView, isReload = false): void {
    this.giveUp();
    if (this.isDestroyed) {
      return;
    }
    this.askAgain = () => this.ask(view, isReload);
    this.isReloadDue = isReload;
    const isNextPage = view.isList && !isReload && this.isShown(view);
    this.isAdding.set(isNextPage);
    this.status.set('loading');
    this.failed.set(null);
    if (view.isList) {
      this.askList(view, isNextPage ? this.shownPart(view) : this.emptyPart(view, isReload));
    } else {
      this.request(view, view.page, (page) => this.onPage(view, page));
    }
  }

  /** The list shown, which goes on. */
  private shownPart(view: RemoteView): ListPart<T> {
    const nextPage = Math.floor(this.rowsRead / view.size);
    return { rows: untracked(this.rows), nextPage, minRows: 0, rowsAgain: 0 };
  }

  /** A list from the start. */
  private emptyPart(view: RemoteView, isReload: boolean): ListPart<T> {
    this.lastSent = null;
    const isShorter = view.page + 1 < this.listPages;
    const isSameList = isReload && !isShorter && this.isShown(view);
    const minRows = isSameList ? untracked(this.rows).length : 0;
    return { rows: [], nextPage: 0, minRows, rowsAgain: 0 };
  }

  private request(view: RemoteView, page: number, next: (page: KnownPage<T>) => void): void {
    const { size, sort, filters, quickFilter } = view;
    const params = view.params as P;
    const request = { pageIndex: page, pageSize: size, sort, filters, quickFilter, params };
    const id = ++this.lastRequest;
    const giveUp = untracked(() =>
      loadOnce((abortSignal) => this.options.load(request, abortSignal), {
        next: (answer) =>
          isRowsPage(answer)
            ? next({ rows: answer.rows, total: knownTotal(answer.total) })
            : this.onFailure(view, new TypeError('`load` did not answer with `rows`')),
        error: (failure) => this.onFailure(view, failure),
      }),
    );
    // A `load` with the rows at hand answered already, and the next page may be under way.
    if (id === this.lastRequest) {
      this.giveUp = giveUp;
    }
  }

  private onPage(view: RemoteView, { rows, total }: KnownPage<T>): void {
    this.count.set({ view, total });
    if (rows.length === 0 && isPastTheEnd(view, total)) {
      // The grid sees the new total and asks for the last page.
      return;
    }
    this.kept.keep(view, total, rows);
    this.place(view, rows);
  }

  /** Reads the pages after `part` one by one, and shows them when all are there. */
  private askList(view: RemoteView, part: ListPart<T>): void {
    this.request(view, part.nextPage, ({ rows, total }) => {
      const pages = part.nextPage + 1;
      const rowsRead = pages * view.size;
      const added = this.withoutThoseIn(part.rows, rows);
      const list: ListPart<T> = {
        ...part,
        rows: [...part.rows, ...added],
        nextPage: pages,
        rowsAgain: added.length === 0 ? part.rowsAgain + rows.length : 0,
      };
      const sent = { page: part.nextPage, rows };
      // More rows again than the list has: the server started over.
      const isRepeated = this.isLastSentAgain(sent) || list.rowsAgain > list.rows.length;
      this.lastSent = sent;
      const isLast = rows.length < view.size || isRepeated || rowsRead >= (total ?? Infinity);
      const isShort = pages <= view.page || list.rows.length < part.minRows;
      this.count.set({ view, total });
      if (!isLast && (added.length === 0 || isShort)) {
        this.askList(view, list);
        return;
      }
      this.listPages = Math.min(pages, view.page + 1);
      this.rowsRead = rowsRead;
      this.hasMore.set(!isLast);
      this.place(view, list.rows);
    });
  }

  /** Whether a page has the rows of the one before: the server may send the same for ever. */
  private isLastSentAgain({ page, rows }: SentPage<T>): boolean {
    const last = this.lastSent;
    return last !== null && last.page !== page && !this.withoutThoseIn(last.rows, rows).length;
  }

  /** Whether a row has a key. Without an id a row is its own, and new when it is read again. */
  private hasKey(row: T): boolean {
    return typeof row !== 'object' || this.rowKey(row) !== row;
  }

  /** Pages by number shift when a row comes in on the server: some rows come twice. */
  private withoutThoseIn(before: readonly T[], rows: readonly T[]): readonly T[] {
    const keys = new Set(before.map((row) => this.rowKey(row)));
    return rows.filter((row) => !keys.has(this.rowKey(row)));
  }

  private place(view: RemoteView, rows: readonly T[]): void {
    this.rows.set(rows);
    this.failed.set(null);
    this.isAdding.set(false);
    this.isReloadDue = false;
    this.status.set('ready');
    if (!this.isShown(view)) {
      this.answered.set(shownAs(view));
    }
  }

  private onFailure(view: RemoteView, failure: unknown): void {
    this.failed.set({ reason: failure });
    this.status.set('error');
    if (!this.isShown(view)) {
      // Rows of another view would contradict the header.
      this.rows.set([]);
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

/** Whether the app's `load` answered as its type says. */
function isRowsPage(page: unknown): boolean {
  return isPlainObject(page) && Array.isArray(page['rows']);
}

/** The total of an answer when it is one; many servers say `null` for "not known". */
function knownTotal(total: unknown): number | undefined {
  if (typeof total === 'number' && Number.isInteger(total) && total >= 0) {
    return total;
  }
  if (isDevMode() && total !== undefined && total !== null) {
    console.warn(`wj-grid: \`load\` answered with the \`total\` "${total}", not a count; ignored.`);
  }
  return undefined;
}

function withRowsAdded(count: RemoteCount | null, added: number): RemoteCount | null {
  return count?.total === undefined ? count : { ...count, total: count.total + added };
}

/** Whether a page starts after the last row, while there are rows. */
function isPastTheEnd({ page, size }: RemoteView, total = 0): boolean {
  return total > 0 && page * size >= total;
}
