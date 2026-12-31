import type { PivotQuestion } from '../../core/contracts/remote-port';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import type { WjGridPivotSort } from '../../core/model/wj-grid-remote-pivot';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';
import { pivotPlan } from './pivot-plan';
import { type PivotPortStub, pivotPort } from './pivot-port.testing';
import { pivotQuestion } from './pivot-question';

const HOURS = { columnId: 'hours' };
const MAX_HOURS = { columnId: 'hours', aggregate: 'max' } as const;

describe('pivotQuestion', () => {
  function ask(
    stub: PivotPortStub,
    { maxColumns = 200, sort = [] }: { maxColumns?: number; sort?: readonly WjGridSortKey[] } = {},
  ): PivotQuestion {
    return pivotQuestion(pivotPlan(stub.port, WJ_GRID_PIVOT_EN), { maxColumns, sort });
  }

  it('asks for each value by its total, and keeps what people chose', () => {
    expect(ask(pivotPort({ columns: ['role'], values: [HOURS, MAX_HOURS] }))).toEqual({
      columns: ['role'],
      values: [
        { columnId: 'hours', aggregate: 'sum', chosen: null },
        { columnId: 'hours', aggregate: 'max', chosen: 'max' },
      ],
      sort: null,
      maxPaths: 99,
    });
  });

  it('asks for the number of rows when there are no values', () => {
    expect(ask(pivotPort({ columns: [], values: [] })).values).toEqual([
      { columnId: null, aggregate: 'count', chosen: null },
    ]);
  });

  it('says that the app calculates the total of a column', () => {
    const stub = pivotPort({ columns: [], values: [HOURS] });
    stub.columns.update((columns) =>
      columns.map((column) => (column.id === 'hours' ? { ...column, aggregate: () => 1 } : column)),
    );
    expect(ask(stub).values[0]).toMatchObject({ aggregate: 'custom', chosen: null });
  });

  it('leaves room for the totals of the rows, and never asks for less than no path', () => {
    const stub = pivotPort({ columns: ['role'], values: [HOURS, MAX_HOURS] });
    expect(ask(stub, { maxColumns: 7 }).maxPaths).toBe(2);
    expect(ask(stub, { maxColumns: 1 }).maxPaths).toBe(0);
  });

  describe('sort', () => {
    const sortOf = (...sort: readonly WjGridSortKey[]): WjGridPivotSort | null =>
      ask(pivotPort({ columns: ['role'], values: [HOURS, MAX_HOURS] }), { sort }).sort;

    it('is by the cells under a made column', () => {
      const columnId = 'pivot:[[["role","Nurse"]],"hours","max"]';
      expect(sortOf({ columnId, direction: 'asc' })).toEqual({
        direction: 'asc',
        by: { path: ['Nurse'], value: 1 },
      });
    });

    it('is by the totals of the rows, or by a blank value', () => {
      expect(sortOf({ columnId: 'pivot:[[],"hours",null]', direction: 'desc' })?.by).toEqual({
        path: [],
        value: 0,
      });
      const blank = 'pivot:[[["role",null]],"hours",null]';
      expect(sortOf({ columnId: blank, direction: 'desc' })?.by?.path).toEqual([null]);
    });

    it('is by the values of the groups only from the last one: else that is the order', () => {
      expect(sortOf({ columnId: 'pivot:rows', direction: 'desc' })).toEqual({
        direction: 'desc',
        by: null,
      });
      expect(sortOf({ columnId: 'pivot:rows', direction: 'asc' })).toBeNull();
    });

    it('passes over the keys that mean nothing in the pivot', () => {
      const unknown = [
        'ward',
        'pivot:nonsense',
        'pivot:[[["day","2026-01"]],"hours",null]',
        'pivot:[[["role","Nurse"]],"hours","min"]',
        'pivot:[[["role","Nurse"]],"day",null]',
      ].map((columnId) => ({ columnId, direction: 'desc' }) as const);
      expect(sortOf(...unknown)).toBeNull();
      expect(sortOf(...unknown, { columnId: 'pivot:rows', direction: 'desc' })?.by).toBeNull();
    });

    it('is not by a column that does not sort', () => {
      const stub = pivotPort({ columns: [], values: [HOURS] });
      stub.columns.update((columns) => columns.map((one) => ({ ...one, sortable: false })));
      const sort = [{ columnId: 'pivot:[[],"hours",null]', direction: 'desc' }] as const;
      expect(ask(stub, { sort }).sort).toBeNull();
    });
  });
});
