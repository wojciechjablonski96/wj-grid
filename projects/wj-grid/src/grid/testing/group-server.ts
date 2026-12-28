import { Component, ErrorHandler, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridApi,
  WjGridCellRange,
  WjGridCellsChange,
  WjGridColumn,
  WjGridFilters,
  WjGridGroupsPage,
  WjGridGroupsRequest,
  WjGridPaginator,
  WjGridPaginatorMode,
  WjGridRowSelection,
  WjGridRowsMove,
  WjGridRowsPage,
  WjGridRowsRequest,
  WjGridSortKey,
  WjGridStatusBar,
  wjGridMoveRows,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { gridElement, settle, useGrid } from './grid-dom';

/*
 * A grid whose rows a server groups (#785), for the specs, and that server. It answers when the
 * spec says so: one call at a time, or all of them with `serve()`.
 */

export interface Order {
  readonly id: number;
  readonly country: string | null;
  readonly status: string;
  readonly amount: number;
}

/** `count` orders of one country, open and paid in turn; the ids start at `from`. */
export function orders(country: string | null, count: number, from: number): readonly Order[] {
  return Array.from({ length: count }, (_, index) => ({
    id: from + index,
    country,
    status: index % 2 === 0 ? 'open' : 'paid',
    amount: 1,
  }));
}

/** 45 rows of France, 25 of Italy, 3 of Spain. */
export const ORDERS: readonly Order[] = [
  ...orders('France', 45, 1000),
  ...orders('Italy', 25, 2000),
  ...orders('Spain', 3, 3000),
];

export const BLOCK = 10;

/** One call that the server got. */
export interface GroupCall {
  readonly kind: 'groups' | 'rows';
  /** The keys of the group whose content is wanted, the outermost first. */
  readonly of: readonly (string | null)[];
  readonly request: WjGridRowsRequest | WjGridGroupsRequest;
  readonly abortSignal: AbortSignal;
  /** Answers with what the orders give, or with this. */
  answer(page?: Partial<WjGridGroupsPage & WjGridRowsPage<Order>>): Promise<void>;
  fail(reason?: unknown): Promise<void>;
}

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridStatusBar],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Orders"
      [cellSelection]="hasCellSelection()"
      [columns]="columns()"
      [growWithRows]="growWithRows()"
      [cardBelow]="cardBelow()"
      [moveRows]="movesRows()"
      [pinnedTopRows]="pinnedRows()"
      [undo]="hasUndo()"
      [remote]="remote"
      [rowGroupFooters]="hasFooters()"
      [rowGroupsOpenByDefault]="areOpen()"
      [rowId]="rowId"
      [rowSelection]="rowSelection()"
      [selectOnClick]="selectsOnClick()"
      [rows]="remote.rows"
      [style.height]="height()"
      [(filters)]="filters"
      [(groupBy)]="groupBy"
      [(openRowGroups)]="openRowGroups"
      [(selectedKeys)]="selectedKeys"
      [(sort)]="sort"
      (apiReady)="api = $event"
      (cellRangeChange)="range = $event"
      (cellsChange)="onChange($event)"
      (rowsMove)="onMove($event)"
    />
    @if (paginator(); as mode) {
      <wj-grid-paginator
        [for]="grid"
        [mode]="mode"
        [pageSizeOptions]="[2, 10]"
        [(pageIndex)]="pageIndex"
        [(pageSize)]="pageSize"
      />
    }
    <wj-grid-status-bar [for]="grid" />
  `,
})
export class GroupServerHost {
  readonly server = signal(ORDERS);
  readonly calls: GroupCall[] = [];
  private readonly unanswered = new Set<GroupCall>();
  /** Whether the answers say how many there are. */
  readonly hasTotals = signal(true);
  /** Whether it says how many rows all the groups have. */
  readonly hasRowCount = signal(true);

  readonly columns = signal<readonly WjGridColumn<Order>[]>([
    { id: 'id', header: 'Order', field: 'id', sortable: true },
    {
      id: 'country',
      header: 'Country',
      field: 'country',
      groupable: true,
      sortable: true,
      filterable: true,
    },
    { id: 'status', header: 'Status', field: 'status', groupable: true },
    { id: 'amount', header: 'Amount', field: 'amount', type: 'number', aggregate: 'sum' },
  ]);
  readonly height = signal<string | null>('20rem');
  readonly growWithRows = signal(false);
  readonly hasCellSelection = signal(false);
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selectsOnClick = signal(false);
  readonly selectedKeys = signal<readonly unknown[]>([]);
  readonly cardBelow = signal(0);
  readonly hasFooters = signal(false);
  readonly movesRows = signal(false);
  readonly hasUndo = signal(false);
  readonly pinnedRows = signal<readonly Order[]>([]);
  readonly paginator = signal<WjGridPaginatorMode | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(2);
  readonly areOpen = signal(false);
  readonly groupBy = signal<readonly string[]>(['country']);
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  api!: WjGridApi<Order>;
  range: WjGridCellRange<Order> | null = null;
  readonly rowId = (row: Order): number => row.id;

  readonly remote = wjGridRemoteRows<Order>({
    pageSize: BLOCK,
    load: (request, abortSignal) =>
      this.called('rows', request, abortSignal, () => this.rowsFor(request)),
    loadGroups: (request, abortSignal) =>
      this.called('groups', request, abortSignal, () => this.groupsFor(request)),
  });

  /** Where the user moved rows, whose new values the grid writes in the rows that are here. */
  readonly moves: string[] = [];

  onMove(move: WjGridRowsMove<Order>): void {
    this.moves.push([...move.rows.map(({ id }) => id), move.side, move.anchor?.id].join(' '));
    this.remote.update((rows) => withChanges(wjGridMoveRows(rows, move), move.changes));
  }

  onChange({ changes }: WjGridCellsChange<Order>): void {
    this.remote.update((rows) => withChanges(rows, changes));
  }

  /** The calls that wait for their answer and were not given up. */
  waiting(): readonly GroupCall[] {
    return [...this.unanswered].filter(({ abortSignal }) => !abortSignal.aborted);
  }

  private called<P>(
    kind: GroupCall['kind'],
    request: WjGridRowsRequest | WjGridGroupsRequest,
    abortSignal: AbortSignal,
    answerOf: () => P,
  ): Promise<P> {
    return new Promise<P>((resolve, reject) => {
      const end = (): Promise<void> => {
        this.unanswered.delete(call);
        return settle();
      };
      const call: GroupCall = {
        kind,
        of: request.group.map(({ key }) => key),
        request,
        abortSignal,
        answer: (page) => {
          resolve({ ...answerOf(), ...page });
          return end();
        },
        fail: (reason = new Error('offline')) => {
          reject(reason);
          return end();
        },
      };
      this.calls.push(call);
      this.unanswered.add(call);
    });
  }

  private rowsFor(request: WjGridRowsRequest): WjGridRowsPage<Order> {
    const rows = this.ordersIn(request);
    return { rows: pageOf(rows, request), total: this.hasTotals() ? rows.length : undefined };
  }

  private groupsFor(request: WjGridGroupsRequest): WjGridGroupsPage {
    const rows = this.ordersIn(request);
    const keyOf = (row: Order) => row[request.columnId as 'country' | 'status'];
    const groups = [...new Set(rows.map(keyOf))].map((key) => {
      const count = rows.filter((row) => keyOf(row) === key).length;
      return { key, count, totals: { amount: count } };
    });
    const rowCount = this.hasRowCount() ? rows.length : undefined;
    const totals = { total: groups.length, rowCount };
    return { groups: pageOf(groups, request), ...(this.hasTotals() ? totals : {}) };
  }

  private ordersIn({ group }: WjGridRowsRequest | WjGridGroupsRequest): readonly Order[] {
    return this.server().filter((row) =>
      group.every(({ columnId, key }) => row[columnId as 'country' | 'status'] === key),
    );
  }
}

/** The rows with the values that the user gave them. */
function withChanges(
  rows: readonly Order[],
  changes: WjGridCellsChange<Order>['changes'],
): readonly Order[] {
  return rows.map((row) =>
    changes
      .filter((change) => change.row === row)
      .reduce((next, { columnId, value }) => ({ ...next, [columnId]: value }), row),
  );
}

function pageOf<E>(
  entries: readonly E[],
  { pageIndex, pageSize }: { readonly pageIndex: number; readonly pageSize: number },
): readonly E[] {
  return entries.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
}

export interface GroupServer {
  readonly fixture: ComponentFixture<GroupServerHost>;
  readonly host: GroupServerHost;
  /** What the `ErrorHandler` of the app got. */
  readonly errors: unknown[];
}

/** The grid before the server answers. */
export async function askGroups(
  configure: (host: GroupServerHost) => void = () => undefined,
): Promise<GroupServer> {
  const errors: unknown[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
    ],
  });
  const fixture = TestBed.createComponent(GroupServerHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host, errors };
}

/** The grid with its outermost groups. */
export async function showGroups(
  configure?: (host: GroupServerHost) => void,
): Promise<GroupServer> {
  const server = await askGroups(configure);
  await server.host.waiting()[0].answer();
  return server;
}

/** Answers every call, those that come meanwhile too. */
export async function serve(host: GroupServerHost): Promise<void> {
  for (let next = host.waiting()[0]; next; next = host.waiting()[0]) {
    await next.answer();
  }
}

/** What each data row shown says, in its first cell with text. */
export function shownRows(): readonly string[] {
  return dataRows().map((row) => {
    const texts = Array.from(
      row.querySelectorAll<HTMLElement>('[role=gridcell], [role=rowheader]'),
    );
    return texts.map((one) => one.textContent!.trim().replace(/\s+/g, ' ')).find(Boolean) ?? '';
  });
}

/** The data row that says this first, from its start. */
export function rowSaying(text: string): HTMLElement {
  const index = shownRows().findIndex((one) => one.startsWith(text));
  if (index < 0) {
    throw new Error(`No row says "${text}": ${shownRows().join(' | ')}`);
  }
  return dataRows()[index];
}

export const cellSaying = (text: string): HTMLElement =>
  rowSaying(text).querySelector<HTMLElement>('[data-wj-grid-cell]')!;

function dataRows(): readonly HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > [role=row]'));
}

/** The parts of the status bar. */
export function statusParts(): readonly string[] {
  const group = document.querySelector('wj-grid-status-bar [role=group]')!;
  return Array.from(group.children, (part) => part.textContent!.trim());
}
