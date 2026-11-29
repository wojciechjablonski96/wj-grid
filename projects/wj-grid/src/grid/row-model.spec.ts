import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridColumn } from '../core/model/wj-grid-column';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';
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
  const scrollTop = signal(0);
  const viewportHeight = signal(0);
  const model = new RowModel<Row>(
    {
      rows: rowsInput,
      rowKey: (row) => row.id,
      sort,
      columns: signal(COLUMNS),
      sortableIds,
      scrollTop,
      viewportHeight,
      rowHeight: signal(2),
      rootFontSize: signal(16),
      intl: TestBed.inject(WjGridIntl),
    },
    'grid-1',
  );
  return { model, rowsInput, sort, sortableIds, scrollTop, viewportHeight };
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

  it('a scroll that changes no rendered row keeps the same range', () => {
    const many = Array.from({ length: 100 }, (_, index) => ({
      id: index,
      name: `n${index}`,
      age: index,
    }));
    const { model, scrollTop, viewportHeight } = setUp(many);
    viewportHeight.set(320);
    const range = model.range();
    expect(range.first).toBe(0);

    scrollTop.set(1);
    expect(model.range()).toBe(range);

    scrollTop.set(32 * 20);
    expect(model.range().first).toBeGreaterThan(0);
  });
});
