import { DestroyRef, computed, inject, signal, untracked } from '@angular/core';
import type { RemoteCount, RemotePort, RemoteView } from '../contracts/remote-port';
import type {
  WjGridRemoteOptions,
  WjGridRemoteRows,
  WjGridRemoteStatus,
  WjGridRowsPage,
} from '../model/wj-grid-remote';
import { isPlainObject } from '../logic/plain-object';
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
 *   load: ({ page, size, sort, params }) => this.api.shifts({ ...params, page, size, sort }),
 * });
 * ```
 * ```html
 * <wj-grid #grid [rows]="shifts.rows" [remote]="shifts" … />
 * <wj-grid-paginator [for]="grid" />
 * ```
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
    failure: store.failure.asReadonly(),
    retry: () => store.retry(),
    reload: () => store.reload(),
    update: (change) => store.update(change),
  };
  registerRemotePort(remote, store);
  return remote;
}

/** The rows, the request under way and the pages kept; for the grid, a {@link RemotePort}. */
class RemoteStore<T, P> implements RemotePort {
  readonly rows = signal<readonly T[]>([]);
  readonly count = signal<RemoteCount | null>(null);
  readonly total = computed(() => this.count()?.total);
  /** Loading from the start: the grid asks as soon as it is drawn. */
  readonly status = signal<WjGridRemoteStatus>('loading');
  readonly failure = signal<unknown>(undefined);
  readonly answered = signal<RemoteView | null>(null);
  readonly params = computed(() => this.options.params?.(), { equal: isSameData });
  readonly maxSortKeys: number;

  private readonly kept = new KeptPages<T>();
  private asked: RemoteView | null = null;
  /** Gives up the last request; nothing to do once it is answered. */
  private giveUp: () => void = () => undefined;
  private isConnected = false;
  private isDestroyed = false;

  constructor(private readonly options: WjGridRemoteOptions<T, P>) {
    this.maxSortKeys = options.maxSortKeys ?? Infinity;
  }

  connect(): (() => void) | null {
    if (this.isConnected) {
      return null;
    }
    this.isConnected = true;
    return () => {
      this.isConnected = false;
      this.giveUp();
      // The next grid asks for its view, also when it is the same.
      this.asked = null;
      this.kept.clear();
    };
  }

  show(view: RemoteView): void {
    if (isSameView(this.asked, view)) {
      return;
    }
    this.asked = view;
    const kept = this.kept.get(view, untracked(this.total));
    if (kept) {
      this.giveUp();
      this.place(view, kept);
    } else {
      this.ask(view);
    }
  }

  retry(): void {
    if (this.asked && untracked(this.status) === 'error') {
      this.ask(this.asked);
    }
  }

  reload(): void {
    this.kept.clear();
    if (this.asked) {
      this.ask(this.asked);
    }
  }

  update(change: (rows: readonly T[]) => readonly T[]): void {
    // Also when the row that changed is not shown: another page may have it.
    this.kept.clear();
    if (untracked(this.answered) !== null) {
      this.changeRows(change);
    }
    const isUnderWay = untracked(this.status) === 'loading';
    const hasRowsElsewhere =
      untracked(this.status) === 'ready' &&
      untracked(this.rows).length === 0 &&
      (untracked(this.total) ?? 0) > 0;
    // An answer read before the change would undo it.
    if (this.asked && (isUnderWay || hasRowsElsewhere)) {
      this.ask(this.asked);
    }
  }

  private changeRows(change: (rows: readonly T[]) => readonly T[]): void {
    const before = untracked(this.rows);
    const rows = change(before);
    if (rows !== before) {
      this.rows.set(rows);
      this.count.update((count) => withRowsAdded(count, rows.length - before.length));
    }
  }

  destroy(): void {
    this.isDestroyed = true;
    this.giveUp();
  }

  private ask(view: RemoteView): void {
    this.giveUp();
    if (this.isDestroyed) {
      return;
    }
    this.status.set('loading');
    this.failure.set(undefined);
    const request = { ...view, params: view.params as P };
    this.giveUp = untracked(() =>
      loadOnce((abortSignal) => this.options.load(request, abortSignal), {
        next: (page) =>
          isRowsPage(page)
            ? this.onAnswer(view, page)
            : this.onFailure(view, new TypeError('`load` did not answer with `rows`')),
        error: (failure) => this.onFailure(view, failure),
      }),
    );
  }

  private onAnswer(view: RemoteView, { rows, total }: WjGridRowsPage<T>): void {
    this.count.set({ view, total });
    if (rows.length === 0 && isPastTheEnd(view, total)) {
      // The grid sees the new total and asks for the last page.
      return;
    }
    this.kept.keep(view, total, rows);
    this.place(view, rows);
  }

  private place(view: RemoteView, rows: readonly T[]): void {
    this.rows.set(rows);
    this.failure.set(undefined);
    this.status.set('ready');
    if (!isSameView(untracked(this.answered), view)) {
      this.answered.set(view);
    }
  }

  private onFailure(view: RemoteView, failure: unknown): void {
    this.failure.set(failure);
    this.status.set('error');
    if (!isSameView(untracked(this.answered), view)) {
      // Rows of another view would contradict the header.
      this.rows.set([]);
      this.answered.set(null);
    }
  }
}

/** Whether the app's `load` answered as its type says. */
function isRowsPage(page: unknown): boolean {
  return isPlainObject(page) && Array.isArray(page['rows']);
}

function withRowsAdded(count: RemoteCount | null, added: number): RemoteCount | null {
  return count?.total === undefined ? count : { ...count, total: count.total + added };
}

/** Whether a page starts after the last row, while there are rows. */
function isPastTheEnd({ page, size }: RemoteView, total = 0): boolean {
  return total > 0 && page * size >= total;
}

/** Whether two values of plain data hold the same. */
function isSameData(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
