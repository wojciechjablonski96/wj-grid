import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridColumn } from '../core/model/wj-grid-column';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';
import type { RowRange } from '../core/contracts/pager-port';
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

function setUp(rows: readonly Row[] | Signal<readonly Row[]> = ROWS) {
  const rowsInput = signal<readonly Row[] | Signal<readonly Row[]>>(rows);
  const sort = signal<readonly WjGridSortKey[]>([]);
  const sortableIds = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const top = signal<readonly Row[] | Signal<readonly Row[]>>([]);
  const bottom = signal<readonly Row[] | Signal<readonly Row[]>>([]);
  const range = signal<RowRange | null>(null);
  const model = new RowModel<Row>(
    {
      rows: rowsInput,
      pinnedTopRows: top,
      pinnedBottomRows: bottom,
      rowKey: (row) => row.id,
      sort,
      filters: signal({}),
      columns: signal(COLUMNS),
      sortableIds,
      intl: TestBed.inject(WjGridIntl),
      range,
    },
    'grid-1',
  );
  return { model, rowsInput, sort, sortableIds, top, bottom, range };
}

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
      expect(model.sectionKeys()).toEqual({ top: [-2], data: [3, 1, 2], bottom: [-1] });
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
