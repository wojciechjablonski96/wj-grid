import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridFilterValue,
  WjGridFilters,
  WjGridPaginator,
  WjGridQuickFilter,
  WjGridRowSelection,
  WjGridRowsPage,
  WjGridRowsRequest,
  WjGridSortKey,
  WjGridState,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  cell,
  focusHeader,
  gridElement,
  headerCell,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/* Rows of a server (#283) in a real browser; the test answers for the server, when it likes. */

const T = WJ_GRID_EN.texts;
const SIZE = 20;
const TOTAL = 100;
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);

interface Params {
  readonly unit: number;
}

/** One call of `load`. */
interface Call {
  readonly request: WjGridRowsRequest<Params>;
  readonly abortSignal: AbortSignal;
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
      [cardBelow]="cardBelow()"
      [columns]="columns()"
      [showFilterRow]="showFilterRow()"
      [initialState]="initialState"
      [remote]="remote"
      [groupBy]="groupBy()"
      [rowFilter]="rowFilter()"
      [rowId]="rowId"
      [rows]="remote.rows"
      [rowSelection]="rowSelection()"
      [(combinedFilter)]="combinedFilter"
      [(filters)]="filters"
      [(selectedKeys)]="selectedKeys"
      [(sort)]="sort"
    >
      <p wjGridEmpty>Nobody</p>
      <p wjGridError>Sorry</p>
    </wj-grid>
    @if (paged()) {
      <wj-grid-paginator [for]="grid" [(pageIndex)]="pageIndex" [(pageSize)]="pageSize" />
    }
    @if (hasSecond()) {
      <wj-grid ariaLabel="Second" [columns]="columns()" [remote]="remote" [rows]="remote.rows" />
    }
  `,
})
class RemoteHost {
  static maxSortKeys: number | undefined;
  static state: WjGridState | undefined;

  readonly calls: Call[] = [];
  readonly unit = signal(1);
  readonly remote = wjGridRemoteRows<Person, Params>({
    params: () => ({ unit: this.unit() }),
    maxSortKeys: RemoteHost.maxSortKeys,
    load: (request, abortSignal) =>
      new Promise((resolve, reject) => this.calls.push({ request, abortSignal, resolve, reject })),
  });
  readonly cities = signal<readonly WjGridFilterValue[]>([]);
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, filterable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      filterable: true,
      filterValues: this.cities,
    },
    {
      id: 'adult',
      header: 'Adult',
      value: ({ age }) => age > 17,
      type: 'boolean',
      filterable: true,
    },
  ]);
  readonly initialState = RemoteHost.state;
  readonly rowId = (row: Person): number => row.id;
  readonly groupBy = signal<readonly string[]>([]);
  readonly rowFilter = signal<((row: Person) => boolean) | undefined>(undefined);
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selectedKeys = signal<readonly unknown[]>([]);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly showFilterRow = signal(false);
  readonly paged = signal(true);
  readonly hasSecond = signal(false);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(SIZE);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly combinedFilter = signal<WjGridCombinedFilter | null>(null);
  readonly filters = signal<WjGridFilters>({});
}

let fixture: ComponentFixture<RemoteHost>;
let host: RemoteHost;

async function setUp(configure: (h: RemoteHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(RemoteHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function lastCall(): Call {
  return host.calls.at(-1)!;
}

/** Answers the last call with its page of people. */
async function answer(total = TOTAL): Promise<void> {
  const { request, resolve } = lastCall();
  const start = request.pageIndex * request.pageSize;
  resolve({ rows: people(total).slice(start, start + request.pageSize), total });
  await settle();
}

async function fail(): Promise<void> {
  lastCall().reject(new Error('offline'));
  await settle();
}

async function setUpAnswered(configure?: (h: RemoteHost) => void): Promise<void> {
  await setUp(configure);
  await answer();
}

function pageButton(name: string): HTMLButtonElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
    `button[aria-label="${name}"]`,
  )!;
}

async function clickNext(): Promise<void> {
  await userEvent.click(pageButton(T.nextPage));
  await settle();
}

function retryButton(): HTMLButtonElement | null {
  return gridElement().querySelector('wj-grid-load-strip button');
}

function strip(): string | undefined {
  return gridElement().querySelector('wj-grid-load-strip')?.textContent?.trim();
}

function isBusy(): boolean {
  const roleGrid = gridElement().querySelector('[role=grid]')!;
  const hasLine = gridElement().querySelector('.busy-line') !== null;
  expect(roleGrid.getAttribute('aria-busy') === 'true').toBe(hasLine);
  return hasLine;
}

function firstRow(): string {
  return cell(2, 0).textContent!.trim();
}

beforeEach(() => {
  RemoteHost.maxSortKeys = undefined;
  RemoteHost.state = undefined;
});

describe('remote rows: what is asked', () => {
  it('asks once for the first page, and shows it as it comes', async () => {
    await setUp();
    expect(host.calls).toHaveLength(1);
    expect(lastCall().request).toEqual({
      pageIndex: 0,
      pageSize: SIZE,
      sort: [],
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      params: { unit: 1 },
      group: [],
    });
    expect(isBusy()).toBe(true);
    lastCall().resolve({ rows: people(3).reverse(), total: 3 });
    await settle();
    expect(isBusy()).toBe(false);
    expect(firstRow()).toBe('P2');
  });

  it('asks once for a saved page, sort and filter', async () => {
    const sort: WjGridSortKey[] = [{ columnId: 'age', direction: 'desc' }];
    const filters: WjGridFilters = {
      name: { conditions: [{ operator: 'contains', value: 'Àb' }] },
    };
    RemoteHost.state = { version: 1, sort, filters } as WjGridState;
    await setUp((h) => h.pageIndex.set(3));
    expect(host.calls).toHaveLength(1);
    expect(lastCall().request).toMatchObject({ pageIndex: 3, sort, filters });
    await answer();
    expect(firstRow()).toBe('P60');
    expect(host.calls).toHaveLength(1);
  });

  it('asks for the page of the paginator, whose count is the total', async () => {
    await setUpAnswered();
    expect(fixture.nativeElement.textContent).toContain('1–20 of 100');
    await clickNext();
    expect(lastCall().request.pageIndex).toBe(1);
    await answer();
    expect(firstRow()).toBe('P20');
    host.pageSize.set(50);
    await settle();
    expect(lastCall().request).toMatchObject({ pageIndex: 1, pageSize: 50 });
  });

  it('asks once for the first page when the user sorts, and does not sort by itself', async () => {
    await setUpAnswered((h) => h.pageIndex.set(2));
    await focusHeader(1);
    await press('{Enter}{Enter}');
    const { sort, pageIndex } = lastCall().request;
    expect({ sort, pageIndex }).toEqual({
      sort: [{ columnId: 'age', direction: 'desc' }],
      pageIndex: 0,
    });
    await answer();
    expect(firstRow()).toBe('P0');
    expect(headerCell('Age').getAttribute('aria-sort')).toBe('descending');
  });

  it('asks for what takes effect of a filter across columns, and keeps the page', async () => {
    const named: WjGridCombinedCondition = { columnId: 'name', operator: 'contains', value: 'P' };
    const inCity: WjGridCombinedCondition = { columnId: 'city', values: ['C1', 'C2'] };
    const unfinished: WjGridCombinedCondition = { ...named, value: '' };
    await setUpAnswered((h) => h.pageIndex.set(2));
    host.combinedFilter.set({ join: 'or', items: [named, inCity, unfinished] });
    await settle();
    expect(host.calls).toHaveLength(2);
    const { combinedFilter, filters, pageIndex } = lastCall().request;
    expect(combinedFilter).toEqual({ join: 'or', items: [named, inCity] });
    expect({ filters, pageIndex }).toEqual({ filters: {}, pageIndex: 2 });
    await answer();
    // The rows are those of the server: the grid does not filter them again.
    expect(firstRow()).toBe('P40');
    host.combinedFilter.set({ join: 'or', items: [named, unfinished, inCity] });
    await settle();
    expect(host.calls).toHaveLength(2);
  });

  it('gives up what is on its way when a filter across columns comes', async () => {
    await setUp();
    host.combinedFilter.set({ join: 'and', items: [{ columnId: 'name', values: ['P1'] }] });
    await settle();
    expect(host.calls[0].abortSignal.aborted).toBe(true);
    expect(host.calls).toHaveLength(2);
  });

  it('asks once for the first page when params change', async () => {
    await setUpAnswered((h) => h.pageIndex.set(2));
    host.unit.set(2);
    await settle();
    expect(host.calls).toHaveLength(2);
    expect(lastCall().request).toMatchObject({ pageIndex: 0, params: { unit: 2 } });
    expect(host.pageIndex()).toBe(0);
  });

  it('does not clamp the page of a new question to the total of the old one', async () => {
    await setUp();
    await answer(30);
    host.filters.set({ name: { conditions: [{ operator: 'contains', value: 'p' }] } });
    host.pageIndex.set(4);
    await settle();
    expect(lastCall().request.pageIndex).toBe(4);
    await answer();
    expect(host.calls).toHaveLength(2);
    expect(firstRow()).toBe('P80');
  });

  it('asks for the last page when the one asked for is after it', async () => {
    await setUp((h) => h.pageIndex.set(9));
    await answer(30);
    expect(host.calls.map(({ request }) => request.pageIndex)).toEqual([9, 1]);
    await answer(30);
    expect(firstRow()).toBe('P20');
  });

  it('gives up what the user no longer waits for', async () => {
    await setUpAnswered();
    await clickNext();
    await clickNext();
    expect(host.calls[1].abortSignal.aborted).toBe(true);
    await answer();
    expect(firstRow()).toBe('P40');
  });
});

describe('remote rows: while the grid waits', () => {
  it('keeps the rows, then shows the new ones from the top', async () => {
    await setUpAnswered();
    gridElement().scrollTop = 200;
    await settle();
    await clickNext();
    expect(isBusy()).toBe(true);
    expect(gridElement().scrollTop).toBe(200);
    expect(announcement()).toBe('');
    await answer();
    expect(gridElement().scrollTop).toBe(0);
    expect(announcement()).toBe('Rows 21 to 40 of 100');
  });

  it('says how many rows a quick filter leaves when the server says it', async () => {
    await setUpAnswered();
    const field = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    await userEvent.type(field, ' ada ');
    await expect.poll(() => lastCall().request.quickFilter).toBe('ada');
    await settle();
    expect(announcement()).toBe('');
    await answer(7);
    await expect.poll(announcement).toBe('7 rows');
  });

  it('says that no row matches, and stays so while another filter is asked', async () => {
    await setUp((h) => {
      h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'x' }] } });
      h.cardBelow.set(999);
    });
    await answer(0);
    const stateCell = gridElement().querySelector('[data-wj-grid-state]')!;
    expect(stateCell.getAttribute('aria-label')).toBe(T.noMatchingRows);
    host.filters.set({ name: { conditions: [{ operator: 'contains', value: 'y' }] } });
    await settle();
    expect(isBusy()).toBe(true);
    expect(stateCell.getAttribute('aria-label')).toBe(T.noMatchingRows);
  });
});

describe('remote rows: when it fails', () => {
  it('has no rows, says so, and shows them from the first after "Try again"', async () => {
    await setUpAnswered();
    await clickNext();
    await fail();
    expect(gridElement().querySelector('.sizer')).toBeNull();
    expect(gridElement().textContent).toContain('Sorry');
    expect(strip()).toBe(T.retry);
    expect(announcement()).toBe(T.rowsFailed);

    await userEvent.click(retryButton()!);
    await settle();
    expect(lastCall().request.pageIndex).toBe(1);
    expect(retryButton()).toBeNull();
    expect(active()).toBe(headerCell('Name'));
    await answer();
    expect(active()).toBe(cell(2, 0));
    expect(firstRow()).toBe('P20');
  });

  it('says a failure once, and not later what was to be said of the page', async () => {
    await setUpAnswered();
    await clickNext();
    await fail();
    // The same words again would end with a no-break space.
    expect(liveRegionText()).not.toContain(NO_BREAK_SPACE);
    host.remote.retry();
    await answer();
    expect(announcement()).toBe(T.rowsFailed);
  });

  it('says a second failure too, however fast it comes (#749)', async () => {
    await setUp();
    await fail();
    expect(announcement()).toBe(T.rowsFailed);
    const said = liveRegionText();

    const failure = new Error('offline');
    vi.spyOn(host.calls, 'push').mockImplementation(({ reject }) => {
      reject(failure);
      return 0;
    });
    await userEvent.click(retryButton()!);
    await settle();
    expect(liveRegionText()).not.toBe(said);
    expect(announcement()).toBe(T.rowsFailed);

    host.remote.retry();
    await settle();
    expect(liveRegionText()).toBe(said);
  });

  it('leaves focus on the header that sorts after a retry that failed', async () => {
    await setUp();
    await fail();
    retryButton()!.focus();
    await press('{Enter}');
    await fail();
    headerCell('Name').focus();
    await press('{Enter}');
    await answer();
    expect(active()).toBe(headerCell('Name'));
  });

  it('leaves focus where the user moved it meanwhile', async () => {
    await setUp();
    await fail();
    await userEvent.click(retryButton()!);
    await press('{ArrowRight}');
    await answer();
    expect(active()).toBe(headerCell('Age'));
  });

  it('keeps the headers in the Tab order, as another sort is a way out', async () => {
    await setUp();
    await fail();
    expect(headerCell('Name').tabIndex).toBe(0);
    headerCell('Name').focus();
    await press('{ArrowRight}{Enter}');
    expect(host.calls).toHaveLength(2);
    await answer();
    expect(firstRow()).toBe('P0');
  });

  it('gives focus to the state cell in cards', async () => {
    await setUp((h) => h.cardBelow.set(999));
    await fail();
    await userEvent.click(retryButton()!);
    await settle();
    expect(active().hasAttribute('data-wj-grid-state')).toBe(true);
    await answer();
    expect(active().closest('[role=row]')).not.toBeNull();
    expect(active().hasAttribute('data-wj-grid-state')).toBe(false);
  });

  it('keeps the rows and the focus when a reload fails, with the reason below', async () => {
    await setUpAnswered();
    await userEvent.click(cell(3, 0));
    host.remote.reload();
    await settle();
    await fail();
    expect(firstRow()).toBe('P0');
    expect(strip()).toContain(T.rowsFailed);
    await userEvent.click(retryButton()!);
    await settle();
    expect(active()).toBe(cell(3, 0));
    await answer();
    expect(strip()).toBeUndefined();
    expect(active()).toBe(cell(3, 0));
  });
});

describe('remote rows: after a change', () => {
  it('keeps the rows in view in place when a reload brings one more', async () => {
    await setUpAnswered();
    gridElement().scrollTop = 200;
    await settle();
    host.remote.reload();
    await settle();
    lastCall().resolve({ rows: [{ ...people(1)[0], id: 999 }, ...people(19)], total: 101 });
    await settle();
    expect(gridElement().scrollTop).toBe(240);
  });

  it('asks for the last page when the app takes away all the rows of it', async () => {
    await setUp((h) => h.pageIndex.set(1));
    await answer(21);
    host.remote.update(() => []);
    await settle();
    expect(lastCall().request.pageIndex).toBe(0);
    await answer(20);
    expect(firstRow()).toBe('P0');
  });
});

describe('remote rows: sort, filters and selection', () => {
  it('sorts by as many keys as the server can', async () => {
    RemoteHost.maxSortKeys = 1;
    const keys: WjGridSortKey[] = [
      { columnId: 'name', direction: 'asc' },
      { columnId: 'age', direction: 'asc' },
    ];
    await setUp((h) => h.sort.set(keys));
    expect(lastCall().request.sort).toEqual([keys[0]]);
    await answer();
    await focusHeader(1);
    await press('{Shift>}{Enter}{/Shift}');
    expect(host.sort()).toEqual([keys[1]]);
  });

  it('adds no key to a full sort', async () => {
    RemoteHost.maxSortKeys = 1;
    await setUpAnswered();
    await focusHeader(0);
    await press('{Enter}');
    await answer();
    await focusHeader(1);
    await press('{Enter}');
    expect(host.sort()).toEqual([{ columnId: 'age', direction: 'asc' }]);
  });

  async function openFilter(header: string): Promise<HTMLElement> {
    headerCell(header).querySelector<HTMLElement>('.menu-glyph')!.click();
    await settle();
    [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
      .find((item) => item.textContent!.trim().startsWith('Filter'))!
      .click();
    await settle();
    return gridElement().querySelector<HTMLElement>('dialog')!;
  }

  it('offers the values that the app gives, also when they come later', async () => {
    await setUpAnswered();
    const dialog = await openFilter('City');
    await userEvent.click(dialog.querySelectorAll('.radio')[1]);
    host.cities.set([
      { key: 'rm', label: 'Rome' },
      { key: 'mi', label: 'Milan' },
    ]);
    await settle();
    const boxes = [...dialog.querySelectorAll<HTMLInputElement>('.choices .box')];
    expect(dialog.querySelector('.choices')!.textContent!.replaceAll(/\s+/g, ' ')).toBe(
      'RomeMilan',
    );
    expect(boxes.map((box) => box.checked)).toEqual([true, true]);
    await userEvent.click(boxes[0]);
    await userEvent.click(dialog.querySelector('[type=submit]')!);
    await settle();
    expect(lastCall().request.filters).toEqual({ city: { values: ['mi'] } });
  });

  it('keeps the search of the values when they get fewer than 10 (#991)', async () => {
    const cities = Array.from({ length: 12 }, (_, index) => ({
      key: `c${index}`,
      label: `c${index}`,
    }));
    await setUpAnswered((h) => h.cities.set(cities));
    const dialog = await openFilter('City');
    await userEvent.click(dialog.querySelectorAll('.radio')[1]);
    const search = dialog.querySelector<HTMLInputElement>('input[type=search]')!;
    const boxes = () => dialog.querySelectorAll('.choices .box');
    await userEvent.fill(search, 'c1');
    expect(boxes()).toHaveLength(3);

    host.cities.set(cities.slice(0, 5));
    await settle();
    expect(boxes()).toHaveLength(1);
    expect(search.isConnected).toBe(true);
    expect(search.value).toBe('c1');
    await userEvent.fill(search, '');
    expect(boxes()).toHaveLength(5);
    expect(document.activeElement).toBe(search);
  });

  it('keeps a value unchecked when the values go and come back (#747)', async () => {
    const cities = [
      { key: 'rm', label: 'Rome' },
      { key: 'mi', label: 'Milan' },
    ];
    await setUpAnswered((h) => h.cities.set(cities));
    const dialog = await openFilter('City');
    await userEvent.click(dialog.querySelectorAll('.radio')[1]);
    const boxes = () => [...dialog.querySelectorAll<HTMLInputElement>('.choices .box')];
    await userEvent.click(boxes()[0]);

    host.cities.set([]);
    await settle();
    expect(boxes()).toHaveLength(0);
    host.cities.set([...cities, { key: 'to', label: 'Turin' }]);
    await settle();
    expect(boxes().map((box) => box.checked)).toEqual([false, true, true]);
  });

  it('applies no set when the only checked values are gone (#747)', async () => {
    await setUpAnswered((h) =>
      h.cities.set([
        { key: 'rm', label: 'Rome' },
        { key: 'mi', label: 'Milan' },
      ]),
    );
    const dialog = await openFilter('City');
    await userEvent.click(dialog.querySelectorAll('.radio')[1]);
    await userEvent.click(dialog.querySelector('.choices .box')!);
    host.cities.set([{ key: 'rm', label: 'Rome' }]);
    await settle();
    await userEvent.click(dialog.querySelector('[type=submit]')!);
    await settle();

    expect(gridElement().querySelector('dialog')).toBe(dialog);
    expect(dialog.querySelector('[aria-invalid=true]')).not.toBeNull();
    expect(lastCall().request.filters).toEqual({});
  });

  it('offers no values of a column whose values it does not know', async () => {
    await setUpAnswered();
    const dialog = await openFilter('Name');
    expect(dialog.querySelector('.radio')).toBeNull();
    expect(dialog.querySelector('.condition')).not.toBeNull();
  });

  it('opens a saved set of values of such a column by condition', async () => {
    await setUpAnswered((h) => h.filters.set({ name: { values: ['P1'] } }));
    const dialog = await openFilter('Name');
    expect(dialog.querySelector('.condition')).not.toBeNull();
  });

  it('offers yes, no and blank for a boolean column', async () => {
    await setUpAnswered();
    const dialog = await openFilter('Adult');
    if (!dialog.querySelector('.choices')) {
      await userEvent.click(dialog.querySelectorAll('.radio')[1]);
      await settle();
    }
    expect(dialog.querySelectorAll('.choices .box')).toHaveLength(3);
  });

  it('selects the rows of the page with Ctrl+A, and keeps those of the others', async () => {
    await setUpAnswered((h) => h.rowSelection.set('multiple'));
    host.selectedKeys.set([70]);
    await userEvent.click(cell(2, 0));
    await press('{Control>}a{/Control}');
    expect(host.selectedKeys()).toHaveLength(SIZE + 1);
    expect(host.selectedKeys()).toContain(70);
  });

  it('counts the selected rows of every page', async () => {
    await setUpAnswered((h) => h.rowSelection.set('multiple'));
    host.selectedKeys.set([70]);
    await userEvent.click(cell(2, 0));
    await press(' ');
    expect(host.selectedKeys()).toEqual([70, 0]);
    await expect.poll(announcement).toBe(T.rowsSelected(2, 0));
  });
});

describe('remote rows: dev warnings', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('says nothing about a grid that is complete', async () => {
    await setUpAnswered();
    expect(warn).not.toHaveBeenCalled();
  });

  it.each<[string, (h: RemoteHost) => void]>([
    ['rowFilter', (h) => h.rowFilter.set(() => true)],
    ['groupBy', (h) => h.groupBy.set(['name'])],
    ['another grid', (h) => h.hasSecond.set(true)],
  ])('names what does not work: %s', async (words, configure) => {
    await setUp(configure);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(words));
    expect(host.calls).toHaveLength(1);
  });

  it('shows the rows as a flat list when the server does not group them (#785)', async () => {
    await setUp((h) => h.groupBy.set(['name']));
    expect(lastCall().request).toMatchObject({ group: [] });
    lastCall().resolve({ rows: people(3), total: 3 });
    await settle();
    expect(gridElement().getAttribute('role')).not.toBe('treegrid');
    expect(gridElement().querySelectorAll('[data-wj-grid-row-group]')).toHaveLength(0);
    expect(gridElement().querySelectorAll('.sizer > [role=row]')).toHaveLength(3);
  });

  it('names an answer without a total', async () => {
    await setUp();
    lastCall().resolve({ rows: people(3) });
    await settle();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"total" of the answers of "load"'));
  });
});
