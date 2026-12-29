import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellChange,
  type WjGridCellsChange,
  type WjGridColumn,
  WjGridPaginator,
  type WjGridRowEditEnd,
  WjGridRowDetail,
  type WjGridRowsPage,
  type WjGridRowsRequest,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import { active, frames, gridElement, press, settle, useGrid } from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';
import { type Person, people } from './testing/people';

/* The details of rows (#287) beside the other features of the grid. */

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridRowDetail],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      cellSelection
      [columns]="columns()"
      [pinnedBottomRows]="bottom()"
      [rowEditing]="true"
      [rowId]="rowId"
      [rows]="rows()"
      [style.height.rem]="30"
      [style.width.rem]="40"
      [(openRowDetails)]="open"
      (cellsChange)="write($event)"
      (rowEditEnd)="ends.push($event)"
    >
      <ng-template let-person [wjGridRowDetail]="rows()">
        <label>Note <input class="note" /></label> {{ person.name }}
      </ng-template>
    </wj-grid>
    @if (paged()) {
      <wj-grid-paginator [for]="grid" [pageSize]="5" [(pageIndex)]="pageIndex" />
    }
  `,
})
class PeopleHost {
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly wraps = signal(false);
  readonly paged = signal(false);
  readonly pageIndex = signal(0);
  readonly bottom = signal<readonly Person[]>([]);
  readonly open = signal<Readonly<Record<string, boolean>>>({ 1: true });
  readonly ends: WjGridRowEditEnd<Person>[] = [];
  readonly edits: WjGridCellChange<Person>[] = [];
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', width: 8, wrap: this.wraps() },
    { id: 'age', header: 'Age', field: 'age', type: 'number', width: 8, editable: true },
    { id: 'city', header: 'City', field: 'city', width: 8, editable: true },
  ]);

  write({ changes }: WjGridCellsChange<Person>): void {
    this.edits.push(...changes);
    const values = (row: Person): object =>
      Object.fromEntries(
        changes.filter((change) => change.row === row).map((c) => [c.columnId, c.value]),
      );
    this.rows.update((rows) => rows.map((row) => ({ ...row, ...values(row) })));
  }
}

let host: PeopleHost;
let fixture: ComponentFixture<PeopleHost>;

async function setUp(configure: (h: PeopleHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(PeopleHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await settle();
}

const cellAt = (row: number, column: number): HTMLElement =>
  gridElement().querySelector<HTMLElement>(
    `[data-wj-grid-cell][data-row="${row}"][data-col="${column}"]`,
  )!;
const detailCell = (row: number): HTMLElement =>
  gridElement().querySelector<HTMLElement>(`[data-wj-grid-detail][data-row="${row}"]`)!;
const marked = (): number => gridElement().querySelectorAll('[data-wj-grid-range]').length;

/** What the event of a copy or a paste holds after it. */
async function clipboard(type: 'copy' | 'paste', text = ''): Promise<string> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  active().dispatchEvent(clipboardEvent(type, clipboardData));
  await settle();
  return clipboardData.getData('text/plain');
}

// The row at logical row 2 has the id 1, and its detail open.
describe('cells across an open detail (#287)', () => {
  it('are marked by a drag, and copied without it', async () => {
    await setUp();
    mouseDown(cellAt(1, 1));
    await moveTo(middle(cellAt(3, 2)));
    await release();
    expect(marked()).toBe(6);
    expect((await clipboard('copy')).split('\n')).toHaveLength(3);
  });

  it('are pasted from row to row', async () => {
    await setUp();
    mouseDown(cellAt(2, 1));
    await release();
    await clipboard('paste', '71\n72');
    expect(host.edits.map(({ row, value }) => [row.id, value])).toEqual([
      [1, 71],
      [2, 72],
    ]);
  });
});

describe('a changed row and its detail (#287, D5)', () => {
  it('goes on while the user is in the detail, and ends when they leave both', async () => {
    await setUp();
    cellAt(2, 1).focus();
    await press('77{Enter}');
    cellAt(2, 1).focus();
    await press('{ArrowDown}');
    expect(active()).toBe(detailCell(2));
    await press('{Enter}ab');
    expect(active().className).toBe('note');
    // Escape leaves the control, then does nothing: the changes stay.
    await press('{Escape}{Escape}');
    expect(active()).toBe(detailCell(2));
    expect(host.ends).toEqual([]);
    await press('{ArrowDown}');
    expect(host.ends.map(({ row, isKept }) => [row.id, isKept])).toEqual([[1, true]]);
  });
});

describe('pages, pinned rows and heights with an open detail (#287)', () => {
  it('leaves the focus on a row when the page changes from a detail', async () => {
    await setUp((h) => h.paged.set(true));
    detailCell(2).focus();
    await settle();
    host.pageIndex.set(1);
    await settle();
    expect(gridElement().querySelector('.row-detail')).toBeNull();
    expect(gridElement().querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    host.pageIndex.set(0);
    await settle();
    expect(detailCell(2)).not.toBeNull();
  });

  it('counts the open details before the pinned rows at the end', async () => {
    await setUp((h) => h.bottom.set([{ id: -1, name: 'Total', age: 0, city: '' }]));
    const pinned = gridElement().querySelector('.pinned-rows.bottom [role=row]')!;
    // The header, twenty rows, one detail and the total.
    expect(pinned.getAttribute('aria-rowindex')).toBe('23');
    expect(gridElement().querySelector('.table')!.getAttribute('aria-rowcount')).toBe('23');
  });

  it('places the rows after it when the content sizes them', async () => {
    await setUp((h) => {
      h.wraps.set(true);
      h.rows.update((rows) =>
        rows.map((row) => (row.id === 1 ? { ...row, name: 'a long name '.repeat(8) } : row)),
      );
    });
    const box = (element: Element): DOMRect => element.getBoundingClientRect();
    const row = cellAt(2, 0).parentElement!;
    const detail = detailCell(2).parentElement!;
    expect(row.offsetHeight).toBeGreaterThan(cellAt(3, 0).parentElement!.offsetHeight);
    expect(box(detail).top).toBeCloseTo(box(row).bottom, 0);
    expect(box(cellAt(3, 0).parentElement!).top).toBeCloseTo(box(detail).bottom, 0);
  });
});

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="People"
      [columns]="columns"
      [remote]="remote"
      [rowId]="rowId"
      [rows]="remote.rows"
      [style.height.rem]="20"
      [(openRowDetails)]="open"
    >
      <ng-template let-person [wjGridRowDetail]="remote.rows">{{ person.name }}</ng-template>
    </wj-grid>
  `,
})
class RemoteHost {
  static readonly size = 20;

  readonly calls: {
    readonly request: WjGridRowsRequest;
    readonly resolve: (page: WjGridRowsPage<Person>) => void;
  }[] = [];
  readonly remote = wjGridRemoteRows<Person>({
    pageSize: RemoteHost.size,
    load: (request) => new Promise((resolve) => this.calls.push({ request, resolve })),
  });
  readonly rowId = (row: Person): number => row.id;
  readonly open = signal<Readonly<Record<string, boolean>>>({ 19: true });
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
  ];

  answer(): void {
    const { request, resolve } = this.calls.at(-1)!;
    const start = request.pageIndex * request.pageSize;
    resolve({ rows: people(50).slice(start, start + request.pageSize), total: 50 });
  }
}

describe('the rows of a server with details (#287)', () => {
  it('asks for more from the detail of the last row, and goes on to the rows that come', async () => {
    const remote = TestBed.createComponent(RemoteHost);
    useGrid(remote);
    await settle();
    remote.componentInstance.answer();
    await settle();
    cellAt(1, 0).focus();
    await press('{Control>}{End}{/Control}');
    await press('{ArrowDown}');
    await frames(2);
    expect(active()).toBe(detailCell(20));
    expect(remote.componentInstance.calls.map(({ request }) => request.pageIndex)).toEqual([0, 1]);
    remote.componentInstance.answer();
    await settle();
    expect(active()).toBe(detailCell(20));
    await press('{ArrowDown}');
    expect(active()).toBe(cellAt(21, 0));
  });
});
