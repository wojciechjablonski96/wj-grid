import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridColumnGroup,
  WjGridFullWidthRow,
  WjGridPaginator,
  type WjGridTable,
  type WjGridTableOptions,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { settle, useGrid } from './testing/grid-dom';

/* What a grid shows, as plain data (#290, D1 to D5), read from a real grid. */

interface Visit {
  readonly id: string;
  readonly ward: string | null;
  readonly minutes: number;
  readonly day: string;
  readonly under?: string;
}

const visit = (id: string, ward: string | null, minutes: number, under?: string): Visit => ({
  id,
  ward,
  minutes,
  day: `2026-12-0${minutes % 9}`,
  under,
});

const VISITS = [
  visit('c', 'B', 3),
  visit('a', 'A', 1),
  visit('d', 'A', 1234.5),
  visit('b', 'B', 2),
];

const COLUMNS: readonly WjGridColumn<Visit>[] = [
  { id: 'pick', header: 'Pick', rowSelector: true },
  { id: 'name', header: 'Name', field: 'id', sortable: true, hideable: true },
  { id: 'ward', header: 'Ward', field: 'ward', groupable: true, hideable: true, width: 9 },
  { id: 'minutes', header: 'Minutes', field: 'minutes', type: 'number' },
  { id: 'open', header: 'Open' },
  { id: 'number', header: 'Number', rowNumber: true },
];

@Component({
  imports: [WjGrid, WjGridFullWidthRow],
  template: `
    @if (isShown()) {
      <wj-grid
        ariaLabel="Visits"
        rowSelection="multiple"
        [style.width.rem]="width()"
        [cardBelow]="cardBelow()"
        [columnGroups]="columnGroups()"
        [columns]="columns()"
        [isFullWidthRow]="isFullWidthRow()"
        [groupBy]="groupBy()"
        [openRowGroups]="openRowGroups()"
        [openRows]="openRows()"
        [parentId]="parentId()"
        [pinnedBottomRows]="pinned()"
        [quickFilter]="quickFilter()"
        [rowGroupFooters]="footers()"
        [rowId]="rowId"
        [rows]="rows()"
        [selectedKeys]="selected()"
        [sort]="[{ columnId: 'name', direction: 'asc' }]"
        [visibility]="visibility()"
        (apiReady)="api = $event"
      >
        <ng-template wjGridFullWidthRow>Closed</ng-template>
      </wj-grid>
    }
  `,
  styles: `
    wj-grid {
      height: 6rem;
    }
  `,
})
class VisitsHost {
  api!: WjGridApi<Visit>;
  readonly isShown = signal(true);
  readonly width = signal(60);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly columns = signal(COLUMNS);
  readonly isFullWidthRow = signal<((row: Visit) => boolean) | undefined>(undefined);
  readonly groupBy = signal<readonly string[]>([]);
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  readonly parentId = signal<((row: Visit) => string | undefined) | undefined>(undefined);
  readonly pinned = signal<readonly Visit[]>([]);
  readonly quickFilter = signal('');
  readonly footers = signal(false);
  readonly rows = signal<readonly Visit[]>(VISITS);
  readonly selected = signal<readonly unknown[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly rowId = (row: Visit): string => row.id;
}

let fixture: ComponentFixture<VisitsHost>;
let host: VisitsHost;

async function setUp(configure: (h: VisitsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(VisitsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const table = (options?: WjGridTableOptions<Visit>): WjGridTable => host.api.getTable(options);
const ids = (options?: WjGridTableOptions<Visit>): readonly string[] =>
  table(options).columns.map(({ id }) => id);
/** Each row as its kind when it is not `row`, a dot for each level, and the texts of its cells. */
const lines = (options?: WjGridTableOptions<Visit>): readonly string[] =>
  table(options).rows.map(({ kind, level, isOpen, cells }) =>
    [
      kind === 'row' ? '' : `${kind}: `,
      '.'.repeat(level),
      isOpen ? '' : '(closed) ',
      cells.map(({ text }) => text).join('|'),
    ].join(''),
  );

/** The columns with a change to one of them. */
const withColumn = (
  id: string,
  change: Partial<WjGridColumn<Visit>>,
): readonly WjGridColumn<Visit>[] =>
  COLUMNS.map((column) =>
    column.id === id ? ({ ...column, ...change } as WjGridColumn<Visit>) : column,
  );

describe('getTable: columns (#290, D2)', () => {
  it('has those with data, and what a file needs of them', async () => {
    await setUp();
    expect(table()).toMatchObject({
      locale: 'en-US',
      isRtl: false,
      columns: [
        { id: 'name', header: 'Name', width: 5 },
        { id: 'ward', header: 'Ward', width: 9 },
        { id: 'minutes', header: 'Minutes', width: 5 },
      ],
    });
  });

  it('leaves out those the user hid, not those the width hides', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('minutes', { hideBelow: 100 }));
      h.visibility.set({ ward: false });
    });
    expect(ids()).toEqual(['name', 'minutes']);
  });

  it('is the same in cards', async () => {
    await setUp((h) => {
      h.width.set(20);
      h.cardBelow.set(30);
    });
    expect(ids()).toEqual(['name', 'ward', 'minutes']);
    expect(lines()[0]).toBe('a|A|1');
  });

  it('starts with one the rows are grouped by, though it is hidden', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.visibility.set({ ward: false });
    });
    expect(ids()).toEqual(['ward', 'name', 'minutes']);
  });

  it('has a column with only a format', async () => {
    await setUp((h) =>
      h.columns.set([{ id: 'both', header: 'Both', format: (_, row) => `${row.id}-${row.ward}` }]),
    );
    expect(lines()[0]).toBe('c-B');
  });

  it('leaves out those a closed column group hides', async () => {
    await setUp((h) => {
      h.columnGroups.set([{ id: 'g', header: 'G' }]);
      h.columns.set([
        { ...COLUMNS[1], columnGroup: 'g', showWhen: 'closed' },
        { ...COLUMNS[2], columnGroup: 'g', showWhen: 'open' },
        COLUMNS[3],
      ]);
    });
    expect(ids()).toEqual(['name', 'minutes']);
  });

  it('has those asked for, in that order, and warns of an unknown one', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.visibility.set({ ward: false }));
    warn.mockClear();
    expect(ids({ columnIds: ['ward', 'none', 'name'] })).toEqual(['ward', 'name']);
    expect(warn.mock.calls.flat().join()).toContain('no column with data "none"');
  });
});

describe('getTable: rows (#290, D3, D4)', () => {
  it('has every row that passes the filter, sorted, not only those drawn', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 200 }, (_, i) => visit(`n${i}`, 'A', i))));
    expect(table().rows).toHaveLength(200);
    host.quickFilter.set('n19');
    await settle();
    expect(lines().map((line) => line.split('|')[0])).toEqual([
      'n19',
      ...Array.from({ length: 10 }, (_, i) => `n19${i}`),
    ]);
  });

  it('has closed groups with their rows, and their totals', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('minutes', { aggregate: 'sum' }));
      h.groupBy.set(['ward']);
      h.openRowGroups.set({ '[["ward","A"]]': false });
    });
    const shown = lines();
    expect(shown.filter((line) => line.startsWith('group'))).toHaveLength(2);
    expect(shown[0]).toMatch(/^group: (\(closed\) )?A \(2\)\|\|1,235.5$/);
    expect(shown.slice(1, 3)).toEqual(['.a|A|1', '.d|A|1,234.5']);
    expect(shown.slice(4)).toEqual(['.b|B|2', '.c|B|3']);
  });

  it('has the totals where the screen has them with footers', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('minutes', { aggregate: 'sum' }));
      h.groupBy.set(['ward']);
      h.footers.set(true);
    });
    expect(lines().slice(0, 4)).toEqual([
      'group: A (2)||',
      '.a|A|1',
      '.d|A|1,234.5',
      'footer: .Total of A||1,235.5',
    ]);
  });

  it('has the footer of a closed group too', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('minutes', { aggregate: 'sum' }));
      h.groupBy.set(['ward']);
      h.footers.set(true);
    });
    const open = table().rows.map(({ cells }) => cells);
    host.api.closeAllRowGroups();
    await settle();
    expect(lines()[0]).toBe('group: (closed) A (2)||');
    expect(table().rows.map(({ cells }) => cells)).toEqual(open);
  });

  it('nests groups', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('name', { groupable: true }));
      h.groupBy.set(['ward', 'name']);
    });
    expect(lines().slice(0, 3)).toEqual(['group: A (2)||', 'group: .a (1)||', '..a|A|1']);
  });

  it('has a tree with what is under closed rows', async () => {
    await setUp((h) => {
      h.parentId.set((row) => row.under);
      h.rows.set([visit('a', 'A', 1), visit('b', 'A', 2, 'a'), visit('c', 'A', 3, 'b')]);
      h.openRows.set({ a: true, b: false });
    });
    expect(lines()).toEqual(['a|A|1', '.(closed) b|A|2', '..c|A|3']);
  });

  it('says which rows of a tree are there only for those under them', async () => {
    await setUp((h) => {
      h.parentId.set((row) => row.under);
      h.rows.set([visit('a', 'A', 1), visit('b', 'Z', 2, 'a'), visit('c', 'A', 3)]);
      h.quickFilter.set('Z');
    });
    expect(lines()).toEqual(['context: a|A|1', '.b|Z|2']);
  });

  it('ends with the pinned rows, but not alone', async () => {
    await setUp((h) => h.pinned.set([visit('sum', null, 9)]));
    expect(lines().at(-1)).toBe('pinned: sum||9');
    host.rows.set([]);
    await settle();
    expect(lines()).toEqual([]);
  });

  it('has nothing in a cell under another one, on any screen', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('name', { spanColumns: ({ id }) => (id === 'a' ? ['ward'] : []) }));
    });
    expect(lines().slice(0, 2)).toEqual(['a||1', 'b|B|2']);
    host.width.set(20);
    host.cardBelow.set(30);
    await settle();
    expect(lines()[0]).toBe('a||1');
  });

  it('covers nothing with the cell of the label, also after a hidden column of the groups', async () => {
    await setUp((h) => {
      h.columns.set(withColumn('name', { spanColumns: () => ['minutes'] }));
      h.groupBy.set(['ward']);
      h.visibility.set({ ward: false });
    });
    expect(lines()[1]).toBe('.A|a|1');
  });

  it('covers cells of pinned rows, up to another side', async () => {
    await setUp((h) => {
      h.columns.set(
        withColumn('name', { spanColumns: () => ['ward', 'minutes'] }).map((column) =>
          column.id === 'minutes' ? { ...column, pinned: 'end' } : column,
        ),
      );
      h.pinned.set([visit('sum', 'Z', 9)]);
    });
    expect(lines().at(-1)).toBe('pinned: sum||9');
  });

  it('keeps the pinned rows when every other row is one cell', async () => {
    await setUp((h) => {
      h.isFullWidthRow.set(() => true);
      h.pinned.set([visit('sum', null, 9)]);
    });
    expect(lines()).toEqual(['pinned: sum||9']);
  });

  it('leaves out a row that is one cell', async () => {
    await setUp((h) => h.isFullWidthRow.set((row) => row.id === 'a'));
    expect(lines()[0]).toBe('b|B|2');
  });

  it('gives the selected rows of the view, as a list', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.pinned.set([visit('sum', null, 9)]);
      h.selected.set(['c', 'a']);
    });
    expect(lines({ rows: 'selected' })).toEqual(['a|A|1', 'c|B|3']);
    host.quickFilter.set('B');
    await settle();
    expect(lines({ rows: 'selected' })).toEqual(['c|B|3']);
  });

  it('keeps the selected rows in the order of their groups and of their tree', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.selected.set(['a', 'b', 'c', 'd']);
    });
    expect(lines({ rows: 'selected' }).map(([id]) => id)).toEqual(['a', 'd', 'b', 'c']);
    host.groupBy.set([]);
    host.parentId.set((row) => (row.id === 'd' ? 'a' : undefined));
    await settle();
    expect(lines({ rows: 'selected' }).map(([id]) => id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('gives the rows it is given, as they are', async () => {
    await setUp((h) => h.quickFilter.set('nothing'));
    expect(lines({ rows: [VISITS[0], VISITS[1]] })).toEqual(['c|B|3', 'a|A|1']);
  });

  it('is empty once the grid is gone', async () => {
    await setUp();
    host.isShown.set(false);
    await settle();
    expect(table()).toMatchObject({ columns: [], rows: [] });
  });
});

describe('getTable: values (#290, D5)', () => {
  const valueAt = (row: number, column: number): unknown => table().rows[row].cells[column].value;

  it('has the numbers and the days behind the texts', async () => {
    await setUp((h) =>
      h.columns.set([
        COLUMNS[1],
        { ...COLUMNS[3], format: (value) => `${value} min` },
        { id: 'day', header: 'Day', field: 'day', type: 'date' },
      ]),
    );
    expect(table().rows[0].cells).toEqual([
      { text: 'a' },
      { text: '1 min', value: 1 },
      { text: 'Dec 1, 2026', value: new Date(2026, 11, 1) },
    ]);
  });

  it('counts in numbers, also in a column of days', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.columns.set([
        ...COLUMNS.slice(1, 3),
        { id: 'day', header: 'Day', field: 'day', type: 'date', aggregate: 'count' },
        { id: 'last', header: 'Last', field: 'day', type: 'date', aggregate: 'max' },
      ]);
    });
    expect([valueAt(0, 2), valueAt(0, 3)]).toEqual([2, new Date(2026, 11, 1)]);
  });

  it('has the numbers of each total, in full', async () => {
    const total = async (change: Partial<WjGridColumn<Visit>>): Promise<unknown> => {
      host.columns.set(withColumn('minutes', change));
      await settle();
      return table().rows[0].cells[2];
    };
    await setUp((h) => h.groupBy.set(['ward']));
    expect(await total({ aggregate: 'average' })).toEqual({ text: '617.75', value: 617.75 });
    expect(await total({ aggregate: 'max', format: (value) => `${value} min` })).toEqual({
      text: '1234.5 min',
      value: 1234.5,
    });
    expect(await total({ aggregate: (values) => values.length })).toEqual({ text: '2', value: 2 });
    expect(await total({ aggregate: () => 'many' })).toEqual({ text: 'many' });
    expect(await total({ aggregate: 'sum', value: () => 2n })).toEqual({ text: '4', value: 4n });
  });

  it('has only the text of a total an app wrote, where the column has no numbers', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.columns.set([
        COLUMNS[2],
        {
          id: 'time',
          header: 'Time',
          field: 'minutes',
          aggregate: 'sum',
          aggregateFormat: (value) => `${value} min`,
        },
      ]);
    });
    expect(table().rows[0].cells[1]).toEqual({ text: '1235.5 min' });
  });

  it('has none in a label, also with a total beside it', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward']);
      h.columns.set(withColumn('name', { aggregate: 'count' }));
    });
    expect(table().rows[0].cells[0]).toEqual({ text: 'A (2) 2' });
  });
});

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <div dir="rtl">
      <wj-grid
        #grid
        ariaLabel="Visits"
        [columns]="columns"
        [rowId]="rowId"
        [remote]="isRemote() ? remote : undefined"
        [rows]="isRemote() ? remote.rows : rows"
        (apiReady)="api = $event"
      />
      <wj-grid-paginator [for]="grid" [pageSize]="2" />
    </div>
  `,
})
class PagedHost {
  api!: WjGridApi<Visit>;
  readonly isRemote = signal(false);
  readonly rows = VISITS;
  readonly columns = COLUMNS;
  readonly remote = wjGridRemoteRows<Visit>({
    load: () => Promise.resolve({ rows: VISITS.slice(0, 2), total: 4 }),
  });
  readonly rowId = (row: Visit): string => row.id;
}

describe('getTable: pages (#290, D3)', () => {
  async function setUpPages(isRemote: boolean): Promise<PagedHost> {
    const paged = TestBed.createComponent(PagedHost);
    useGrid(paged);
    paged.componentInstance.isRemote.set(isRemote);
    await settle();
    return paged.componentInstance;
  }

  it('has the rows of every page, and the direction of the grid', async () => {
    const { api } = await setUpPages(false);
    expect(api.getTable().rows).toHaveLength(4);
    expect(api.getTable().isRtl).toBe(true);
  });

  it('warns that a server has more, unless it is given the rows', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { api } = await setUpPages(true);
    warn.mockClear();
    expect(api.getTable({ rows: VISITS }).rows).toHaveLength(4);
    expect(warn).not.toHaveBeenCalled();
    expect(api.getTable().rows).toHaveLength(2);
    expect(warn.mock.calls.flat().join()).toContain('only the rows loaded from the server');
  });
});
