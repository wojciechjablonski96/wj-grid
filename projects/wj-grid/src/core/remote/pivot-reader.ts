import { untracked } from '@angular/core';
import type { PivotQuestion } from '../contracts/remote-port';
import { SentGroup } from '../logic/place-in-groups';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import type {
  WjGridPivotGroup,
  WjGridPivotPage,
  WjGridPivotRequest,
  WjGridRemotePivotOptions,
} from '../model/wj-grid-remote-pivot';
import { type Loading, loadBoth } from './load-both';
import { loadOnce } from './load-once';
import type { PivotAnswers } from './pivot-answers';
import { cellsByPath, hasCells, keysOf, totalsById } from './pivot-cells';
import { type PivotColumns, readPivotColumns } from './pivot-columns';
import { hasList, keyOf, knownCount } from './remote-answer';
import {
  type BlockHandler,
  type BlockReader,
  type BlockRequest,
  type RemoteBlock,
  RemoteReader,
  pageRequest,
  stepsOf,
} from './remote-reader';

/** The functions of the app that read. */
type PivotLoaders<T, P> = Pick<WjGridRemotePivotOptions<T, P>, 'load' | 'loadGroups' | 'loadPivot'>;

/** A block of a pivot, of the group whose steps are `group`. */
interface PivotBlockRequest extends BlockRequest<string> {
  readonly pivot: PivotQuestion;
  /** The group, after those around it; empty for the outermost groups. */
  readonly group: readonly WjGridGroupStep[];
}

/** What differs from one request for a pivot to another. */
type PivotPart = Pick<WjGridPivotRequest, 'columnId' | 'group' | 'pageIndex' | 'pageSize' | 'sort'>;

/** Reads a pivot with `loadPivot`; without one, rows and groups as {@link RemoteReader} does. */
export class PivotReader<T, P> implements BlockReader<T, string> {
  private readonly rows: RemoteReader<T, P>;

  constructor(
    private readonly options: PivotLoaders<T, P>,
    private readonly answers: PivotAnswers,
  ) {
    this.rows = new RemoteReader<T, P>(options);
  }

  read(request: BlockRequest<string>, handler: BlockHandler<T>): () => void {
    const { view, content } = request;
    const { pivot } = view;
    if (pivot === null) {
      return this.rows.read(request, handler);
    }
    const group = content === null ? [] : stepsOf(content);
    return untracked(() => this.readPivot({ ...request, pivot, group }, handler));
  }

  private readPivot(wanted: PivotBlockRequest, handler: BlockHandler<T>): () => void {
    const columns = wanted.columns ?? this.answers.held ?? 'ask';
    const error = (reason: unknown): void => handler.error(reason);
    if (wanted.view.groupBy.length === 0) {
      return this.readColumnsOnly(wanted, columns, handler);
    }
    if (columns === 'ask') {
      return loadBoth(this.columnsOf(wanted), this.groupsOf(wanted), {
        next: (read, page) => handler.next(this.blockOf(wanted, page, read)),
        error,
      });
    }
    return this.groupsOf(wanted)({
      next: (page) => handler.next(this.blockOf(wanted, page, columns)),
      error,
    });
  }

  /** Without row fields there are no groups: only the row of all the rows. */
  private readColumnsOnly(
    wanted: PivotBlockRequest,
    columns: PivotColumns | 'ask',
    handler: BlockHandler<T>,
  ): () => void {
    const next = (read: PivotColumns): void =>
      handler.next({ entries: [], total: 0, rowCount: read.total.count, columns: read });
    if (columns === 'ask') {
      return this.columnsOf(wanted)({ next, error: (reason) => handler.error(reason) });
    }
    next(columns);
    return () => undefined;
  }

  /** Asks for all the rows, whose cells are the columns. */
  private columnsOf(wanted: PivotBlockRequest): Loading<PivotColumns> {
    const part = { columnId: null, group: [], pageIndex: 0, pageSize: 1, sort: null };
    const { warnings } = this.answers;
    return this.load(wanted, part, (page) => readPivotColumns(page, wanted.pivot, warnings));
  }

  /** Asks for a page of groups. */
  private groupsOf(wanted: PivotBlockRequest): Loading<WjGridPivotPage> {
    const { view, group, page, size, pivot } = wanted;
    const columnId = view.groupBy[group.length];
    const part = { columnId, group, pageIndex: page, pageSize: size, sort: pivot.sort };
    return this.load(wanted, part, (answer) => {
      if (!hasList(answer, 'groups')) {
        throw new TypeError('`loadPivot` did not answer with `groups`');
      }
      return answer;
    });
  }

  private load<V>(
    wanted: PivotBlockRequest,
    part: PivotPart,
    read: (page: WjGridPivotPage) => V,
  ): Loading<V> {
    const { columns, values, maxPaths } = wanted.pivot;
    const request: WjGridPivotRequest<P> = {
      ...pageRequest<P>(wanted),
      ...part,
      pivotColumns: columns,
      values: values.map(({ columnId, aggregate }) => ({ columnId, aggregate })),
      maxPaths,
    };
    return ({ next, error }) =>
      loadOnce((abortSignal) => this.options.loadPivot(request, abortSignal), {
        next: (page) => next(read(page)),
        error,
      });
  }

  private blockOf(
    wanted: PivotBlockRequest,
    { groups, total }: WjGridPivotPage,
    columns: PivotColumns,
  ): RemoteBlock<T> {
    const isCellless = groups.length > 0 && !groups.some(hasCells);
    if (isCellless && columns.roots.length > 0) {
      this.answers.warnings.warn('noCells');
    }
    return {
      entries: groups.map((sent) => this.groupOf(wanted, sent, columns)),
      total: knownCount(total, 'loadPivot', 'total'),
      rowCount: columns.total.count,
      columns,
    };
  }

  private groupOf(
    { view, group, pivot }: PivotBlockRequest,
    sent: WjGridPivotGroup,
    { idsByPath, pathCount }: PivotColumns,
  ): SentGroup {
    // With too many paths no column shows a cell (#889, D6).
    const hasColumns = pathCount <= pivot.maxPaths;
    const cells = hasColumns ? cellsByPath(sent, pivot.columns) : new Map<string, never>();
    const other = [...cells].find(([path]) => !idsByPath.has(path));
    if (other) {
      this.answers.warnings.warn('otherPath', keysOf(other[1]));
    }
    const steps = [...group, { columnId: view.groupBy[group.length], key: keyOf(sent.key) }];
    const count = knownCount(sent.count, 'loadPivot', 'count') ?? 0;
    return new SentGroup(
      steps,
      count,
      sent.label ?? null,
      totalsById(sent.totals, cells, idsByPath),
    );
  }
}
