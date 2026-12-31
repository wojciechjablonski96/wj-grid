import { type WritableSignal, signal } from '@angular/core';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import { GroupRow, groupRows } from '../../core/logic/group-rows';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { PivotColumns } from './pivot-columns';
import { type PivotPortStub, SHIFTS, type Shift, pivotPort } from './pivot-port.testing';

describe('PivotColumns', () => {
  let stub: PivotPortStub;
  let maxColumns: WritableSignal<number>;
  let pivot: PivotColumns;

  const HOURS = { columnId: 'hours' };

  function setUp(model: WjGridPivot, ...rowFields: string[]): void {
    stub = pivotPort(model);
    stub.rowFields.set(rowFields);
    maxColumns = signal(200);
    pivot = new PivotColumns(stub.port, signal(WJ_GRID_PIVOT_EN), maxColumns);
  }

  const headers = (): readonly string[] => pivot.columns().map(({ header }) => header);
  const idOf = (header: string): string =>
    pivot.columns().find((column) => column.header === header)!.id;

  /** The rows of a cell of the row with all the shifts. */
  const rowsAt = (header: string): readonly unknown[] | undefined =>
    pivot.cellGroup(pivot.total().group, idOf(header))?.rows;

  describe('without column fields', () => {
    it('shows the labels, then each value over all the rows of a group', () => {
      setUp({ columns: [], values: [HOURS, { columnId: 'hours', aggregate: 'max' }] }, 'ward');

      expect(headers()).toEqual(['Ward', 'Sum of Hours', 'Maximum of Hours']);
      expect(pivot.columnGroups()).toEqual([]);
      expect(rowsAt('Maximum of Hours')).toEqual(SHIFTS);
    });

    it('has room for the labels, as much as the widest column they are of', () => {
      setUp({ columns: [], values: [] }, 'ward', 'day');
      expect(pivot.columns()[0].width).toBe(8);

      stub.columns.update((columns) =>
        columns.map((column) => (column.id === 'day' ? { ...column, width: 18 } : column)),
      );
      expect(pivot.columns()[0].width).toBe(18);
    });

    it('is not narrower than the least width of a column that the labels are of', () => {
      setUp({ columns: [], values: [] }, 'ward');
      stub.columns.update((columns) => columns.map((column) => ({ ...column, minWidth: 9 })));

      expect(pivot.columns()[0].width).toBe(9);
    });

    it('is only totals without row fields either: the column says so and does not sort', () => {
      setUp({ columns: [], values: [] });

      expect(headers()).toEqual(['Total', 'Rows']);
      expect(pivot.columns()[0]).toMatchObject({
        id: 'pivot:rows',
        rowHeader: true,
        pinned: 'start',
        sortable: false,
      });
    });
  });

  describe('with one column field', () => {
    beforeEach(() => setUp({ columns: ['role'], values: [HOURS] }, 'ward', 'day'));

    it('makes a column of each value, blanks last, then the total', () => {
      expect(headers()).toEqual([
        'Ward, Month',
        'Doctor, Sum of Hours',
        'Nurse, Sum of Hours',
        '(Blank), Sum of Hours',
        'Total, Sum of Hours',
      ]);
      expect(pivot.columns().map(({ shortHeader }) => shortHeader)).toEqual([
        undefined,
        'Doctor',
        'Nurse',
        '(Blank)',
        'Total',
      ]);
    });

    it('takes the type, the alignment and the sort of the source', () => {
      expect(pivot.columns()[1]).toMatchObject({ type: 'number', align: 'end', sortable: true });
    });

    it('gives a cell the rows of its value, and the total of the source under its own id', () => {
      const id = idOf('Nurse, Sum of Hours');

      expect(rowsAt('Nurse, Sum of Hours')).toEqual([SHIFTS[0], SHIFTS[4]]);
      expect(rowsAt('Total, Sum of Hours')).toEqual(SHIFTS);
      expect(pivot.cellColumns().get(id)).toMatchObject({ id, source: { aggregate: 'sum' } });
      expect(pivot.cellColumns().has('pivot:rows')).toBe(false);
    });

    it('has no rows for a group without the value, nor for the labels', () => {
      const ward = new GroupRow<unknown>({ path: 'b' }, 'ward', 'B', null, [SHIFTS[0]]);

      expect(pivot.cellGroup(ward, idOf('Doctor, Sum of Hours'))).toBeNull();
      expect(pivot.cellGroup(ward, 'pivot:rows')).toBeNull();
    });

    it('gives the same rows of a cell each time', () => {
      const { group } = pivot.total();
      const id = idOf('Nurse, Sum of Hours');

      expect(pivot.cellGroup(group, id)).toBe(pivot.cellGroup(group, id));
    });

    it('follows the rows', () => {
      stub.rows.set([SHIFTS[0]]);

      expect(headers()).toEqual(['Ward, Month', 'Nurse, Sum of Hours', 'Total, Sum of Hours']);
      expect(rowsAt('Nurse, Sum of Hours')).toEqual([SHIFTS[0]]);
    });

    it('draws no column again whose headers and total stay', () => {
      const [labels, , nurse] = pivot.columns();
      const before = pivot.columns();

      stub.rows.set([...SHIFTS]);
      expect(pivot.columns()).toBe(before);

      stub.rows.set([SHIFTS[0]]);
      expect(pivot.columns().slice(0, 2)).toEqual([labels, nurse]);
      expect(pivot.columns()[1]).toBe(nurse);
    });
  });

  describe('with more headers', () => {
    it('puts the inner values in a group that opens, with a total that stays', () => {
      setUp({ columns: ['day', 'role'], values: [HOURS] });
      const [january, february] = pivot.columnGroups();

      expect(january).toMatchObject({ header: '2026-01', openByDefault: true });
      expect(january.parent).toBeUndefined();
      expect(february.header).toBe('2026-02');
      expect(
        pivot
          .columns()
          .filter(({ columnGroup }) => columnGroup === january.id)
          .map(({ header, shortHeader, showWhen }) => [header, shortHeader, showWhen]),
      ).toEqual([
        ['2026-01, Doctor, Sum of Hours', 'Doctor', 'open'],
        ['2026-01, Nurse, Sum of Hours', 'Nurse', 'open'],
        ['2026-01, Total, Sum of Hours', 'Total', undefined],
      ]);
      expect(pivot.columns().at(-1)).toMatchObject({ shortHeader: 'Total' });
      expect(pivot.columns().at(-1)!.columnGroup).toBeUndefined();
      expect(rowsAt('2026-02, Total, Sum of Hours')).toEqual(SHIFTS.slice(2));
    });

    it('puts several values under each header', () => {
      setUp({ columns: ['ward'], values: [HOURS, { columnId: 'hours', aggregate: 'count' }] });

      expect(pivot.columnGroups().map(({ header, showWhen }) => [header, showWhen])).toEqual([
        ['A', undefined],
        ['B', undefined],
        ['Total', undefined],
      ]);
      expect(pivot.columns().map(({ shortHeader }) => shortHeader)).toEqual([
        undefined,
        ...['Sum of Hours', 'Count of Hours'],
        ...['Sum of Hours', 'Count of Hours'],
        ...['Sum of Hours', 'Count of Hours'],
      ]);
      expect(headers()[1]).toBe('A, Sum of Hours');
    });

    it('closes the groups of values with the group around them, all but its total', () => {
      const values = [HOURS, { columnId: 'hours', aggregate: 'count' as const }];
      setUp({ columns: ['day', 'ward'], values });
      const [january] = pivot.columnGroups();

      expect(
        pivot
          .columnGroups()
          .filter(({ parent }) => parent === january.id)
          .map(({ header, shortHeader, showWhen }) => [header, shortHeader, showWhen]),
      ).toEqual([
        ['2026-01, A', 'A', 'open'],
        ['2026-01, B', 'B', 'open'],
        ['2026-01, Total', 'Total', undefined],
      ]);
    });

    it('gives every column and group an id of its own', () => {
      const values = [HOURS, { columnId: 'hours', aggregate: 'count' as const }];
      setUp({ columns: ['day', 'ward', 'role'], values });
      const ids = [...pivot.columns(), ...pivot.columnGroups()].map(({ id }) => id);

      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith('pivot:'))).toBe(true);
    });
  });

  describe('with too many columns', () => {
    beforeEach(() => setUp({ columns: ['role'], values: [HOURS] }, 'ward'));

    it('counts the totals too', () => {
      maxColumns.set(4);
      expect(pivot.excess()).toBe(0);

      maxColumns.set(3);
      expect(pivot.excess()).toBe(4);
    });

    it('shows only the totals', () => {
      maxColumns.set(3);

      expect(headers()).toEqual(['Ward', 'Sum of Hours']);
      expect(rowsAt('Sum of Hours')).toEqual(SHIFTS);
    });
  });

  it('adds up the same rows in groups inside others', () => {
    setUp({ columns: ['role'], values: [HOURS] }, 'ward', 'day');
    const levels = stub.port.rowFields().map((column) => stub.port.levelOf(column));
    const [wardA] = groupRows(stub.port.rows(), levels, (path) => ({ path }));
    const hoursOf = (group: GroupRow<unknown>): number =>
      ((pivot.cellGroup(group, idOf('Nurse, Sum of Hours'))?.rows ?? []) as Shift[]).reduce(
        (sum, { hours }) => sum + (hours ?? 0),
        0,
      );

    expect(hoursOf(wardA)).toBe(1);
    expect(wardA.groups.map(hoursOf)).toEqual([0, 1]);
  });

  it('keeps one key for the last row', () => {
    setUp({ columns: [], values: [] });
    const { key, label } = pivot.total();
    stub.rows.set([]);

    expect(label).toBe('Total');
    expect(pivot.total().key).toBe(key);
  });
});
