import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_IT,
  WjGrid,
  type WjGridColumn,
  WjGridIntl,
  WjGridPaginator,
  type WjGridRowSelection,
  type WjGridRowsPage,
  WjGridStatusBar,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import {
  announcement,
  cell,
  elapse,
  fakeDelays,
  keydown,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The status bar next to a grid (#292). Row 1 is the header, so P0 is row 2. */

interface Shift extends Person {
  readonly hours: number | bigint | null;
}

const HOURS = [8, 7.5, null, 4, 6];
const shifts = (): Shift[] => people(5).map((row, index) => ({ ...row, hours: HOURS[index] }));

const COLUMNS: readonly WjGridColumn<Shift>[] = [
  { id: 'name', header: 'Name', field: 'name', width: 10, rowHeader: true },
  { id: 'age', header: 'Age', field: 'age', type: 'number', width: 8 },
  { id: 'hours', header: 'Hours', field: 'hours', type: 'number', width: 8 },
];

@Component({
  imports: [WjGrid, WjGridStatusBar],
  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      cellSelection
      style="width: 30rem"
      [columns]="columns()"
      [error]="error()"
      [loading]="loading()"
      [quickFilter]="quickFilter()"
      [rows]="rows()"
      [rowId]="rowId"
      [groupBy]="groupBy()"
      [parentId]="parentId()"
      [pinnedBottomRows]="totals()"
      [rowGroupFooters]="groupBy().length > 0"
      [rowSelection]="rowSelection()"
      [(selectedKeys)]="selected"
    />
    <wj-grid
      #second
      ariaLabel="Others"
      cellSelection
      [columns]="columns()"
      [rows]="others"
      [rowId]="rowId"
    />
    @if (hasTwoBars()) {
      <wj-grid-status-bar class="other-bar" [for]="grid" />
    }
    @if (hasBar()) {
      <wj-grid-status-bar
        [for]="{ grid: grid, second: second, none: notGrid }[target()]"
        [label]="label()"
      />
    }
  `,
})
class StatusHost {
  readonly columns = signal(COLUMNS);
  readonly rows = signal<readonly Shift[]>(shifts());
  readonly others: readonly Shift[] = shifts().slice(0, 2);
  readonly rowId = (row: Shift): number => row.id;
  readonly error = signal(false);
  readonly loading = signal(false);
  readonly quickFilter = signal('');
  readonly groupBy = signal<readonly string[]>([]);
  readonly parentId = signal<((row: Shift) => number | null) | undefined>(undefined);
  readonly totals = signal<readonly Shift[]>([]);
  readonly hasTwoBars = signal(false);
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly hasBar = signal(true);
  readonly target = signal<'grid' | 'second' | 'none'>('grid');
  readonly notGrid = {};
  readonly label = signal<string | undefined>(undefined);
}

let fixture: ComponentFixture<StatusHost>;
let host: StatusHost;

async function setUp(configure: (h: StatusHost) => void = () => undefined): Promise<void> {
  fakeDelays();
  fixture = TestBed.createComponent(StatusHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function bar(): HTMLElement | null {
  return fixture.nativeElement.querySelector('wj-grid-status-bar:not(.other-bar) [role=group]');
}

const parts = (): string[] => [...bar()!.children].map((part) => part.textContent.trim());

/** Marks cells from the active one, one key at a time. */
async function extend(...keys: string[]): Promise<void> {
  for (const key of keys) {
    keydown({ key, shiftKey: true });
    await settle();
  }
}

async function markHours(): Promise<void> {
  cell(2, 2).focus();
  await settle();
  await extend('ArrowDown', 'ArrowDown', 'ArrowDown');
  await elapse(100);
}

const HOURS_MARKED = ['Count: 3', 'Sum: 19.5', 'Average: 6.5', 'Min: 4', 'Max: 8'];

describe('the rows in the status bar', () => {
  it('are counted, and those a filter leaves', async () => {
    await setUp();
    expect(parts()).toEqual(['5 rows']);
    host.quickFilter.set('P3');
    await settle();
    expect(parts()).toEqual(['1 of 5 rows']);
    host.quickFilter.set('nobody');
    await settle();
    expect(parts()).toEqual(['0 of 5 rows']);
  });

  it('are not counted while they load or after a failure', async () => {
    await setUp((h) => {
      h.rows.set([]);
      h.loading.set(true);
    });
    expect(parts()).toEqual([]);
    host.loading.set(false);
    await settle();
    expect(parts()).toEqual(['0 rows']);
    host.error.set(true);
    await settle();
    expect(parts()).toEqual([]);
  });

  it('are named with the selected ones, as the grid says them', async () => {
    await setUp((h) => {
      h.rowSelection.set('multiple');
      h.selected.set([1, 3, 'gone']);
    });
    expect(parts()).toEqual(['5 rows', '2 rows selected']);
    host.quickFilter.set('P3');
    await settle();
    expect(parts()).toEqual(['1 of 5 rows', '2 rows selected, 1 hidden by the filters']);
    host.selected.set(['gone']);
    await settle();
    expect(parts()).toEqual(['1 of 5 rows']);
  });

  it('are counted in closed groups and under closed rows, without footers and pinned rows', async () => {
    await setUp((h) => {
      h.columns.set(COLUMNS.map((column) => ({ ...column, groupable: true, aggregate: 'count' })));
      h.groupBy.set(['hours']);
      h.totals.set([{ ...shifts()[0], id: 99 }]);
    });
    expect(parts()).toEqual(['5 rows']);
    host.groupBy.set([]);
    host.parentId.set((row) => (row.id === 0 ? null : 0));
    await settle();
    expect(parts()).toEqual(['5 rows']);
  });

  it('have one selected at most when only one can be', async () => {
    await setUp((h) => {
      h.rowSelection.set('single');
      h.selected.set([1, 3]);
    });
    expect(parts()).toEqual(['5 rows', '1 row selected']);
  });

  it('have no selected ones when rows cannot be selected', async () => {
    await setUp((h) => h.selected.set([1]));
    expect(parts()).toEqual(['5 rows']);
  });
});

describe('the marked cells in the status bar', () => {
  it('are added up once the marking rests', async () => {
    await setUp();
    cell(2, 2).focus();
    await settle();
    await extend('ArrowDown', 'ArrowDown');
    await elapse(99);
    expect(parts()).toEqual(['5 rows']);
    await extend('ArrowDown');
    await elapse(99);
    expect(parts()).toEqual(['5 rows']);
    await elapse(1);
    expect(parts()).toEqual(['5 rows', ...HOURS_MARKED]);
  });

  it('keep their numbers until the next ones, and lose them at once with the marks', async () => {
    await setUp();
    await markHours();
    await extend('ArrowUp');
    expect(parts()).toEqual(['5 rows', ...HOURS_MARKED]);
    await elapse(100);
    expect(parts()).toContain('Sum: 15.5');
    keydown({ key: 'Escape' });
    await settle();
    expect(parts()).toEqual(['5 rows']);
  });

  it('follow the columns, and the values these read', async () => {
    const factor = signal(1);
    await setUp();
    await markHours();
    const [name, age, hours] = COLUMNS;
    const doubled = { ...hours, field: undefined, value: (row: Shift) => row.id * factor() };
    host.columns.set([name, age, doubled]);
    await settle();
    expect(parts()).toContain('Sum: 6');
    factor.set(10);
    await settle();
    expect(parts()).toContain('Sum: 60');
  });

  it('are only counted without a number among them', async () => {
    await setUp();
    cell(2, 0).focus();
    await settle();
    await extend('ArrowDown');
    await elapse(100);
    expect(parts()).toEqual(['5 rows', 'Count: 2']);
  });

  it('leave out the cells another one covers', async () => {
    const [name, age, hours] = COLUMNS;
    await setUp((h) =>
      h.columns.set([
        name,
        { ...age, spanColumns: (row) => (row.id === 1 ? ['hours'] : []) },
        hours,
      ]),
    );
    cell(2, 1).focus();
    await settle();
    await extend('ArrowRight', 'ArrowDown');
    await elapse(100);
    // Ages 0 and 1 and the 8 hours of P0: those of P1 are under its age.
    expect(parts()).toContain('Count: 3');
    expect(parts()).toContain('Sum: 9');
  });

  it('are said by the grid with their sum, only next to a bar', async () => {
    await setUp();
    await markHours();
    await elapse();
    expect(announcement()).toBe('4 rows, 1 column selected. Sum: 19.5');
    host.hasTwoBars.set(true);
    await settle();
    host.hasBar.set(false);
    await settle();
    await extend('ArrowUp');
    await elapse();
    expect(announcement()).toBe('3 rows, 1 column selected. Sum: 15.5');
    host.hasTwoBars.set(false);
    await settle();
    await extend('ArrowUp');
    await elapse();
    expect(announcement()).toBe('2 rows, 1 column selected');
  });
});

describe('the status bar', () => {
  it('has a name, which the app may change, and is no live region', async () => {
    await setUp();
    expect(bar()!.getAttribute('aria-label')).toBe('Status of the grid');
    expect(bar()!.closest('[aria-live], [role=status]')).toBeNull();
    host.label.set('Status of the shifts');
    await settle();
    expect(bar()!.getAttribute('aria-label')).toBe('Status of the shifts');
  });

  it('speaks the language of the grid', async () => {
    await setUp();
    await markHours();
    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await settle();
    expect(parts()).toEqual([
      '5 righe',
      'Conteggio: 3',
      'Somma: 19,5',
      'Media: 6,5',
      'Min: 4',
      'Max: 8',
    ]);
  });

  it('keeps nothing of a grid when it is about another', async () => {
    await setUp();
    await markHours();
    const second = fixture.nativeElement.querySelectorAll('wj-grid')[1];
    second.querySelector('[data-row="1"][data-col="1"]').focus();
    await settle();
    await extend('ArrowDown');
    expect(parts()).toEqual(['5 rows', ...HOURS_MARKED]);
    host.target.set('second');
    await settle();
    expect(parts()).toEqual(['2 rows']);
    await elapse(100);
    expect(parts()).toContain('Sum: 1');
  });

  it('is not drawn for what is no grid, and warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.target.set('none'));
    expect(bar()).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wj-grid-status-bar'));
    warn.mockRestore();
  });

  it('leaves no timer behind', async () => {
    await setUp();
    cell(2, 2).focus();
    await settle();
    await elapse();
    expect(vi.getTimerCount()).toBe(0);
    await extend('ArrowDown');
    const waiting = vi.getTimerCount();
    host.hasBar.set(false);
    await settle();
    expect(vi.getTimerCount()).toBe(waiting - 1);
  });
});

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridStatusBar],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      style="height: 10rem"
      [columns]="columns"
      [remote]="remote"
      [rowId]="rowId"
      [rows]="remote.rows"
    />
    @if (isPaged()) {
      <wj-grid-paginator [for]="grid" [pageSize]="20" />
    }
    <wj-grid-status-bar [for]="grid" />
  `,
})
class RemoteStatusHost {
  readonly isPaged = signal(false);
  fail: (failure: unknown) => void = () => undefined;
  answer: (page: WjGridRowsPage<Person>) => void = () => undefined;
  readonly remote = wjGridRemoteRows<Person>({
    pageSize: 20,
    load: () =>
      new Promise((resolve, reject) => {
        this.answer = resolve;
        this.fail = reject;
      }),
  });
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
  ];
  readonly rowId = (row: Person): number => row.id;
}

describe('the rows of a server in the status bar', () => {
  let remoteFixture: ComponentFixture<RemoteStatusHost>;

  async function setUpRemote(isPaged = false): Promise<RemoteStatusHost> {
    remoteFixture = TestBed.createComponent(RemoteStatusHost);
    useGrid(remoteFixture);
    remoteFixture.componentInstance.isPaged.set(isPaged);
    await settle();
    expect(remoteParts()).toEqual([]);
    return remoteFixture.componentInstance;
  }

  function remoteParts(): string[] {
    const group = remoteFixture.nativeElement.querySelector('wj-grid-status-bar [role=group]');
    return [...group.children].map((part: Element) => part.textContent.trim());
  }

  it('are as many as it says', async () => {
    (await setUpRemote()).answer({ rows: people(20), total: 50 });
    await settle();
    expect(remoteParts()).toEqual(['50 rows']);
  });

  it('are those that came while it does not say how many there are', async () => {
    (await setUpRemote()).answer({ rows: people(20) });
    await settle();
    expect(remoteParts()).toEqual(['20 rows loaded']);
  });

  it('are those of the page when it does not say, with pages', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    (await setUpRemote(true)).answer({ rows: people(20) });
    await settle();
    expect(remoteParts()).toEqual(['20 rows loaded']);
    warn.mockRestore();
  });

  it('are not counted when they did not come', async () => {
    (await setUpRemote()).fail(new Error('offline'));
    await settle();
    expect(remoteParts()).toEqual([]);
  });
});
