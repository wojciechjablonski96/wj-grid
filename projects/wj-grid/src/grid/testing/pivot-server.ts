import { TestBed } from '@angular/core/testing';
import {
  type WjGridGroupStep,
  type WjGridGroupsRequest,
  type WjGridPivotCell,
  type WjGridPivotGroup,
  type WjGridPivotPage,
  type WjGridPivotRequest,
  type WjGridRemoteRows,
  type WjGridRowsRequest,
  wjGridRemotePivot,
} from '@wojciechjablonski/grid-angular';
import { settle } from './grid-dom';
import { type PivotHost, SHIFTS, type Shift, showPivot } from './pivot-host';

/*
 * A server that calculates the pivot of the shifts (#889), for the specs. It answers when the spec
 * says so: one call at a time, or all of them with `serve()`.
 */

/** One call that the server got. */
export interface PivotCall {
  /** All the rows as one group, the groups of a pivot, or what a grid without a pivot reads. */
  readonly kind: 'columns' | 'pivot' | 'groups' | 'rows';
  /** The keys of the group whose content is wanted, the outermost first. */
  readonly of: readonly (string | null)[];
  readonly request: WjGridPivotRequest | WjGridGroupsRequest | WjGridRowsRequest;
  readonly abortSignal: AbortSignal;
  answer(page?: Partial<WjGridPivotPage>): Promise<void>;
  fail(): Promise<void>;
}

type FieldId = 'ward' | 'role' | 'year' | 'quarter';
type Request = PivotCall['request'];

export class PivotServer {
  shifts: readonly Shift[] = SHIFTS;
  readonly calls: PivotCall[] = [];
  readonly remote: WjGridRemoteRows<Shift>;
  private readonly unanswered = new Set<PivotCall>();

  constructor(pageSize: number) {
    this.remote = wjGridRemotePivot<Shift>({
      pageSize,
      load: (request, abortSignal) =>
        this.called('rows', request, abortSignal, () => {
          const rows = this.shiftsOf(request);
          return { rows: pageOf(rows, request), total: rows.length };
        }),
      loadGroups: (request, abortSignal) =>
        this.called('groups', request, abortSignal, () => {
          const groups = groupsBy(this.shiftsOf(request), request.columnId as FieldId);
          return {
            groups: pageOf(groups, request).map(([key, rows]) => ({
              key,
              count: rows.length,
              totals: { hours: hoursOf(rows) },
            })),
            total: groups.length,
          };
        }),
      loadPivot: (request, abortSignal) =>
        this.called(request.columnId === null ? 'columns' : 'pivot', request, abortSignal, () =>
          this.pivotFor(request),
        ),
    });
  }

  /** The calls that wait for their answer and were not given up. */
  waiting(): readonly PivotCall[] {
    return [...this.unanswered].filter(({ abortSignal }) => !abortSignal.aborted);
  }

  /** The last request for a pivot. */
  lastPivot(): WjGridPivotRequest {
    const { request } = this.calls.filter(({ kind }) => kind === 'pivot').at(-1)!;
    return request as WjGridPivotRequest;
  }

  /** Answers every call, those that come meanwhile too. */
  async serve(): Promise<void> {
    for (let next = this.waiting()[0]; next; next = this.waiting()[0]) {
      await next.answer();
    }
  }

  private called<A>(
    kind: PivotCall['kind'],
    request: Request,
    abortSignal: AbortSignal,
    answerOf: () => A,
  ): Promise<A> {
    return new Promise<A>((resolve, reject) => {
      const end = (): Promise<void> => {
        this.unanswered.delete(call);
        return settle();
      };
      const call: PivotCall = {
        kind,
        of: request.group.map(({ key }) => key),
        request,
        abortSignal,
        answer: (page) => {
          resolve({ ...answerOf(), ...page });
          return end();
        },
        fail: () => {
          reject(new Error('offline'));
          return end();
        },
      };
      this.calls.push(call);
      this.unanswered.add(call);
    });
  }

  private pivotFor(request: WjGridPivotRequest): WjGridPivotPage {
    const rows = this.shiftsOf(request);
    if (request.columnId === null) {
      const all = pivotGroup(null, rows, request);
      return { groups: [all], pathCount: all.cells!.length };
    }
    const groups = groupsBy(rows, request.columnId as FieldId).map(([key, own]) =>
      pivotGroup(key, own, request),
    );
    return { groups: pageOf(sorted(groups, request), request), total: groups.length };
  }

  private shiftsOf({ group, filters }: Request): readonly Shift[] {
    const wards = (filters['ward'] as { readonly values?: readonly string[] } | undefined)?.values;
    return this.shifts.filter(
      (shift) => isIn(shift, group) && (wards === undefined || wards.includes(shift.ward)),
    );
  }
}

/** The host of the pivots over a server, before it answers. */
export async function askPivot(
  configure: (host: PivotHost, server: PivotServer) => void = () => undefined,
  { pageSize = 50 } = {},
): Promise<{ host: PivotHost; server: PivotServer }> {
  const server = TestBed.runInInjectionContext(() => new PivotServer(pageSize));
  const { host } = await showPivot((shown) => {
    shown.remote.set(server.remote);
    configure(shown, server);
  });
  return { host, server };
}

/** The same with every answer. */
export async function showServerPivot(
  ...args: Parameters<typeof askPivot>
): Promise<{ host: PivotHost; server: PivotServer }> {
  const shown = await askPivot(...args);
  await shown.server.serve();
  return shown;
}

function keyOf(shift: Shift, columnId: FieldId): string | null {
  const value = shift[columnId];
  return value === null ? null : String(value);
}

function isIn(shift: Shift, steps: readonly WjGridGroupStep[]): boolean {
  return steps.every(({ columnId, key }) => keyOf(shift, columnId as FieldId) === key);
}

/** The groups by a column, blanks last. */
function groupsBy(
  shifts: readonly Shift[],
  columnId: FieldId,
): readonly (readonly [string | null, readonly Shift[]])[] {
  const keys = [...new Set(shifts.map((shift) => keyOf(shift, columnId)))];
  return [...keys]
    .sort((a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map((key) => [key, shifts.filter((shift) => keyOf(shift, columnId) === key)] as const);
}

function hoursOf(shifts: readonly Shift[]): number | null {
  const hours = shifts.map((shift) => shift.hours).filter((one) => one !== null);
  return hours.length === 0 ? null : hours.reduce((sum, one) => sum + one, 0);
}

function pivotGroup(
  key: string | null,
  shifts: readonly Shift[],
  { pivotColumns, values }: WjGridPivotRequest,
): WjGridPivotGroup {
  const totalsOf = (rows: readonly Shift[]): readonly unknown[] =>
    values.map(({ columnId }) => (columnId === null ? rows.length : hoursOf(rows)));
  const cellsOf = (rows: readonly Shift[], path: readonly (string | null)[]): WjGridPivotCell[] =>
    path.length === pivotColumns.length
      ? []
      : groupsBy(rows, pivotColumns[path.length] as FieldId).flatMap(([step, own]) => {
          const here = [...path, step];
          return [{ path: here, totals: totalsOf(own) }, ...cellsOf(own, here)];
        });
  return { key, count: shifts.length, totals: totalsOf(shifts), cells: cellsOf(shifts, []) };
}

/** Blank cells last in both directions. */
function sorted(
  groups: readonly WjGridPivotGroup[],
  { sort }: WjGridPivotRequest,
): readonly WjGridPivotGroup[] {
  if (!sort) {
    return groups;
  }
  const turn = sort.direction === 'asc' ? 1 : -1;
  const { by } = sort;
  if (!by) {
    return [...groups].sort((a, b) => turn * String(a.key).localeCompare(String(b.key)));
  }
  const path = JSON.stringify(by.path);
  const valueOf = ({ cells, totals }: WjGridPivotGroup): number | null => {
    const cell = cells?.find((one) => JSON.stringify(one.path) === path);
    return ((by.path.length === 0 ? totals : cell?.totals)?.[by.value] ?? null) as number | null;
  };
  return [...groups].sort((a, b) => {
    const [x, y] = [valueOf(a), valueOf(b)];
    if (x === null || y === null) {
      return Number(x === null) - Number(y === null);
    }
    return turn * (x - y);
  });
}

function pageOf<E>(
  entries: readonly E[],
  { pageIndex, pageSize }: { readonly pageIndex: number; readonly pageSize: number },
): readonly E[] {
  return entries.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
}
