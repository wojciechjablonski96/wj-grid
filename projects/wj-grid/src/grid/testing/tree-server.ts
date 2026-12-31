import { Component, ErrorHandler, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridFilters,
  type WjGridLazyChildren,
  WjGridPaginator,
  type WjGridPaginatorMode,
  type WjGridRowSelection,
  type WjGridRowsMove,
  type WjGridSortKey,
  type WjGridTreeSelection,
  WjGridStatusBar,
  type WjGridTreePage,
  type WjGridTreeRequest,
  wjGridMoveRows,
  wjGridRemoteTree,
} from '@wojciechjablonski/grid-angular';
import { gridElement, settle, useGrid } from './grid-dom';

/*
 * A grid whose rows are a tree that a server gives (#885), for the specs, and that server. It
 * answers when the spec says so: one call at a time, or all of them with `serve()`.
 */

export interface Entry {
  readonly id: number;
  readonly folder: number | null;
  readonly name: string;
  /** Whether there is something in it, as far as the server says. */
  readonly isFolder: boolean;
  /** With a filter: `false` when only something below it passes. */
  readonly isMatch?: boolean;
}

/** `count` files of a folder; their ids start at `from`. */
export function files(folder: number | null, count: number, from: number): readonly Entry[] {
  return Array.from({ length: count }, (_, index) => ({
    id: from + index,
    folder,
    name: `file ${from + index}`,
    isFolder: false,
  }));
}

export function folder(id: number, name: string, parent: number | null = null): Entry {
  return { id, folder: parent, name, isFolder: true };
}

/** Docs has 25 files; Media has a folder, Photos, with 3, and 2 files; Nothing has none. */
export const ENTRIES: readonly Entry[] = [
  folder(1, 'Docs'),
  folder(2, 'Media'),
  folder(3, 'Nothing'),
  { id: 4, folder: null, name: 'readme', isFolder: false },
  ...files(1, 25, 100),
  folder(20, 'Photos', 2),
  ...files(2, 2, 200),
  ...files(20, 3, 300),
];

export const BLOCK = 10;

/** One call that the server got. */
export interface TreeCall {
  /** The row whose rows are wanted; `null` for those at the top. */
  readonly of: unknown;
  readonly request: WjGridTreeRequest;
  readonly abortSignal: AbortSignal;
  /** Answers with what the entries give, or with this. */
  answer(page?: Partial<WjGridTreePage<Entry>>): Promise<void>;
  fail(reason?: unknown): Promise<void>;
}

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridStatusBar],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Files"
      [cardBelow]="cardBelow()"
      [cellSelection]="hasCellSelection()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [growWithRows]="growWithRows()"
      [moveRows]="movesRows()"
      [lazyChildren]="lazyChildren()"
      [parentId]="folderOf()"
      [remote]="remote"
      [rowId]="rowId"
      [rowSelection]="rowSelection()"
      [rowsOpenByDefault]="areOpen()"
      [rows]="remote.rows"
      [treeSelection]="treeSelection()"
      [style.height]="height()"
      [(filters)]="filters"
      [(openRows)]="openRows"
      [(selectedKeys)]="selectedKeys"
      [(sort)]="sort"
      (apiReady)="api = $event"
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
export class TreeServerHost {
  readonly grid = viewChild.required<WjGrid<Entry>>('grid');
  readonly server = signal(ENTRIES);
  readonly calls: TreeCall[] = [];
  private readonly unanswered = new Set<TreeCall>();
  /** Whether the answers say how many there are. */
  readonly hasTotals = signal(true);
  /** Whether a folder says how many entries it has, or only that it has some. */
  readonly hasCounts = signal(true);

  readonly columns = signal<readonly WjGridColumn<Entry>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, filterable: true },
    { id: 'id', header: 'Number', field: 'id', type: 'number' },
  ]);
  readonly height = signal<string | null>('20rem');
  readonly groupBy = signal<readonly string[]>([]);
  readonly growWithRows = signal(false);
  readonly hasCellSelection = signal(false);
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly treeSelection = signal<WjGridTreeSelection>('descendants');
  readonly selectedKeys = signal<readonly unknown[]>([]);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly movesRows = signal(false);
  readonly paginator = signal<WjGridPaginatorMode | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(2);
  readonly areOpen = signal(false);
  readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  api!: WjGridApi<Entry>;
  readonly rowId = (row: Entry): number => row.id;
  readonly folderOf = signal<((row: Entry) => number | null) | undefined>((row) => row.folder);
  readonly lazyChildren = signal<WjGridLazyChildren<Entry> | undefined>(undefined);

  readonly remote = wjGridRemoteTree<Entry>({
    pageSize: BLOCK,
    load: (request, abortSignal) => this.called(request, abortSignal),
    childCount: (row) => (this.hasCounts() ? this.entriesIn(row.id).length : row.isFolder),
    matches: (row) => row.isMatch !== false,
  });

  /** Where the user moved rows. */
  readonly moves: WjGridRowsMove<Entry>[] = [];

  onMove(move: WjGridRowsMove<Entry>): void {
    this.moves.push(move);
    this.remote.update((rows) => wjGridMoveRows(rows, move));
  }

  /** The calls that wait for their answer and were not given up. */
  waiting(): readonly TreeCall[] {
    return [...this.unanswered].filter(({ abortSignal }) => !abortSignal.aborted);
  }

  /** The rows that the server was asked for the content of, in order; `null` is the top. */
  asked(): readonly unknown[] {
    return this.calls.map(({ of }) => of);
  }

  private called(
    request: WjGridTreeRequest,
    abortSignal: AbortSignal,
  ): Promise<WjGridTreePage<Entry>> {
    return new Promise((resolve, reject) => {
      const end = (): Promise<void> => {
        this.unanswered.delete(call);
        return settle();
      };
      const call: TreeCall = {
        of: request.parentId,
        request,
        abortSignal,
        answer: (page) => {
          resolve({ ...this.pageFor(request), ...page });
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

  private pageFor(request: WjGridTreeRequest): WjGridTreePage<Entry> {
    const { filters, pageIndex, pageSize, parentId } = request;
    const text = JSON.stringify(filters) === '{}' ? '' : filterText(filters);
    const rows = this.entriesIn(parentId)
      .map((entry) => ({ ...entry, isMatch: entry.name.includes(text) }))
      .filter((entry) => entry.isMatch || this.hasMatchBelow(entry.id, text));
    return {
      rows: rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
      total: this.hasTotals() ? rows.length : undefined,
    };
  }

  private hasMatchBelow(id: number, text: string): boolean {
    return this.entriesIn(id).some(
      (entry) => entry.name.includes(text) || this.hasMatchBelow(entry.id, text),
    );
  }

  private entriesIn(parentId: unknown): readonly Entry[] {
    return this.server().filter((entry) => entry.folder === parentId);
  }
}

/** The text that the names have to contain. */
function filterText({ name }: WjGridFilters): string {
  const [condition] = name?.conditions ?? [];
  return condition && 'value' in condition ? String(condition.value) : '';
}

export interface TreeServer {
  readonly fixture: ComponentFixture<TreeServerHost>;
  readonly host: TreeServerHost;
  /** What the `ErrorHandler` of the app got. */
  readonly errors: unknown[];
}

/** The grid before the server answers. */
export async function askTree(
  configure: (host: TreeServerHost) => void = () => undefined,
): Promise<TreeServer> {
  const errors: unknown[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
    ],
  });
  const fixture = TestBed.createComponent(TreeServerHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host, errors };
}

/** The grid with the rows at the top. */
export async function showTree(configure?: (host: TreeServerHost) => void): Promise<TreeServer> {
  const server = await askTree(configure);
  await server.host.waiting()[0].answer();
  return server;
}

/** Answers every call, those that come meanwhile too. */
export async function serve(host: TreeServerHost): Promise<void> {
  for (let next = host.waiting()[0]; next; next = host.waiting()[0]) {
    await next.answer();
  }
}

/** As tall as its rows, so that a gap row stays until the user presses it. */
export function growing(host: TreeServerHost): void {
  host.growWithRows.set(true);
  host.height.set(null);
}

/** What each data row shown says in its first cell. */
export function shownRows(): readonly string[] {
  return dataRows().map((row) => textOf(row.querySelector('[data-wj-grid-cell]')));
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

/** The button that opens and closes a row; `null` without one. */
export const toggleOf = (text: string): HTMLElement | null =>
  rowSaying(text).querySelector<HTMLElement>('[data-wj-grid-tree-toggle]');

/** Opens or closes a row as the user does. */
export async function toggle(text: string): Promise<void> {
  toggleOf(text)!.click();
  await settle();
}

function dataRows(): readonly HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > [role=row]'));
}

function textOf(element: Element | null): string {
  return element?.textContent!.trim().replace(/\s+/g, ' ') ?? '';
}

export function treegrid(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('[role=treegrid]')!;
}
