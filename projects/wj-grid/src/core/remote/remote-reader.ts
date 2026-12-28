import { isDevMode, untracked } from '@angular/core';
import type { RemoteView } from '../contracts/remote-port';
import { SentGroup } from '../logic/place-in-groups';
import { isPlainObject } from '../logic/plain-object';
import type {
  WjGridGroupStep,
  WjGridRemoteOptions,
  WjGridServerGroup,
} from '../model/wj-grid-remote';
import { loadOnce } from './load-once';
import type { SentBlock } from './loaded-list';

/** What a list of a server has: rows, or groups. */
export type RemoteEntry<T> = T | SentGroup;

/** Which block is wanted, of which group. */
export interface BlockRequest {
  readonly view: RemoteView;
  /** The group, after those around it; empty for the whole grid. */
  readonly group: readonly WjGridGroupStep[];
  readonly page: number;
  readonly size: number;
}

export interface RemoteBlock<T> extends SentBlock<RemoteEntry<T>> {
  /** The rows of all the blocks, those in the groups too, when the server says so. */
  readonly rowCount: number | undefined;
}

export interface BlockHandler<T> {
  next(block: RemoteBlock<T>): void;
  error(reason: unknown): void;
}

/** Asks the app's `load` and `loadGroups`, and checks what they answer. */
export class RemoteReader<T, P> {
  constructor(private readonly options: WjGridRemoteOptions<T, P>) {}

  /** Reads one block: groups, or rows where nothing groups them further. Returns the call that gives it up. */
  read(request: BlockRequest, handler: BlockHandler<T>): () => void {
    const hasGroups = request.group.length < request.view.groupBy.length;
    return untracked(() =>
      hasGroups ? this.readGroups(request, handler) : this.readRows(request, handler),
    );
  }

  private readRows({ view, group, page, size }: BlockRequest, handler: BlockHandler<T>) {
    const { sort, filters, combinedFilter, quickFilter } = view;
    const params = view.params as P;
    const question = { sort, filters, combinedFilter, quickFilter, params };
    const request = { pageIndex: page, pageSize: size, ...question, group };
    return loadOnce((abortSignal) => this.options.load(request, abortSignal), {
      next: (answer) => {
        if (!hasList(answer, 'rows')) {
          throw new TypeError('`load` did not answer with `rows`');
        }
        const total = knownCount(answer.total, 'load', 'total');
        handler.next({ entries: answer.rows, total, rowCount: total });
      },
      error: (reason) => handler.error(reason),
    });
  }

  private readGroups({ view, group, page, size }: BlockRequest, handler: BlockHandler<T>) {
    const { filters, combinedFilter, quickFilter, aggregates } = view;
    const params = view.params as P;
    const columnId = view.groupBy[group.length];
    const sort = view.sort.filter(
      (key) => key.columnId === columnId || Object.hasOwn(aggregates, key.columnId),
    );
    const question = { sort, filters, combinedFilter, quickFilter, params };
    const request = { pageIndex: page, pageSize: size, ...question, group, columnId, aggregates };
    return loadOnce((abortSignal) => this.options.loadGroups!(request, abortSignal), {
      next: (answer) => {
        if (!hasList(answer, 'groups')) {
          throw new TypeError('`loadGroups` did not answer with `groups`');
        }
        handler.next({
          entries: answer.groups.map((sent) => sentGroup(sent, group, columnId)),
          total: knownCount(answer.total, 'loadGroups', 'total'),
          rowCount: knownCount(answer.rowCount, 'loadGroups', 'rowCount'),
        });
      },
      error: (reason) => handler.error(reason),
    });
  }
}

/** Whether the app's function answered as its type says. */
function hasList(answer: unknown, name: string): boolean {
  return isPlainObject(answer) && Array.isArray(answer[name]);
}

function sentGroup(
  { key, label, count, totals }: WjGridServerGroup,
  around: readonly WjGridGroupStep[],
  columnId: string,
): SentGroup {
  const steps = [...around, { columnId, key: key ?? null }];
  const known = knownCount(count, 'loadGroups', 'count') ?? 0;
  return new SentGroup(steps, known, label ?? null, totals ?? {});
}

/** A count of the server when it is one; many servers say `null` for "not known". */
function knownCount(count: unknown, load: string, name: string): number | undefined {
  if (typeof count === 'number' && Number.isInteger(count) && count >= 0) {
    return count;
  }
  if (isDevMode() && count !== undefined && count !== null) {
    console.warn(
      `wj-grid: \`${load}\` answered with the \`${name}\` "${count}", not a count; ignored.`,
    );
  }
  return undefined;
}
