import { untracked } from '@angular/core';
import type { RemoteView } from '../contracts/remote-port';
import { SentGroup } from '../logic/place-in-groups';
import type {
  WjGridGroupStep,
  WjGridRemoteOptions,
  WjGridRequestBase,
  WjGridServerGroup,
} from '../model/wj-grid-remote';
import { loadOnce } from './load-once';
import type { SentBlock } from './loaded-list';
import type { PivotColumns } from './pivot-columns';
import { hasList, keyOf, knownCount } from './remote-answer';
import type { ContentKey } from '../logic/content-key';

/** What a list of a server has: rows, or groups. */
export type RemoteEntry<T> = T | SentGroup;

/** Which block is wanted, and of what. */
export interface BlockRequest<K extends ContentKey = ContentKey> {
  readonly view: RemoteView;
  /** The group or the row whose content is wanted; `null` for the top entries. */
  readonly content: K | null;
  readonly page: number;
  readonly size: number;
  /**
   * The columns of a pivot: to be asked for too, or those that came with the block before. Without
   * them they are the ones held (#889, D10).
   */
  readonly columns?: PivotColumns | 'ask';
}

export interface RemoteBlock<T> extends SentBlock<RemoteEntry<T>> {
  /** The rows of all the blocks, those in the groups too, when the server says so. */
  readonly rowCount: number | undefined;
  /** The columns that a pivot has with it. */
  readonly columns?: PivotColumns;
}

export interface BlockHandler<T> {
  next(block: RemoteBlock<T>): void;
  error(reason: unknown): void;
}

/** Asks the app for blocks, and checks what it answers. */
export interface BlockReader<T, K extends ContentKey> {
  /** Reads one block. Returns the call that gives it up. */
  read(request: BlockRequest<K>, handler: BlockHandler<T>): () => void;
}

/** A block of rows or groups, of the group whose steps are `group`. */
interface GroupBlockRequest extends BlockRequest<string> {
  /** The group, after those around it; empty for the whole grid. */
  readonly group: readonly WjGridGroupStep[];
}

/** Reads rows with `load`, and with `loadGroups` the groups that they are in. */
export class RemoteReader<T, P> implements BlockReader<T, string> {
  constructor(private readonly options: WjGridRemoteOptions<T, P>) {}

  /** Reads groups, or rows where nothing groups them further. */
  read(request: BlockRequest<string>, handler: BlockHandler<T>): () => void {
    const group = request.content === null ? [] : stepsOf(request.content);
    const hasGroups = group.length < request.view.groupBy.length;
    const wanted = { ...request, group };
    return untracked(() =>
      hasGroups ? this.readGroups(wanted, handler) : this.readRows(wanted, handler),
    );
  }

  private readRows(wanted: GroupBlockRequest, handler: BlockHandler<T>) {
    const request = { ...pageRequest<P>(wanted), group: wanted.group };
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

  private readGroups(wanted: GroupBlockRequest, handler: BlockHandler<T>) {
    const { view, group } = wanted;
    const { aggregates } = view;
    const columnId = view.groupBy[group.length];
    const sort = view.sort.filter(
      (key) => key.columnId === columnId || Object.hasOwn(aggregates, key.columnId),
    );
    const request = { ...pageRequest<P>(wanted), sort, group, columnId, aggregates };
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

/** What every request of a page says, whatever the page is of. */
export function pageRequest<P>({ view, page, size }: BlockRequest): WjGridRequestBase<P> {
  const { sort, filters, combinedFilter, quickFilter } = view;
  const params = view.params as P;
  return { pageIndex: page, pageSize: size, sort, filters, combinedFilter, quickFilter, params };
}

/** The steps to a group, from its path. */
export function stepsOf(path: string): readonly WjGridGroupStep[] {
  const steps = JSON.parse(path) as readonly [string, string | null][];
  return steps.map(([columnId, key]) => ({ columnId, key }));
}

function sentGroup(
  { key, label, count, totals }: WjGridServerGroup,
  around: readonly WjGridGroupStep[],
  columnId: string,
): SentGroup {
  const steps = [...around, { columnId, key: keyOf(key) }];
  const known = knownCount(count, 'loadGroups', 'count') ?? 0;
  return new SentGroup(steps, known, label ?? null, totals ?? {});
}
