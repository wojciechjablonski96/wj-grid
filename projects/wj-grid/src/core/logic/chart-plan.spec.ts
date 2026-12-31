import type { ChartCells } from './chart-cells';
import {
  allCells,
  chartSource,
  groupRow,
  rowsOf,
  type TestColumn,
  type TestRow,
  WRONG,
} from './chart-cells.testing';
import { planChart, swapChart } from './chart-plan';

/** The plan for all the cells of a grid, or for those given. */
const plan = (columns: readonly TestColumn[], rows: readonly TestRow[], cells?: ChartCells) =>
  planChart(cells ?? allCells(columns, rows), chartSource(columns, rows));

const seriesOf = (columns: readonly TestColumn[], rows: readonly TestRow[]) =>
  plan(columns, rows).columnIds;

describe('planChart (#891)', () => {
  describe('the columns', () => {
    const ids = ['a', 'b'];

    it('draws those that have numbers', () => {
      expect(seriesOf(ids, rowsOf(ids, ['x', 1], ['y', 2]))).toEqual(['b']);
    });

    it.each([
      ['a big integer', 5n],
      ['zero', 0],
    ])('takes %s as a number', (_, value) => {
      expect(seriesOf(ids, rowsOf(ids, ['x', value]))).toEqual(['b']);
    });

    it.each([
      ['null', null],
      ['an empty text', ''],
      ['no number', Number.NaN],
      ['an infinite number', Infinity],
      ['a wrong formula', WRONG],
    ])('takes %s among numbers as a blank', (_, value) => {
      expect(seriesOf(ids, rowsOf(ids, ['x', 1], ['y', value]))).toEqual(['b']);
      expect(seriesOf(ids, rowsOf(ids, ['x', value], ['y', null]))).toEqual([]);
    });

    it('leaves out one with a text among its numbers', () => {
      expect(seriesOf(ids, rowsOf(ids, ['x', 1], ['y', 'n/a']))).toEqual([]);
    });

    it('leaves out those that are not marked, and keeps the order of the marked ones', () => {
      const rows = rowsOf(['a', 'b', 'c'], [1, 2, 3]);
      const cells = { rowKeys: [1], columnIds: ['c', 'a'] };
      expect(plan(['a', 'b', 'c'], rows, cells).columnIds).toEqual(['c', 'a']);
    });
  });

  describe('the names of the rows', () => {
    const ids = ['a', 'b', 'c'];
    const rows = rowsOf(ids, ['x', 1, 'red'], ['y', 2, 'blue']);

    it('are of the row header, marked or not', () => {
      const columns = ['a', 'b', { id: 'c', isRowHeader: true }];
      const cells = { rowKeys: [1, 2], columnIds: ['a', 'b'] };
      expect(plan(columns, rows, cells).nameColumnId).toBe('c');
    });

    it('are of the first row header that is shown', () => {
      const columns = [
        { id: 'a', isRowHeader: true, isShown: false },
        'b',
        { id: 'c', isRowHeader: true },
      ];
      expect(plan(columns, rows).nameColumnId).toBe('c');
    });

    it('are of the first marked column with something else than numbers', () => {
      expect(plan(ids, rows).nameColumnId).toBe('a');
      expect(plan(ids, rows, { rowKeys: [1, 2], columnIds: ['b', 'c'] }).nameColumnId).toBe('c');
    });

    it('are not of a column with a text among its numbers', () => {
      const mixed = rowsOf(ids, [10, 1, 'Rome'], ['n/a', 2, 'Oslo']);
      expect(plan(ids, mixed)).toMatchObject({ nameColumnId: 'c', columnIds: ['b'] });
      expect(plan(['a', 'b'], mixed).nameColumnId).toBeNull();
    });

    it('are of no column when all have numbers or nothing', () => {
      const numbers = rowsOf(ids, [null, 1, 2], [null, 3, 4]);
      expect(plan(ids, numbers).nameColumnId).toBeNull();
    });

    it('are never drawn as a series', () => {
      const columns = [{ id: 'a', isRowHeader: true }, 'b'];
      expect(plan(columns, rowsOf(['a', 'b'], [2024, 1], [2025, 2])).columnIds).toEqual(['b']);
    });
  });

  describe('which way round', () => {
    const ids = ['a', 'b'];

    it('has the rows on the axis when they are as many as the series, or more', () => {
      expect(plan(ids, rowsOf(ids, [1, 2], [3, 4])).places).toBe('rows');
    });

    it('has the columns there when they are more', () => {
      expect(plan(ids, rowsOf(ids, [1, 2])).places).toBe('columns');
    });

    it('counts only the columns that are drawn', () => {
      expect(plan(ids, rowsOf(ids, ['x', 2])).places).toBe('rows');
    });

    it('is the other one after a swap, and the same after two', () => {
      const first = plan(ids, rowsOf(ids, [1, 2]));
      expect(swapChart(first).places).toBe('rows');
      expect(swapChart(swapChart(first))).toEqual(first);
    });
  });

  describe('groups', () => {
    const region = (names: readonly string[]) => groupRow(names, { sales: 10 });
    const rowIn = (key: number, ...groupKeys: string[]) => ({
      key,
      groupKeys,
      values: { sales: 1 },
    });
    const keysOf = (...rows: TestRow[]) => plan(['sales'], rows).rowKeys;

    it('draws groups alone', () => {
      expect(keysOf(region(['A']), region(['B']))).toEqual(['A', 'B']);
    });

    it('leaves out an open group whose rows are marked, and keeps a closed one', () => {
      expect(keysOf(region(['A']), rowIn(1, 'A'), rowIn(2, 'A'), region(['B']))).toEqual([
        1,
        2,
        'B',
      ]);
    });

    it('leaves out the group over marked groups, at each level', () => {
      const rows = [region(['A']), region(['A', 'x']), rowIn(1, 'A', 'A/x'), region(['A', 'y'])];
      expect(keysOf(...rows)).toEqual([1, 'A/y']);
    });

    it('draws a group once when its footer is marked too', () => {
      const groups = [region(['A']), region(['B'])];
      const cells = { rowKeys: ['A', 'A', 'B'], columnIds: ['sales'] };
      expect(plan(['sales'], groups, cells)).toMatchObject({
        rowKeys: ['A', 'B'],
        hasLeftOut: false,
      });
    });

    it('says that it left out totals', () => {
      expect(plan(['sales'], [region(['A']), region(['B'])]).hasLeftOut).toBe(false);
      expect(plan(['sales'], [region(['A']), rowIn(1, 'A')]).hasLeftOut).toBe(true);
    });

    it('has no column for the names without a row of the app', () => {
      const columns = [{ id: 'sales', isRowHeader: true }];
      const groups = [region(['A']), region(['B'])];
      expect(plan(columns, groups)).toMatchObject({ nameColumnId: null, columnIds: ['sales'] });
    });
  });

  describe('totals of a pivot', () => {
    const total = (id: string, ...parts: string[]) => ({ id, parts: new Set(parts) });
    const ids = ['q1', 'q2', '2025', 'all'];
    const columns = ['q1', 'q2', total('2025', 'q1', 'q2'), total('all', '2025', 'q1', 'q2')];
    const rows = rowsOf(ids, [1, 2, 3, 3]);

    it('are left out beside their parts', () => {
      expect(plan(columns, rows)).toMatchObject({ columnIds: ['q1', 'q2'], hasLeftOut: true });
    });

    it('are drawn without them, and a total of totals is not', () => {
      const cells = { rowKeys: [1], columnIds: ['2025', 'all'] };
      expect(plan(columns, rows, cells).columnIds).toEqual(['2025']);
    });

    it('of a closed year are drawn beside the quarters of another', () => {
      const closed = [total('2024', 'q3', 'q4'), 'q1', 'q2'];
      const closedRows = rowsOf(['2024', 'q1', 'q2'], [7, 1, 2]);
      expect(plan(closed, closedRows)).toMatchObject({
        columnIds: ['2024', 'q1', 'q2'],
        hasLeftOut: false,
      });
    });

    it('are drawn alone', () => {
      const cells = { rowKeys: [1], columnIds: ['all'] };
      expect(plan(columns, rows, cells)).toMatchObject({ columnIds: ['all'], hasLeftOut: false });
    });
  });

  it('keeps the keys of the rows, and only of those that the grid has', () => {
    const cells = { rowKeys: [2, 9, 1], columnIds: ['a'] };
    expect(plan(['a'], rowsOf(['a'], [1], [2]), cells).rowKeys).toEqual([2, 1]);
  });

  it('is empty without cells', () => {
    expect(plan([], [])).toMatchObject({ rowKeys: [], columnIds: [] });
  });
});
