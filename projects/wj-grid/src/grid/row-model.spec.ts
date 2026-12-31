import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridCombinedFilter } from '../core/model/wj-grid-combined-filter';
import type { WjGridFilters } from '../core/model/wj-grid-filter';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';
import type { RowRange } from '../core/contracts/pager-port';
import type { Pivot } from '../core/contracts/pivot-port';
import { GroupRow } from '../core/logic/group-rows';
import { TotalRow } from '../core/logic/total-row';
import { RowModel } from './row-model';

interface Row {
  id: number;
  name: string;
  age: number;
}

const ROWS: Row[] = [
  { id: 1, name: 'Carla', age: 30 },
  { id: 2, name: 'anna', age: 41 },
  { id: 3, name: 'Bruno', age: 25 },
];

const COLUMNS: WjGridColumn<Row>[] = [
  { id: 'name', header: 'Name', field: 'name', sortable: true },
  { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
];

function setUp(
  rows: readonly Row[] | Signal<readonly Row[]> = ROWS,
  columns: readonly WjGridColumn<Row>[] = COLUMNS,
) {
  const quickFilter = signal('');
  const searchedColumns = signal(columns);
  const rowFilter = signal<((row: Row) => boolean) | undefined>(undefined);
  const filters = signal<WjGridFilters>({});
  const combinedFilter = signal<WjGridCombinedFilter | null>(null);
  const rowsInput = signal<readonly Row[] | Signal<readonly Row[]>>(rows);
  const sort = signal<readonly WjGridSortKey[]>([]);
  const sortableIds = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const top = signal<readonly Row[] | Signal<readonly Row[]>>([]);
  const bottom = signal<readonly Row[] | Signal<readonly Row[]>>([]);
  const range = signal<RowRange | null>(null);
  const pivot = signal<Pivot<Row> | null>(null);
  const model = new RowModel<Row>(
    {
      rows: rowsInput,
      pinnedTopRows: top,
      pinnedBottomRows: bottom,
      rowKey: (row) => row.id,
      sort,
      filters,
      combinedFilter,
      quickFilter,
      searchedColumns,
      rowFilter,
      columns: signal(columns),
      groupBy: signal([]),
      openRowGroups: signal({}),
      rowGroupsOpenByDefault: signal(true),
      rowGroupFooters: signal(false),
      parentId: signal(undefined),
      lazyChildren: signal(undefined),
      openRows: signal({}),
      rowsOpenByDefault: signal(false),
      sortableIds,
      intl: TestBed.inject(WjGridIntl),
      range,
      remote: signal(null),
      pivot,
    },
    'grid-1',
  );
  const search = { quickFilter, searchedColumns, rowFilter, filters, combinedFilter };
  return { model, rowsInput, sort, sortableIds, top, bottom, range, pivot, ...search };
}

describe('RowModel: quick filter and row filter (#274)', () => {
  it('finds words in any searched column, and keeps the list without one', () => {
    const { model, quickFilter, searchedColumns } = setUp();
    quickFilter.set('  ');
    expect(model.viewRows()).toBe(ROWS);
    quickFilter.set('30 CARL');
    expect(model.keys()).toEqual([1]);
    searchedColumns.set(COLUMNS.slice(0, 1));
    expect(model.keys()).toEqual([]);
  });

  it('reads the texts once, only for a word, whatever the words and the sort', () => {
    const format = vi.fn(String);
    const columns = [{ ...COLUMNS[0], format }, COLUMNS[1]];
    const { model, quickFilter, sort } = setUp(ROWS, columns);
    model.items();
    expect(format).not.toHaveBeenCalled();
    quickFilter.set('a');
    expect(model.rowCount()).toBe(2);
    quickFilter.set('an');
    sort.set([{ columnId: 'age', direction: 'desc' }]);
    expect(model.keys()).toEqual([2]);
    expect(format).toHaveBeenCalledTimes(ROWS.length);
  });

  it('follows a signal that a format reads, and rows that change', () => {
    const suffix = signal('x');
    const columns = [{ ...COLUMNS[0], format: (name: unknown) => `${String(name)}${suffix()}` }];
    const { model, quickFilter, rowsInput } = setUp(ROWS, columns);
    quickFilter.set('annay');
    expect(model.keys()).toEqual([]);
    suffix.set('y');
    expect(model.keys()).toEqual([2]);
    rowsInput.set([{ id: 9, name: 'Joanna', age: 1 }]);
    expect(model.keys()).toEqual([9]);
  });

  it('folds and sorts the same texts again in another language (#282)', () => {
    const intl = TestBed.inject(WjGridIntl);
    const rows = ['Åsa', 'Zoe', 'Asa'].map((name, index) => ({ id: index, name, age: 1 }));
    const { model, quickFilter, sort } = setUp(rows);
    sort.set([{ columnId: 'name', direction: 'asc' }]);
    quickFilter.set('a');
    expect(model.keys()).toEqual([0, 2]);
    quickFilter.set('asa');
    expect(model.keys()).toEqual([0, 2]);
    intl.use({ ...WJ_GRID_EN, locale: 'sv' });
    expect(model.keys()).toEqual([2]);
    quickFilter.set('');
    expect(model.keys()).toEqual([2, 1, 0]);
  });

  it('takes a bound value that is not a text as none', () => {
    const { model, quickFilter } = setUp();
    quickFilter.set(null as unknown as string);
    expect(model.keys()).toEqual([1, 2, 3]);
  });

  it('keeps the rows the app keeps, again when a signal its function reads changes', () => {
    const { model, rowFilter } = setUp();
    const least = signal(0);
    rowFilter.set((row) => row.age >= least());
    expect(model.keys()).toEqual([1, 2, 3]);
    least.set(30);
    expect(model.keys()).toEqual([1, 2]);
    expect(model.totalCount()).toBe(3);
    least.set(99);
    expect(model.areAllFilteredOut()).toBe(true);
  });

  it('asks a row to pass all three, and a word runs only the quick filter', () => {
    const columns = COLUMNS.map((column) => ({ ...column, filterable: true }));
    const { model, rowFilter, filters, quickFilter } = setUp(ROWS, columns);
    const keep = vi.fn((row: Row) => row.id !== 3);
    rowFilter.set(keep);
    filters.set({ age: { conditions: [{ operator: 'greaterThan', value: 20 }] } });
    expect(model.keys()).toEqual([1, 2]);
    quickFilter.set('a');
    quickFilter.set('ann');
    expect(model.keys()).toEqual([2]);
    expect(keep).toHaveBeenCalledTimes(ROWS.length);
  });

  it('runs a filter across columns after those of the columns, and not again for a word', () => {
    const read = vi.fn((row: Row) => row.age);
    const columns = COLUMNS.map((column) => ({ ...column, filterable: true }));
    const { model, filters, combinedFilter, quickFilter } = setUp(ROWS, [
      ...columns,
      { id: 'read', header: 'Read', value: read, type: 'number', filterable: true },
    ]);
    filters.set({ age: { conditions: [{ operator: 'greaterThan', value: 20 }] } });
    const over20 = model.keys().length;
    combinedFilter.set({ join: 'and', items: [{ columnId: 'read', operator: 'notBlank' }] });
    expect(model.keys()).toHaveLength(over20);
    expect(read).toHaveBeenCalledTimes(over20);
    const effective = model.effectiveCombinedFilter();
    quickFilter.set('zzz');
    expect(model.areAllFilteredOut()).toBe(true);
    combinedFilter.set({ join: 'or', items: [{ columnId: 'read', operator: 'notBlank' }] });
    expect(model.effectiveCombinedFilter()).toBe(effective);
  });
});

describe('RowModel', () => {
  it('shows the rows in input order until a key takes effect', () => {
    const { model } = setUp();

    expect(model.items()).toBe(ROWS);
    expect(model.keys()).toEqual([1, 2, 3]);
  });

  it('reads rows given as a signal', () => {
    const rows = signal<readonly Row[]>(ROWS.slice(0, 1));
    const { model } = setUp(rows);
    expect(model.keys()).toEqual([1]);

    rows.set(ROWS);

    expect(model.keys()).toEqual([1, 2, 3]);
  });

  it('sorts text as the reader does, ignoring case', () => {
    const { model, sort } = setUp();

    sort.set([{ columnId: 'name', direction: 'asc' }]);

    expect(model.keys()).toEqual([2, 3, 1]);
  });

  it('drops keys of columns that do not sort, and a new but equal sort does not re-sort', () => {
    const { model, sort, sortableIds } = setUp();
    sort.set([{ columnId: 'age', direction: 'desc' }]);
    const sorted = model.items();

    sort.set([
      { columnId: 'age', direction: 'desc' },
      { columnId: 'gone', direction: 'asc' },
    ]);
    expect(model.items()).toBe(sorted);

    sortableIds.set(new Set(['name']));
    expect(model.items()).toBe(ROWS);
  });

  it('gives each key its position, and describes the secondary keys under the grid id', () => {
    const { model, sort } = setUp();

    sort.set([
      { columnId: 'age', direction: 'asc' },
      { columnId: 'name', direction: 'desc' },
    ]);

    expect([...model.sortState()]).toEqual([
      ['age', { direction: 'asc', position: 1 }],
      ['name', { direction: 'desc', position: 2 }],
    ]);
    expect(model.secondaryKeys()).toEqual([
      { id: 'grid-1-sort-name', text: 'sort key 2, descending' },
    ]);
  });

  it('describes a key whose column id has a space under one id (#548)', () => {
    const { model, sort, sortableIds } = setUp();

    sortableIds.set(new Set(['age', 'last name']));
    sort.set([
      { columnId: 'age', direction: 'asc' },
      { columnId: 'last name', direction: 'desc' },
    ]);

    expect(model.secondaryKeys().map((key) => key.id)).toEqual(['grid-1-sort-last%20name']);
  });

  describe('pinned rows (#270)', () => {
    const TARGET: Row = { id: -2, name: 'Target', age: 0 };
    const TOTAL: Row = { id: -1, name: 'Total', age: 96 };

    it('runs the logical rows on across the sections, pinned rows in input order', () => {
      const { model, top, bottom, sort } = setUp();
      top.set([TARGET]);
      bottom.set(signal<readonly Row[]>([TOTAL]));
      sort.set([{ columnId: 'age', direction: 'asc' }]);

      expect(model.topRows()).toEqual([{ item: TARGET, key: -2, index: 0, logicalRow: 1 }]);
      expect(model.bottomRows()).toEqual([{ item: TOTAL, key: -1, index: 0, logicalRow: 5 }]);
      expect(model.sectionKeys()).toMatchObject({ top: [-2], data: [3, 1, 2], bottom: [-1] });
      expect(model.pinnedItems()).toEqual([TARGET, TOTAL]);
    });

    it('gives no new counts while the number of rows stays the same', () => {
      const { model, bottom } = setUp();
      bottom.set([TOTAL]);
      const counts = model.counts();

      bottom.set([{ ...TOTAL, age: 1 }]);

      expect(model.counts()).toBe(counts);
      expect(counts).toEqual({ top: 0, data: 3, bottom: 1 });
    });

    it('shows no pinned rows while there are no data rows (D2)', () => {
      const { model, rowsInput, top, bottom } = setUp();
      top.set([TARGET]);
      bottom.set([TOTAL]);

      rowsInput.set([]);

      expect(model.topRows()).toEqual([]);
      expect(model.bottomRows()).toEqual([]);
      expect(model.pinnedItems()).toEqual([]);
      expect(model.counts()).toEqual({ top: 0, data: 0, bottom: 0 });
    });
  });

  describe('the range of a pager (#269, D3)', () => {
    it('cuts the sorted view rows to the range, and counts every view row', () => {
      const { model, sort, range } = setUp();
      sort.set([{ columnId: 'age', direction: 'asc' }]);

      range.set({ start: 1, end: 3 });

      expect(model.keys()).toEqual([1, 2]);
      expect(model.viewRows().map((row) => row.id)).toEqual([3, 1, 2]);
      expect(model.rowCount()).toBe(3);
      expect(model.counts()).toEqual({ top: 0, data: 2, bottom: 0 });
    });

    it('shows the view rows themselves without a range', () => {
      const { model } = setUp();

      expect(model.items()).toBe(model.viewRows());
    });
  });
});

describe('RowModel: in a pivot (#888)', () => {
  function setUpPivot() {
    const totalOf = (rows: readonly Row[]) =>
      new TotalRow({ path: 'total' }, new GroupRow<Row>({ path: '' }, '', '', null, rows), 'Total');
    const total = totalOf(ROWS);
    const last = signal(total);
    const given = setUp();
    given.top.set([ROWS[0]]);
    given.bottom.set([ROWS[1]]);
    given.pivot.set({ total: last } as unknown as Pivot<Row>);
    return { ...given, total, clear: () => last.set(totalOf([])) };
  }

  it('has its own last row in place of the pinned rows of the app', () => {
    const { model, total, clear } = setUpPivot();
    expect(model.topRows()).toEqual([]);
    expect(model.bottomRows().map(({ item, key }) => [item, key])).toEqual([[total, total.key]]);
    expect(model.pinnedItems()).toEqual([]);
    expect(model.pinnedAt('bottom', 0)).toBeNull();

    clear();
    expect(model.hasRows()).toBe(false);
    expect(model.bottomRows()).toEqual([]);
  });

  it('has rows, but none of the app in its list', () => {
    const { model } = setUpPivot();
    expect(model.hasRows()).toBe(true);
    expect(model.items()).toEqual([]);
    expect(model.shownCount()).toBe(0);
  });

  it('sorts by one key, and never the rows', () => {
    const { model, sort } = setUpPivot();
    sort.set([
      { columnId: 'age', direction: 'asc' },
      { columnId: 'name', direction: 'asc' },
    ]);
    expect(model.maxSortKeys()).toBe(1);
    expect(model.sortKeys()).toEqual([{ columnId: 'age', direction: 'asc' }]);
    expect(model.viewRows()).toBe(ROWS);
  });
});
