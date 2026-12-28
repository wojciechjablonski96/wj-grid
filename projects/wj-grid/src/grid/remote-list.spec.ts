import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridPaginator,
  WjGridPaginatorMode,
  WjGridQuickFilter,
  WjGridRemoteRows,
  WjGridRowsPage,
  WjGridRowsRequest,
  WjGridSortKey,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  cell,
  findCell,
  focusHeader,
  frames,
  gridElement,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * The rows of a server as one list that grows (#283, D6): as the user nears its end, or with a
 * paginator in `loadMore` mode. The test answers for the server, when it likes.
 */

const T = WJ_GRID_EN.texts;
const SIZE = 20;
const TOTAL = 50;

interface Call {
  readonly request: WjGridRowsRequest;
  readonly resolve: (page: WjGridRowsPage<Person>) => void;
  readonly reject: (failure: unknown) => void;
}

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridQuickFilter],
  template: `
    <wj-grid-quick-filter [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      style="height: 20rem"
      [columns]="columns"
      [growWithRows]="growWithRows()"
      [pinnedBottomRows]="bottom()"
      [remote]="remote()"
      [rowId]="rowId"
      [rows]="remote().rows"
      [(sort)]="sort"
    />
    @if (paged()) {
      <wj-grid-paginator [for]="grid" [mode]="mode()" [pageSize]="20" [(pageIndex)]="pageIndex" />
    }
  `,
})
class ListHost {
  static pageSize = SIZE;

  readonly calls: Call[] = [];
  readonly first = this.people();
  readonly second = this.people();
  readonly remote = signal(this.first);
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
  ];
  readonly rowId = (row: Person): number => row.id;
  readonly bottom = signal<readonly Person[]>([]);
  readonly growWithRows = signal(false);
  readonly paged = signal(false);
  readonly mode = signal<WjGridPaginatorMode>('loadMore');
  readonly pageIndex = signal(0);
  readonly sort = signal<readonly WjGridSortKey[]>([]);

  private people(): WjGridRemoteRows<Person> {
    return wjGridRemoteRows<Person>({
      pageSize: ListHost.pageSize,
      load: (request) =>
        new Promise((resolve, reject) => this.calls.push({ request, resolve, reject })),
    });
  }
}

let fixture: ComponentFixture<ListHost>;
let host: ListHost;

async function setUp(configure: (h: ListHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ListHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function answer(total: number | undefined = TOTAL): Promise<void> {
  const { request, resolve } = host.calls.at(-1)!;
  const start = request.pageIndex * request.pageSize;
  resolve({ rows: people(TOTAL).slice(start, start + request.pageSize), total });
  await settle();
}

async function fail(): Promise<void> {
  host.calls.at(-1)!.reject(new Error('offline'));
  await settle();
}

async function setUpAnswered(configure?: (h: ListHost) => void): Promise<void> {
  await setUp(configure);
  await answer();
}

async function scrollToEnd(): Promise<void> {
  gridElement().scrollTop = gridElement().scrollHeight;
  await frames(2);
  await settle();
}

const pages = (): number[] => host.calls.map(({ request }) => request.pageIndex);
const strip = (): HTMLElement | null => gridElement().querySelector('wj-grid-load-strip');
const rowCount = (): string | null =>
  gridElement().querySelector('[role=grid]')!.getAttribute('aria-rowcount');

const paginator = (): HTMLElement =>
  (fixture.nativeElement as HTMLElement).querySelector('wj-grid-paginator')!;

async function more(): Promise<void> {
  await userEvent.click(paginator().querySelector('button')!);
  await settle();
}

describe('a remote list, without a paginator', () => {
  it('asks for more only near the end, once, and shows it below', async () => {
    await setUpAnswered();
    expect(pages()).toEqual([0]);
    await scrollToEnd();
    expect(pages()).toEqual([0, 1]);
    expect(strip()!.textContent).toContain(T.moreRowsLoading);
    expect(gridElement().querySelector('.busy-line')).toBeNull();
    const top = gridElement().scrollTop;
    await answer();
    expect(host.remote().rows()).toHaveLength(40);
    expect(strip()).toBeNull();
    expect(Math.abs(gridElement().scrollTop - top)).toBeLessThan(40);
    expect(announcement()).toBe('');
  });

  it('stops at the end', async () => {
    await setUpAnswered();
    await scrollToEnd();
    await answer();
    await scrollToEnd();
    await answer();
    await scrollToEnd();
    expect(pages()).toEqual([0, 1, 2]);
    expect(findCell(TOTAL + 1, 0)?.textContent?.trim()).toBe('P49');
  });

  for (const isTotalKnown of [true, false]) {
    describe(`shows every row after an update, total ${isTotalKnown ? '' : 'not '}known (#739)`, () => {
      const all = people(TOTAL + SIZE);

      /** Changes the rows of the server and of the list alike, then scrolls to the last one. */
      async function readAllAfter(change: (rows: readonly Person[]) => readonly Person[]) {
        let server: readonly Person[] = all;
        const answerAll = async (): Promise<void> => {
          // Also those that come while it answers.
          for (const { request, resolve } of host.calls) {
            const start = request.pageIndex * request.pageSize;
            const rows = server.slice(start, start + request.pageSize);
            resolve({ rows, total: isTotalKnown ? server.length : undefined });
            await settle();
            await scrollToEnd();
          }
        };
        await setUp();
        host.calls[0].resolve({
          rows: all.slice(0, SIZE),
          total: isTotalKnown ? all.length : null,
        });
        await settle();
        server = change(server);
        host.remote().update(change);
        await settle();
        await scrollToEnd();
        host.calls.shift();
        await answerAll();
        const ids = (rows: readonly Person[]) => rows.map(({ id }) => id).sort((a, b) => a - b);
        expect(ids(host.remote().rows())).toEqual(ids(server));
      }

      it('that adds a page of rows at the start', async () => {
        const added = people(SIZE).map((row) => ({ ...row, id: row.id + 1000 }));
        await readAllAfter((rows) => [...added, ...rows]);
      });

      it('that removes one row', () => readAllAfter((rows) => rows.filter(({ id }) => id !== 3)));

      it('that removes the rows loaded', () =>
        readAllAfter((rows) => rows.filter(({ id }) => id >= SIZE)));
    });
  }

  it('asks on until a tall grid is full', async () => {
    await setUp();
    gridElement().style.height = '60rem';
    await settle();
    await answer();
    expect(pages()).toEqual([0, 1]);
  });

  it('counts the rows of the server, or says that it does not know', async () => {
    await setUpAnswered((h) => h.bottom.set([{ id: -1, name: 'Total', age: 0, city: '' }]));
    expect(rowCount()).toBe('52');
    const pinned = gridElement().querySelector('.pinned-rows.bottom [role=row]')!;
    expect(pinned.getAttribute('aria-rowindex')).toBe('52');
    host.remote().reload();
    await settle();
    host.calls.at(-1)!.resolve({ rows: people(SIZE) });
    await settle();
    expect(rowCount()).toBe('-1');
  });

  it('goes on under the keys, which say how many rows there are', async () => {
    await setUpAnswered();
    await userEvent.click(cell(2, 0));
    await press('{Control>}{End}{/Control}');
    expect(pages()).toEqual([0, 1]);
    await answer();
    expect(active()).toBe(cell(SIZE + 1, 1));
    expect(announcement()).toBe('40 of 50 rows loaded');
    await press('{ArrowDown}');
    expect(active()).toBe(cell(SIZE + 2, 1));
  });

  it('keeps the rows after a failure, and asks no more until "Try again"', async () => {
    await setUpAnswered();
    await userEvent.click(cell(2, 0));
    await press('{Control>}{End}{/Control}');
    await fail();
    expect(announcement()).toBe(T.moreRowsFailed);
    expect(strip()!.textContent).toContain(T.moreRowsFailed);
    gridElement().scrollTop = 0;
    await settle();
    await scrollToEnd();
    expect(pages()).toEqual([0, 1]);

    await userEvent.click(strip()!.querySelector('button')!);
    await settle();
    expect(pages()).toEqual([0, 1, 1]);
    expect(active()).toBe(cell(SIZE + 1, 1));
    await answer();
    expect(host.remote().rows()).toHaveLength(40);
  });

  it('starts again from the top when the user sorts', async () => {
    await setUpAnswered();
    await scrollToEnd();
    await answer();
    await focusHeader(1);
    await press('{Enter}');
    expect(pages()).toEqual([0, 1, 0]);
    expect(host.remote().rows()).toHaveLength(40);
    await answer();
    expect(host.remote().rows()).toHaveLength(SIZE);
    expect(gridElement().scrollTop).toBe(0);
    expect(pages()).toEqual([0, 1, 0]);
  });

  it('says nothing to who clicks a row and scrolls', async () => {
    await setUpAnswered();
    gridElement().scrollTop = 150;
    await settle();
    expect(pages()).toEqual([0]);
    await userEvent.click(cell(8, 0));
    await scrollToEnd();
    await answer();
    expect(pages()).toEqual([0, 1]);
    expect(announcement()).toBe('');
  });

  it('says a failure also after a scroll', async () => {
    await setUpAnswered();
    await scrollToEnd();
    await fail();
    expect(announcement()).toBe(T.moreRowsFailed);
  });

  it('stops, and warns, when the grid has no height', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    ListHost.pageSize = 200;
    await setUp();
    ListHost.pageSize = SIZE;
    gridElement().style.height = '';
    await settle();
    host.calls[0].resolve({ rows: people(200), total: 1000 });
    await settle();
    expect(pages()).toEqual([0]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('needs a height'));
    warn.mockRestore();
  });

  it('reloads what it shows, in place', async () => {
    await setUpAnswered();
    await scrollToEnd();
    await answer();
    gridElement().scrollTop = 600;
    await settle();
    host.remote().reload();
    await settle();
    await answer();
    await answer();
    expect(pages()).toEqual([0, 1, 0, 1]);
    expect(host.remote().rows()).toHaveLength(40);
    expect(gridElement().scrollTop).toBe(600);
  });

  it('adds nothing by itself when it grows with its rows, and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUpAnswered((h) => h.growWithRows.set(true));
    expect(pages()).toEqual([0]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('growWithRows'));
    warn.mockRestore();
  });
});

describe('a remote list, with a paginator in loadMore mode', () => {
  it('asks one page at each press, and says it when it is there', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    await scrollToEnd();
    expect(pages()).toEqual([0]);
    await more();
    expect(pages()).toEqual([0, 1]);
    expect(paginator().textContent).toContain('20 of 50 rows shown');
    expect(announcement()).toBe('');
    // Nothing more while it waits.
    await more();
    expect(pages()).toEqual([0, 1]);
    await answer();
    expect(paginator().textContent).toContain('40 of 50 rows shown');
    expect(announcement()).toBe('40 of 50 rows shown');
    await more();
    await answer();
    expect(paginator().querySelector('button')!.getAttribute('aria-disabled')).toBe('true');
  });

  it('asks the same page again after a failure', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    await more();
    await fail();
    expect(paginator().textContent).toContain('20 of 50 rows shown');
    await more();
    expect(pages()).toEqual([0, 1, 1]);
    expect(host.pageIndex()).toBe(1);
  });

  it('does nothing while the rows are read again', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    host.remote().reload();
    await settle();
    await more();
    expect(pages()).toEqual([0, 0]);
    expect(host.pageIndex()).toBe(0);
  });

  it('counts what is there when the server has less than it said', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    await more();
    host.calls[1].resolve({ rows: people(SIZE), total: TOTAL });
    await settle();
    expect(paginator().textContent).toContain('20 of 20 rows shown');
  });

  it('reaches the last row after an update removed one (#739)', async () => {
    const total = 2 * SIZE + 1;
    const all = people(total);
    await setUp((h) => h.paged.set(true));
    host.calls[0].resolve({ rows: all.slice(0, SIZE), total });
    await settle();
    await more();
    host.calls[1].resolve({ rows: all.slice(SIZE, 2 * SIZE), total });
    await settle();
    host.remote().update((rows) => rows.slice(1));
    await settle();
    expect(paginator().textContent).toContain('39 of 40 rows shown');
    await more();
    host.calls[2].resolve({ rows: all.slice(SIZE + 1), total: total - 1 });
    await settle();
    expect(pages()).toEqual([0, 1, 1]);
    expect(host.remote().rows()).toEqual(all.slice(1));
    expect(paginator().textContent).toContain('40 of 40 rows shown');
  });

  it('goes on after an update removed most rows (#739)', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    await more();
    await answer();
    host.remote().update((rows) => rows.slice(35));
    await settle();
    expect(paginator().textContent).toContain('5 of 15 rows shown');
    await more();
    host.calls[2].resolve({ rows: people(TOTAL).slice(35), total: 15 });
    await settle();
    expect(host.remote().rows()).toHaveLength(15);
  });

  it('goes on past the total when an update added rows that the server has not (#739)', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    host
      .remote()
      .update((rows) => [...people(25).map((row) => ({ ...row, id: row.id + 1000 })), ...rows]);
    await settle();
    await more();
    await answer();
    // 40 rows of the 50 on the server, and 25 more.
    await answer();
    expect(paginator().textContent).toContain('65 of 66 rows shown');
    await more();
    await answer();
    expect(host.remote().rows()).toHaveLength(75);
    expect(paginator().textContent).toContain('75 of 75 rows shown');
  });

  it('counts the rows an update added (#739)', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    host.remote().update((rows) => [{ ...rows[0], id: 1000 }, ...rows]);
    await settle();
    expect(paginator().textContent).toContain('21 of 51 rows shown');
  });

  it('shows the pages the app saved when it starts (#776)', async () => {
    await setUp((h) => {
      h.paged.set(true);
      h.pageIndex.set(1);
    });
    await answer();
    await answer();
    expect(pages()).toEqual([0, 1]);
    expect(host.pageIndex()).toBe(1);
  });

  it('goes back to the first page when the user sorts', async () => {
    await setUpAnswered((h) => h.paged.set(true));
    await more();
    await answer();
    await focusHeader(0);
    await press('{Enter}');
    expect(host.pageIndex()).toBe(0);
    expect(pages()).toEqual([0, 1, 0]);
  });
});

describe('a remote list with another source (#748, #776)', () => {
  describe('without a paginator', () => {
    it('starts again from the first page with another source (#748)', async () => {
      await setUpAnswered();
      await scrollToEnd();
      await answer();
      expect(pages()).toEqual([0, 1]);

      host.remote.set(host.second);
      await settle();
      await answer();
      expect(pages()).toEqual([0, 1, 0]);
      expect(host.second.rows()).toHaveLength(SIZE);
    });

    it('says nothing of the rows it waited for when another source comes (#776)', async () => {
      await setUpAnswered();
      await userEvent.click(cell(2, 0));
      await press('{Control>}{End}{/Control}');
      expect(pages()).toEqual([0, 1]);

      host.remote.set(host.second);
      await settle();
      await answer();

      expect(pages()).toEqual([0, 1, 0]);
      expect(announcement()).toBe('');
    });

    it('says what a filter leaves of another source that comes meanwhile (#776)', async () => {
      await setUpAnswered();
      const search = (fixture.nativeElement as HTMLElement).querySelector('input')!;
      await userEvent.type(search, 'P1');
      await expect.poll(() => host.calls.at(-1)!.request.quickFilter).toBe('P1');

      host.remote.set(host.second);
      await settle();
      host.calls.at(-1)!.resolve({ rows: people(11), total: 11 });
      await settle();

      await expect.poll(announcement).toBe(T.filteredRows(11, 11));
    });
  });

  describe('with a paginator', () => {
    it('starts again from the first page with another source (#776)', async () => {
      await setUpAnswered((h) => h.paged.set(true));
      await more();
      await answer();

      host.remote.set(host.second);
      await settle();
      await answer();

      expect(host.pageIndex()).toBe(0);
      expect(pages()).toEqual([0, 1, 0]);
      expect(host.second.rows()).toHaveLength(SIZE);
      expect(paginator().textContent).toContain('20 of 50 rows shown');
    });

    it('says nothing of the rows it waited for when another source comes (#776)', async () => {
      await setUpAnswered((h) => h.paged.set(true));
      await more();

      host.remote.set(host.second);
      await settle();
      await answer();

      expect(pages()).toEqual([0, 1, 0]);
      expect(announcement()).toBe('');
    });

    it('keeps the page of a paginator in pages mode with another source (#776)', async () => {
      await setUp((h) => {
        h.paged.set(true);
        h.mode.set('pages');
        h.pageIndex.set(1);
      });
      await answer();
      host.remote.set(host.second);
      await settle();
      expect(pages()).toEqual([1, 1]);
      expect(host.pageIndex()).toBe(1);
    });
  });
});
